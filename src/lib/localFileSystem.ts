export interface WorkspaceNode {
  id: string;
  name: string;
  path: string;
  kind: 'file' | 'directory';
  children?: WorkspaceNode[];
  fileHandle?: FileSystemFileHandle;
  dirHandle?: FileSystemDirectoryHandle;
  content?: string;
  /** Binary payload (e.g. .jar) for files that are not on disk. */
  blob?: Blob;
}

export const BINARY_FILE_EXT = /\.(jar|class|zip|gz|tgz|whl|wasm|png|jpe?g|gif|webp|ico|pdf|so|a|o)$/i;

const IGNORED_DIRS = new Set(['node_modules', '.git', '.next', '__pycache__', '.venv', 'dist', 'build']);

export function supportsNativeDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && window.isSecureContext && 'showDirectoryPicker' in window;
}

export async function openLocalDirectory(): Promise<{
  rootName: string;
  rootHandle: FileSystemDirectoryHandle;
  tree: WorkspaceNode[];
}> {
  const picker = (window as unknown as {
    showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
  }).showDirectoryPicker;

  const rootHandle = await picker({ mode: 'readwrite' });
  const tree = await readDirectoryRecursive(rootHandle, '');
  return { rootName: rootHandle.name, rootHandle, tree };
}

export async function readDirectoryRecursive(
  dirHandle: FileSystemDirectoryHandle,
  prefix: string
): Promise<WorkspaceNode[]> {
  const entries: WorkspaceNode[] = [];
  const iterator = (dirHandle as unknown as {
    values: () => AsyncIterable<FileSystemHandle>;
  }).values();

  for await (const handle of iterator) {
    const path = prefix ? `${prefix}/${handle.name}` : handle.name;
    if (handle.kind === 'directory') {
      if (IGNORED_DIRS.has(handle.name)) continue;
      const subDir = handle as FileSystemDirectoryHandle;
      entries.push({
        id: path,
        name: handle.name,
        path,
        kind: 'directory',
        dirHandle: subDir,
        children: await readDirectoryRecursive(subDir, path),
      });
    } else {
      entries.push({
        id: path,
        name: handle.name,
        path,
        kind: 'file',
        fileHandle: handle as FileSystemFileHandle,
      });
    }
  }

  return sortWorkspaceNodes(entries);
}

export function sortWorkspaceNodes(nodes: WorkspaceNode[]): WorkspaceNode[] {
  return [...nodes].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'directory' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export function buildTreeFromFlatFiles(
  flatFiles: Array<{ path: string; name: string; content: string; blob?: Blob }>
): { rootName: string; tree: WorkspaceNode[] } {
  let rootName = 'Imported Folder';
  const nestedRoot: WorkspaceNode[] = [];
  const dirIndex = new Map<string, WorkspaceNode>();

  const ensureDir = (dirPath: string): WorkspaceNode => {
    const existing = dirIndex.get(dirPath);
    if (existing) return existing;
    const segments = dirPath.split('/');
    const name = segments[segments.length - 1];
    const node: WorkspaceNode = {
      id: dirPath,
      name,
      path: dirPath,
      kind: 'directory',
      children: [],
    };
    dirIndex.set(dirPath, node);
    if (segments.length === 1) {
      nestedRoot.push(node);
    } else {
      const parentPath = segments.slice(0, -1).join('/');
      const parent = ensureDir(parentPath);
      parent.children!.push(node);
    }
    return node;
  };

  for (const item of flatFiles) {
    const parts = item.path.split('/').filter(Boolean);
    if (parts.length > 1) rootName = parts[0];
    const relParts = parts.length > 1 ? parts.slice(1) : parts;
    const relPath = relParts.join('/');
    const fileName = relParts[relParts.length - 1];

    const fileNode: WorkspaceNode = {
      id: relPath,
      name: fileName,
      path: relPath,
      kind: 'file',
      content: item.content,
      ...(item.blob ? { blob: item.blob } : {}),
    };

    if (relParts.length === 1) {
      nestedRoot.push(fileNode);
    } else {
      const parentDir = ensureDir(relParts.slice(0, -1).join('/'));
      parentDir.children!.push(fileNode);
    }
  }

  const sortRecursive = (nodes: WorkspaceNode[]): WorkspaceNode[] =>
    sortWorkspaceNodes(
      nodes.map((n) =>
        n.kind === 'directory' && n.children
          ? { ...n, children: sortRecursive(n.children) }
          : n
      )
    );

  return { rootName, tree: sortRecursive(nestedRoot) };
}

export function findFirstOpenableFile(nodes: WorkspaceNode[]): WorkspaceNode | null {
  const priority = ['readme.md', 'index.html', 'index.js', 'index.ts', 'main.py', 'app.py', 'main.java'];
  const allFiles: WorkspaceNode[] = [];
  const collect = (list: WorkspaceNode[]) => {
    for (const n of list) {
      if (n.kind === 'file') allFiles.push(n);
      else if (n.children) collect(n.children);
    }
  };
  collect(nodes);

  for (const preferred of priority) {
    const match = allFiles.find((f) => f.name.toLowerCase() === preferred);
    if (match) return match;
  }
  return allFiles[0] || null;
}

export async function readNodeContent(node: WorkspaceNode): Promise<string> {
  if (typeof node.content === 'string') return node.content;
  if (node.fileHandle) {
    const file = await node.fileHandle.getFile();
    return await file.text();
  }
  return '';
}

export async function readNodeBytes(node: WorkspaceNode): Promise<Uint8Array> {
  if (node.blob) return new Uint8Array(await node.blob.arrayBuffer());
  if (node.fileHandle) return new Uint8Array(await (await node.fileHandle.getFile()).arrayBuffer());
  return new TextEncoder().encode(node.content ?? '');
}

/** Insert or replace a file node at `node.path`, creating missing directory nodes. */
export function upsertNodeInTree(nodes: WorkspaceNode[], node: WorkspaceNode): WorkspaceNode[] {
  const parts = node.path.split('/');
  const walk = (list: WorkspaceNode[], depth: number, prefix: string): WorkspaceNode[] => {
    if (depth === parts.length - 1) {
      return sortWorkspaceNodes([...list.filter((n) => n.path !== node.path), node]);
    }
    const dirPath = prefix ? `${prefix}/${parts[depth]}` : parts[depth];
    const existing = list.find((n) => n.path === dirPath && n.kind === 'directory');
    const dir: WorkspaceNode = existing
      ? { ...existing, children: walk(existing.children || [], depth + 1, dirPath) }
      : { id: dirPath, name: parts[depth], path: dirPath, kind: 'directory', children: walk([], depth + 1, dirPath) };
    return sortWorkspaceNodes([...list.filter((n) => n.path !== dirPath), dir]);
  };
  return walk(nodes, 0, '');
}

/** Ensure a directory (and its parents) exists in the tree; keeps existing children. */
export function ensureDirInTree(
  nodes: WorkspaceNode[],
  dirPath: string,
  handle?: FileSystemDirectoryHandle
): WorkspaceNode[] {
  const parts = dirPath.split('/').filter(Boolean);
  const walk = (list: WorkspaceNode[], depth: number, prefix: string): WorkspaceNode[] => {
    if (depth >= parts.length) return list;
    const path = prefix ? `${prefix}/${parts[depth]}` : parts[depth];
    const existing = list.find((n) => n.path === path && n.kind === 'directory');
    const dir: WorkspaceNode = existing
      ? { ...existing, children: walk(existing.children || [], depth + 1, path) }
      : {
          id: path,
          name: parts[depth],
          path,
          kind: 'directory',
          ...(depth === parts.length - 1 && handle ? { dirHandle: handle } : {}),
          children: walk([], depth + 1, path),
        };
    return sortWorkspaceNodes([...list.filter((n) => n.path !== path), dir]);
  };
  return walk(nodes, 0, '');
}

/** Create/overwrite a workspace file (on disk when a folder is mounted) and return its node. */
export async function writeWorkspaceFile(
  rootHandle: FileSystemDirectoryHandle | null,
  path: string,
  data: string | Blob
): Promise<WorkspaceNode> {
  const name = path.split('/').pop() || path;
  const isText = typeof data === 'string';
  if (rootHandle) {
    const dir = await getOrCreateDirHandle(rootHandle, getParentPath(path));
    const fileHandle = await dir.getFileHandle(name, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(data);
    await writable.close();
    return { id: path, name, path, kind: 'file', fileHandle, ...(isText ? { content: data } : {}) };
  }
  return isText
    ? { id: path, name, path, kind: 'file', content: data }
    : { id: path, name, path, kind: 'file', blob: data, content: `[binary file: ${data.size} bytes]` };
}

export async function writeNodeContent(node: WorkspaceNode, content: string): Promise<boolean> {
  if (node.fileHandle) {
    const writable = await node.fileHandle.createWritable();
    await writable.write(content);
    await writable.close();
    return true;
  }
  node.content = content;
  return false;
}

export async function createLocalFile(
  rootHandle: FileSystemDirectoryHandle,
  fileName: string,
  initialContent = ''
): Promise<WorkspaceNode> {
  const fileHandle = await rootHandle.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(initialContent);
  await writable.close();
  return {
    id: fileName,
    name: fileName,
    path: fileName,
    kind: 'file',
    fileHandle,
    content: initialContent,
  };
}

export async function deleteLocalEntry(
  rootHandle: FileSystemDirectoryHandle,
  relativePath: string,
  isDirectory: boolean
): Promise<void> {
  const segments = relativePath.split('/').filter(Boolean);
  if (segments.length === 0) return;

  let parentDir = rootHandle;
  for (let i = 0; i < segments.length - 1; i++) {
    parentDir = await parentDir.getDirectoryHandle(segments[i]);
  }
  const targetName = segments[segments.length - 1];
  await parentDir.removeEntry(targetName, { recursive: isDirectory });
}

export function removeNodeFromTree(nodes: WorkspaceNode[], targetPath: string): WorkspaceNode[] {
  return nodes
    .filter((node) => node.path !== targetPath)
    .map((node) =>
      node.kind === 'directory' && node.children
        ? { ...node, children: removeNodeFromTree(node.children, targetPath) }
        : node
    );
}

export function collectDescendantPaths(node: WorkspaceNode): Set<string> {
  const paths = new Set<string>([node.path]);
  if (node.kind === 'directory' && node.children) {
    for (const child of node.children) {
      for (const p of collectDescendantPaths(child)) {
        paths.add(p);
      }
    }
  }
  return paths;
}

export function getParentPath(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(0, idx) : '';
}

export function findNodeByPath(nodes: WorkspaceNode[], targetPath: string): WorkspaceNode | null {
  for (const node of nodes) {
    if (node.path === targetPath) return node;
    if (node.kind === 'directory' && node.children) {
      const found = findNodeByPath(node.children, targetPath);
      if (found) return found;
    }
  }
  return null;
}

export function insertNodeIntoTree(
  nodes: WorkspaceNode[],
  targetDirPath: string,
  nodeToInsert: WorkspaceNode
): WorkspaceNode[] {
  if (!targetDirPath) {
    return sortWorkspaceNodes([...nodes, nodeToInsert]);
  }
  return nodes.map((node) => {
    if (node.kind === 'directory' && node.path === targetDirPath) {
      return {
        ...node,
        children: sortWorkspaceNodes([...(node.children || []), nodeToInsert]),
      };
    }
    if (node.kind === 'directory' && node.children && targetDirPath.startsWith(`${node.path}/`)) {
      return {
        ...node,
        children: insertNodeIntoTree(node.children, targetDirPath, nodeToInsert),
      };
    }
    return node;
  });
}

/** The node at `newPath` (moved and/or renamed): its own name follows the last path segment. */
export function rewriteNodePaths(node: WorkspaceNode, newPath: string): WorkspaceNode {
  const name = newPath.split('/').pop() || node.name;
  if (node.kind === 'file') {
    return {
      ...node,
      id: newPath,
      name,
      path: newPath,
    };
  }
  return {
    ...node,
    id: newPath,
    name,
    path: newPath,
    children: node.children?.map((child) =>
      rewriteNodePaths(child, `${newPath}/${child.name}`)
    ),
  };
}

export async function getOrCreateDirHandle(
  rootHandle: FileSystemDirectoryHandle,
  dirPath: string
): Promise<FileSystemDirectoryHandle> {
  let current = rootHandle;
  const segments = dirPath.split('/').filter(Boolean);
  for (const seg of segments) {
    current = await current.getDirectoryHandle(seg, { create: true });
  }
  return current;
}

async function copyNodeToDiskDir(
  node: WorkspaceNode,
  destDirHandle: FileSystemDirectoryHandle,
  destPath: string,
  destName: string = node.name
): Promise<WorkspaceNode> {
  if (node.kind === 'file') {
    const newFileHandle = await destDirHandle.getFileHandle(destName, { create: true });
    const writable = await newFileHandle.createWritable();
    if (node.fileHandle) {
      const file = await node.fileHandle.getFile();
      await writable.write(await file.arrayBuffer());
    } else {
      await writable.write(node.content ?? '');
    }
    await writable.close();
    return {
      ...node,
      id: destPath,
      name: destName,
      path: destPath,
      fileHandle: newFileHandle,
    };
  }

  const newDirHandle = await destDirHandle.getDirectoryHandle(destName, { create: true });
  const movedChildren: WorkspaceNode[] = [];
  for (const child of node.children || []) {
    movedChildren.push(
      await copyNodeToDiskDir(child, newDirHandle, `${destPath}/${child.name}`)
    );
  }
  return {
    ...node,
    id: destPath,
    name: destName,
    path: destPath,
    dirHandle: newDirHandle,
    children: sortWorkspaceNodes(movedChildren),
  };
}

type MovableHandle = FileSystemHandle & {
  move?: (destination: FileSystemDirectoryHandle | string, newName?: string) => Promise<void>;
};

/** Move and/or rename a file or folder on disk (`newName` defaults to the current name). */
export async function moveLocalEntry(
  rootHandle: FileSystemDirectoryHandle,
  sourceNode: WorkspaceNode,
  targetDirPath: string,
  newName: string = sourceNode.name
): Promise<WorkspaceNode> {
  const destDirHandle = await getOrCreateDirHandle(rootHandle, targetDirPath);
  const newPath = targetDirPath ? `${targetDirPath}/${newName}` : newName;

  // Files: use the native move()/rename when the browser has it (keeps the file's identity).
  const handle = sourceNode.fileHandle as MovableHandle | undefined;
  if (sourceNode.kind === 'file' && handle?.move) {
    try {
      await handle.move(destDirHandle, newName);
      return { ...sourceNode, id: newPath, name: newName, path: newPath, fileHandle: handle as FileSystemFileHandle };
    } catch {
      // not supported for this handle: fall back to copy + delete
    }
  }

  // Case-only renames (main.py -> Main.py) would delete the copy on case-insensitive disks
  // (Windows, macOS): go through a temporary name.
  if (sourceNode.name !== newName && sourceNode.name.toLowerCase() === newName.toLowerCase()) {
    const tempName = `${newName}.renaming-${Date.now().toString(36)}`;
    const temp = await moveLocalEntry(rootHandle, sourceNode, targetDirPath, tempName);
    return moveLocalEntry(rootHandle, temp, targetDirPath, newName);
  }

  const movedNode = await copyNodeToDiskDir(sourceNode, destDirHandle, newPath, newName);
  await deleteLocalEntry(rootHandle, sourceNode.path, sourceNode.kind === 'directory');
  return movedNode;
}

/** Problem with a new file/folder name, or null if it is valid. */
export function validateEntryName(name: string): string | null {
  if (!name.trim()) return 'A file or folder name must be provided.';
  if (name !== name.trim()) return 'Names cannot start or end with spaces.';
  if (name === '.' || name === '..') return `"${name}" is not a valid name.`;
  if (/[\\/]/.test(name)) return 'Names cannot contain "/" or "\\" (drag the item, or use mv, to move it).';
  if (/[<>:"|?*\u0000-\u001f]/.test(name)) return 'Names cannot contain < > : " | ? * or control characters.';
  if (/[. ]$/.test(name)) return 'Names cannot end with a dot or a space.';
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(name)) return `"${name}" is reserved on Windows.`;
  return null;
}

export function createDemoWorkspace(): WorkspaceNode[] {
  return [
    {
      id: 'README.md',
      name: 'README.md',
      path: 'README.md',
      kind: 'file',
      content: `# Wasm Code Studio — 15+ Languages in Your Browser

Everything runs **100% client-side** in WebAssembly and sandboxed Web Workers:
- **Open Local Folder**: Click *Open Local PC Folder* in the Explorer sidebar OR **drag & drop any folder** onto this window.
- **Try Every Language**: Open any sample file in the Explorer and click **Run in Wasm**:
  - \`Main.java\` — OpenJDK 21 WebAssembly JVM (CheerpJ 5.0)
  - \`hello.py\` — CPython 3.14 WebAssembly (Pyodide)
  - \`main.cpp\` — Real Clang 22 C++ compiler → WebAssembly
  - \`script.rb\` — CRuby 4.0 WASI
  - \`index.php\` — PHP 8.4 Wasm
  - \`stats.R\` — Statistical R (WebR)
  - \`game.lua\` — Lua 5.4 Wasm VM (Wasmoon)
  - \`analytics.sql\` — SQLite 3 Wasm
  - \`add.wat\` — WebAssembly Text Format (WABT)
  - \`core.clj\` — ClojureScript (Scittle)
  - \`fib.scm\` — R7RS Scheme (BiwaScheme)
  - \`logic.pl\` — ISO Prolog (Tau Prolog)
  - \`pipeline.sh\` — Virtual POSIX Bash (\`just-bash\`)
  - \`app.ts\` — TypeScript 6 + Worker
`,
    },
    {
      id: 'Main.java',
      name: 'Main.java',
      path: 'Main.java',
      kind: 'file',
      content: `import java.util.List;
import java.util.stream.Collectors;

public class Main {
    public static void main(String[] args) {
        System.out.println("Running OpenJDK inside WebAssembly (CheerpJ)!");
        List<Integer> nums = List.of(1, 2, 3, 4, 5, 6);
        List<Integer> squares = nums.stream()
            .filter(n -> n % 2 == 0)
            .map(n -> n * n)
            .collect(Collectors.toList());
        System.out.println("Even squares: " + squares);
    }
}
`,
    },
    {
      id: 'hello.py',
      name: 'hello.py',
      path: 'hello.py',
      kind: 'file',
      content: `import sys
import math

print(f"Running CPython {sys.version.split()[0]} inside WebAssembly!")
primes = [n for n in range(2, 50) if all(n % d != 0 for d in range(2, int(math.sqrt(n)) + 1))]
print("Primes under 50:", primes)
`,
    },
    {
      id: 'main.cpp',
      name: 'main.cpp',
      path: 'main.cpp',
      kind: 'file',
      content: `#include <iostream>
using namespace std;

int factorial(int n) {
    return (n <= 1) ? 1 : n * factorial(n - 1);
}

int main() {
    cout << "Running C++ inside the browser!" << endl;
    for (int i = 1; i <= 7; i++) {
        cout << i << "! = " << factorial(i) << endl;
    }
    return 0;
}
`,
    },
    {
      id: 'script.rb',
      name: 'script.rb',
      path: 'script.rb',
      kind: 'file',
      content: `puts "Running CRuby #{RUBY_VERSION} in WebAssembly WASI!"
words = %w[webassembly browser sandbox ruby]
puts words.map(&:capitalize).join(" -> ")
`,
    },
    {
      id: 'index.php',
      name: 'index.php',
      path: 'index.php',
      kind: 'file',
      content: `<?php
echo "Running PHP " . phpversion() . " inside WebAssembly!\\n";
$items = ["wasm", "php", "client-side"];
print_r(array_map('strtoupper', $items));
?>
`,
    },
    {
      id: 'stats.R',
      name: 'stats.R',
      path: 'stats.R',
      kind: 'file',
      content: `cat("Running R in WebAssembly (WebR)!\\n")
values <- c(14, 22, 19, 31, 27, 40)
print(summary(values))
cat("Standard Deviation:", sd(values), "\\n")
`,
    },
    {
      id: 'game.lua',
      name: 'game.lua',
      path: 'game.lua',
      kind: 'file',
      content: `print("Running " .. _VERSION .. " in Wasmoon Wasm VM!")
local total = 0
for i = 1, 10 do
  total = total + i
end
print("Sum 1..10 =", total)
`,
    },
    {
      id: 'analytics.sql',
      name: 'analytics.sql',
      path: 'analytics.sql',
      kind: 'file',
      content: `CREATE TABLE runtimes (
  language TEXT,
  engine TEXT,
  runs_in_browser INTEGER
);

INSERT INTO runtimes VALUES
  ('Python 3.14', 'Pyodide Wasm', 1),
  ('Java (OpenJDK)', 'CheerpJ 3.0 Wasm', 1),
  ('Ruby 4.0', 'CRuby WASI', 1),
  ('SQLite 3', 'sql.js Wasm', 1),
  ('CUDA C++', 'Requires Native GPU Driver', 0);

SELECT language, engine,
       CASE WHEN runs_in_browser = 1 THEN 'Supported' ELSE 'Blocked by Sandbox' END AS status
FROM runtimes;
`,
    },
    {
      id: 'add.wat',
      name: 'add.wat',
      path: 'add.wat',
      kind: 'file',
      content: `(module
  (func $add (param i32 i32) (result i32)
    local.get 0
    local.get 1
    i32.add)
  (func (export "main") (result i32)
    i32.const 19
    i32.const 23
    call $add)
)
`,
    },
    {
      id: 'core.clj',
      name: 'core.clj',
      path: 'core.clj',
      kind: 'file',
      content: `(defn fib [n]
  (take n (map first (iterate (fn [[a b]] [b (+ a b)]) [0 1]))))

(println "ClojureScript Fibonacci:" (fib 10))
`,
    },
    {
      id: 'fib.scm',
      name: 'fib.scm',
      path: 'fib.scm',
      kind: 'file',
      content: `(define (fact n acc)
  (if (<= n 1)
      acc
      (fact (- n 1) (* n acc))))

(display "Scheme 10! = ")
(display (fact 10 1))
(newline)
`,
    },
    {
      id: 'logic.pl',
      name: 'logic.pl',
      path: 'logic.pl',
      kind: 'file',
      content: `parent(ada, grace).
parent(grace, linus).
ancestor(X, Y) :- parent(X, Y).
ancestor(X, Y) :- parent(X, Z), ancestor(Z, Y).

?- ancestor(ada, Who).
`,
    },
    {
      id: 'pipeline.sh',
      name: 'pipeline.sh',
      path: 'pipeline.sh',
      kind: 'file',
      content: `#!/usr/bin/env bash
echo "Running virtual POSIX Bash shell in browser!"
printf "wasm\nrust\npython\njava\n" | sort | awk '{print NR ". " toupper($0)}'
`,
    },
    {
      id: 'app.ts',
      name: 'app.ts',
      path: 'app.ts',
      kind: 'file',
      content: `interface RuntimeStat {
  name: string;
  clientOnly: boolean;
}

const stats: RuntimeStat[] = [
  { name: 'TypeScript 6', clientOnly: true },
  { name: 'CheerpJ OpenJDK', clientOnly: true },
];

console.log('Compiled TypeScript output:', stats);
`,
    },
    {
      id: 'main.rs',
      name: 'main.rs',
      path: 'main.rs',
      kind: 'file',
      content: `// Notice the warning banner above: Rust can be edited and saved to your PC here,
// while full rustc compilation exceeds browser Wasm tab memory ceilings (2-4 GB).
fn main() {
    println!("Hello from local disk!");
}
`,
    },
  ];
}
