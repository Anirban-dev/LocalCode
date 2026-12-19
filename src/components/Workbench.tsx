'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
type MonacoApi = Parameters<OnMount>[1];
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Download,
  Eye,
  FileCode2,
  FilePlus2,
  FolderOpen,
  FolderTree,
  HardDrive,
  Info,
  Loader2,
  Pencil,
  Play,
  Save,
  ShieldAlert,
  Sun,
  Moon,
  Square,
  Terminal,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  detectLanguageCapability,
  LANGUAGE_CAPABILITIES,
  SupportTier,
} from '@/lib/languageRegistry';
import {
  getBoilerplateForFile,
  registerBoilerplateSnippets,
} from '@/lib/boilerplateRegistry';
import {
  BINARY_FILE_EXT,
  buildTreeFromFlatFiles,
  collectDescendantPaths,
  createDemoWorkspace,
  createLocalFile,
  deleteLocalEntry,
  findFirstOpenableFile,
  findNodeByPath,
  getParentPath,
  insertNodeIntoTree,
  moveLocalEntry,
  openLocalDirectory,
  readDirectoryRecursive,
  readNodeBytes,
  readNodeContent,
  removeNodeFromTree,
  rewriteNodePaths,
  ensureDirInTree,
  getOrCreateDirHandle,
  supportsNativeDirectoryPicker,
  upsertNodeInTree,
  validateEntryName,
  WorkspaceNode,
  writeNodeContent,
  writeWorkspaceFile,
} from '@/lib/localFileSystem';
import { ChainItem, parseShell, resolveShellPath } from '@/lib/shellParser';
import {
  loadPackageState,
  PackageState,
  parsePackageJsonDeps,
  parseRequirements,
  parseRInstall,
  pipName,
  resolveNpmSpec,
  savePackageState,
  splitNpmSpec,
  TERMINAL_HELP,
  tokenize,
  UNREACHABLE_ECOSYSTEMS,
} from '@/lib/packageManager';
import {
  OutputLevel,
  preloadJavaRuntime,
  ProjectFile,
  runJavaWithCheerpJ,
} from '@/lib/mainThreadRuntimes';

interface OpenTab {
  node: WorkspaceNode;
  content: string;
  dirty: boolean;
}

interface LogLine {
  level: 'stdout' | 'stderr' | 'warn' | 'system';
  text: string;
}

interface SqlTable {
  columns: string[];
  values: unknown[][];
  totalRows?: number;
}

interface ShortcutActions {
  openFolder: () => void;
  openFile: () => void;
  save: () => void;
  run: () => void;
  stop: () => void;
  togglePreview: () => void;
}

interface WorkerResult {
  ok: boolean;
  runtimeLabel?: string;
  durationMs?: number;
  exitCode?: number;
  stopped?: boolean;
  crashed?: boolean;
  tables?: SqlTable[];
  wasm?: Uint8Array;
  diagnostics?: string;
  cached?: boolean;
}

type WorkerKey = 'universal' | 'python' | 'sql' | 'cpp' | 'wasi' | 'ruby';

const WORKER_SPECS: Record<WorkerKey, { url: string; module: boolean }> = {
  universal: { url: '/workers/universal.worker.js', module: false },
  python: { url: '/workers/python.worker.js', module: true },
  sql: { url: '/workers/sql.worker.js', module: false },
  cpp: { url: '/workers/cpp.worker.js', module: true },
  wasi: { url: '/workers/wasi.worker.js', module: false },
  ruby: { url: '/workers/ruby.worker.js', module: false },
};

// Console memory cap: keep the most recent output only, so huge outputs never bog down the tab.
const MAX_CONSOLE_CHARS = 1_000_000;

/** Lines typed in the terminal for the running program, and the read waiting for one. */
interface StdinHub {
  lines: string[];
  eof: boolean;
  waiter: ((line: string | null) => void) | null;
}

// Workers block on this buffer (Atomics.wait) until a line is typed: Int32 [state, length] + bytes.
const STDIN_SAB_BYTES = 1 << 20;
const canBlockOnStdin = () => typeof SharedArrayBuffer !== 'undefined' && typeof window !== 'undefined' && window.crossOriginIsolated;

function answerStdin(sab: SharedArrayBuffer, line: string | null) {
  const ctl = new Int32Array(sab, 0, 2);
  if (line === null) {
    Atomics.store(ctl, 0, 2); // end of input
  } else {
    const bytes = new TextEncoder().encode(line).subarray(0, sab.byteLength - 8);
    new Uint8Array(sab, 8).set(bytes);
    ctl[1] = bytes.length;
    Atomics.store(ctl, 0, 1);
  }
  Atomics.notify(ctl, 0);
}

// Programs that (probably) read standard input. Bash always needs its input up front (its
// runtime cannot wait for a line); other languages only without cross-origin isolation.
const READS_STDIN: Record<string, RegExp> = {
  python: /\binput\s*\(|sys\.stdin|fileinput/,
  cpp: /\bcin\b|scanf|getchar|getline|fgets|\bgets\s*\(|\bread\s*\(\s*0|stdin/,
  ruby: /\bgets\b|STDIN|\$stdin|ARGF|\breadlines?\b/,
  javascript: /\bprompt\s*\(|readline|process\.stdin|readFileSync\s*\(\s*(0|['"]\/dev\/stdin)/,
  typescript: /\bprompt\s*\(|readline|process\.stdin|readFileSync\s*\(\s*(0|['"]\/dev\/stdin)/,
  lua: /io\.read|io\.lines\s*\(\s*\)|io\.stdin/,
  php: /STDIN|php:\/\/stdin|\breadline\s*\(|fscanf/,
  r: /\breadline\s*\(|readLines|\bscan\s*\(|file\s*\(\s*["']stdin/,
};

/** Does a Bash script read the terminal? `read`/`mapfile` or a bare `cat`, unless fed by a pipe/file. */
function bashReadsStdin(code: string): boolean {
  const lines = code.replace(/(^|\s)#.*$/gm, '$1').split('\n');
  const loopFedByFile = /\bdone\s*<(?!<)/.test(code) || /\bdone\s*<<</.test(code);
  return lines.some((line) => {
    if (/^\s*cat\s*(-\s*)?$/.test(line)) return true;
    const m = line.match(/(^|[\s;&(])(read|mapfile|readarray)\b(.*)$/);
    if (!m) return false;
    const before = line.slice(0, m.index);
    if (before.includes('|') || /<<<|<\s*\S/.test(m[3])) return false; // `x | while read`, `read v <<< s`, `read v < f`
    if (/\bwhile\b/.test(before + m[0]) && loopFedByFile) return false;
    return true;
  });
}

const readsStdin = (langId: string, code: string) => (langId === 'bash' ? bashReadsStdin(code) : !!READS_STDIN[langId]?.test(code));

// Extensions whose contents are shipped to a runtime for multi-file projects.
const PROJECT_FILE_EXTS: Record<string, RegExp> = {
  python: /\.(py|txt|csv|json|tsv|dat|in|md|ya?ml|xml|ini|cfg|toml)$/i,
  cpp: /\.(c|cc|cpp|cxx|c\+\+|h|hh|hpp|hxx|inl|ipp|tpp)$/i,
  java: /\.java$/i,
  lua: /\.lua$/i,
  js: /\.(m?js|cjs|jsx|tsx?|json)$/i,
  ruby: /\.(rb|txt|csv|json|ya?ml|erb)$/i,
};
const MAX_PROJECT_BYTES = 8 * 1024 * 1024;

function appendChunks(prev: LogLine[], chunks: LogLine[]): LogLine[] {
  const next = prev.slice();
  for (const c of chunks) {
    const tail = next[next.length - 1];
    if (tail && tail.level === c.level && c.level !== 'system') {
      next[next.length - 1] = { level: tail.level, text: tail.text + c.text };
    } else {
      next.push({ level: c.level, text: c.text });
    }
  }
  let total = 0;
  for (const l of next) total += l.text.length;
  if (total <= MAX_CONSOLE_CHARS) return next;
  // Trim from the front.
  let excess = total - MAX_CONSOLE_CHARS;
  while (excess > 0 && next.length > 1) {
    const head = next[0];
    if (head.text.length <= excess) {
      excess -= head.text.length;
      next.shift();
    } else {
      next[0] = { level: head.level, text: head.text.slice(excess) };
      excess = 0;
    }
  }
  next.unshift({ level: 'warn', text: '[Earlier output trimmed to keep the console responsive]' });
  return next;
}

function markdownPreviewDoc(markdown: string, theme: 'dark' | 'light'): string {
  const payload = JSON.stringify(markdown).replace(/</g, '\\u003c');
  const colors = theme === 'dark'
    ? { background: '#1e1e1e', foreground: '#d4d4d4', muted: '#a0a0a0', surface: '#252526', border: '#3a3a3a' }
    : { background: '#ffffff', foreground: '#20262e', muted: '#59636e', surface: '#f1f3f5', border: '#d0d7de' };
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>body{font:14px/1.6 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:${colors.foreground};background:${colors.background};max-width:900px;margin:0 auto;padding:16px 24px}
pre,code{background:${colors.surface};padding:12px;border-radius:6px;overflow:auto}code{padding:.1em .3em;border-radius:4px;font-size:90%}
pre code{background:none;padding:0}table{border-collapse:collapse}td,th{border:1px solid ${colors.border};padding:4px 10px}
blockquote{color:${colors.muted};border-left:4px solid ${colors.border};margin:0;padding:0 1em}img{max-width:100%}h1,h2{border-bottom:1px solid ${colors.border};padding-bottom:.3em}html{color-scheme:${theme}}</style>
<script src="https://cdn.jsdelivr.net/npm/marked@15.0.12/marked.min.js"></script></head>
<body><div id="c"></div><script>
var md=${payload};
try{document.getElementById('c').innerHTML=marked.parse(md,{gfm:true});}
catch(e){var p=document.createElement('pre');p.textContent=md;document.body.appendChild(p);}
</script></body></html>`;
}

function themedHtmlPreviewDoc(html: string, theme: 'dark' | 'light'): string {
  const background = theme === 'dark' ? '#1e1e1e' : '#ffffff';
  const foreground = theme === 'dark' ? '#d4d4d4' : '#20262e';
  const style = `<style>html{color-scheme:${theme}}body{background-color:${background};color:${foreground}}</style>`;
  const head = html.match(/<head\b[^>]*>/i);
  if (head) return html.replace(head[0], `${head[0]}${style}`);

  const htmlTag = html.match(/<html\b[^>]*>/i);
  if (htmlTag) return html.replace(htmlTag[0], `${htmlTag[0]}<head>${style}</head>`);

  return `<!doctype html><html><head>${style}</head><body>${html}</body></html>`;
}

export default function Workbench() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [activityTab, setActivityTab] = useState<'explorer' | 'limitations'>('explorer');
  const [workspaceName, setWorkspaceName] = useState<string>('Demo Workspace (15+ Languages)');
  const [rootHandle, setRootHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [tree, setTree] = useState<WorkspaceNode[]>(() => createDemoWorkspace());
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({});
  const [tabs, setTabs] = useState<OpenTab[]>([]);
  // Synchronous mirrors so chained shell commands (a > f && cat f) see each other's writes.
  const treeRef = useRef<WorkspaceNode[]>(tree);
  treeRef.current = tree;
  const tabsRef = useRef<OpenTab[]>([]);
  tabsRef.current = tabs;
  const setTreeSync = useCallback((fn: (prev: WorkspaceNode[]) => WorkspaceNode[]) => {
    treeRef.current = fn(treeRef.current);
    setTree(treeRef.current);
  }, []);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [draggedNodePath, setDraggedNodePath] = useState<string | null>(null);
  // Inline rename in the Explorer (F2 / pencil button), like VS Code.
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameError, setRenameError] = useState<string | null>(null);
  const renamingRef = useRef<string | null>(null); // the rename box commits/cancels only once
  const [dropTargetDirPath, setDropTargetDirPath] = useState<string | null>(null);

  const [workspaceView, setWorkspaceView] = useState<'editor' | 'preview'>('editor');
  // Interactive standard input: lines typed in the terminal while a program runs.
  const stdinHubRef = useRef<StdinHub>({ lines: [], eof: false, waiter: null });
  const stdinSabsRef = useRef<Partial<Record<WorkerKey, SharedArrayBuffer>>>({});
  const programRunningRef = useRef(false);
  const [programRunning, setProgramRunningState] = useState(false);
  const [awaitingInput, setAwaitingInput] = useState(false);
  const [termInput, setTermInput] = useState('');
  const [packageState, setPackageState] = useState<PackageState>({ pip: [], r: [] });
  const termHistoryRef = useRef<string[]>([]);
  /** When set, stdout (and optionally stderr) is captured for `|` pipes and `>` redirects. */
  const captureRef = useRef<{ out: string; err: string; mergeStderr: boolean; captureStderr: boolean } | null>(null);
  const isRunningRef = useRef(false);
  const cwdRef = useRef('');
  const [termCwd, setTermCwd] = useState('');
  const watchRef = useRef<string | null>(null);
  const [watchCommand, setWatchCommand] = useState<string | null>(null);
  const termHistoryIdxRef = useRef(-1);
  const termInputRef = useRef<HTMLInputElement | null>(null);
  const [panelHeight, setPanelHeight] = useState(240);
  const [chordHint, setChordHint] = useState<string | null>(null);
  const [logs, setLogs] = useState<LogLine[]>([
    { level: 'system', text: 'Wasm Code Studio initialized. 15 executable browser runtimes ready.' },
  ]);
  const [sqlTables, setSqlTables] = useState<SqlTable[]>([]);
  const [isRunning, setIsRunningState] = useState(false);
  const setIsRunning = useCallback((v: boolean) => {
    isRunningRef.current = v;
    setIsRunningState(v);
  }, []);
  const [loadedRuntimes, setLoadedRuntimes] = useState<string[]>(['JS Worker (Built-in)']);
  const [tierFilter, setTierFilter] = useState<'all' | SupportTier>('all');

  const [hasFsApi, setHasFsApi] = useState(false);
  const [hasSharedArrayBuffer, setHasSharedArrayBuffer] = useState(false);

  const workersRef = useRef<Partial<Record<WorkerKey, Worker>>>({});
  const activeWorkerRef = useRef<WorkerKey | null>(null);
  const stopResolverRef = useRef<(() => void) | null>(null);
  const runIdRef = useRef(0);
  const pyInterruptRef = useRef<Int32Array | null>(null);
  const monacoRef = useRef<MonacoApi | null>(null);
  const consoleEndRef = useRef<HTMLDivElement | null>(null);
  const chordRef = useRef<number>(0);
  const shortcutsRef = useRef<ShortcutActions | null>(null);
  const fallbackFileInputRef = useRef<HTMLInputElement | null>(null);
  const fallbackFolderInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const internalDragPathRef = useRef<string | null>(null);

  const [workspaceGen, setWorkspaceGen] = useState(0);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem('wasm-code-studio-theme');
    if (savedTheme === 'light' || savedTheme === 'dark') setTheme(savedTheme);
  }, []);

  useEffect(() => {
    window.localStorage.setItem('wasm-code-studio-theme', theme);
  }, [theme]);

  /** Free Monaco text models (memory) for paths that are no longer open. */
  const disposeModels = useCallback((paths: Iterable<string> | 'all') => {
    const monaco = monacoRef.current;
    if (!monaco) return;
    if (paths === 'all') {
      for (const m of monaco.editor.getModels()) m.dispose();
      return;
    }
    const list = Array.from(paths);
    // Defer so the editor has switched to its next model first.
    setTimeout(() => {
      for (const p of list) monaco.editor.getModel(monaco.Uri.parse(p))?.dispose();
    }, 0);
  }, []);

  const registerRuntime = useCallback((label?: string) => {
    if (!label) return;
    setLoadedRuntimes((prev) => (prev.includes(label) ? prev : [...prev, label]));
  }, []);

  const applyMountedWorkspace = useCallback(
    async (
      name: string,
      nextTree: WorkspaceNode[],
      handle: FileSystemDirectoryHandle | null
    ) => {
      disposeModels('all');
      setWorkspaceGen((g) => g + 1);
      setWorkspaceName(name);
      setRootHandle(handle);
      setTree(nextTree);

      const initialExpanded: Record<string, boolean> = {};
      for (const node of nextTree) {
        if (node.kind === 'directory') {
          initialExpanded[node.path] = true;
        }
      }
      setExpandedDirs(initialExpanded);

      const firstFile = findFirstOpenableFile(nextTree);
      if (firstFile) {
        const content = await readNodeContent(firstFile);
        setTabs([{ node: firstFile, content, dirty: false }]);
        setActivePath(firstFile.path);
        const cap = detectLanguageCapability(firstFile.name);
        if (cap.canPreview) setWorkspaceView('preview');
      } else {
        setTabs([]);
        setActivePath(null);
      }
    },
    [disposeModels]
  );

  // Static hosts without COOP/COEP headers: let a service worker add them (one reload), so
  // SharedArrayBuffer — live program input, Python Stop — is available everywhere.
  useEffect(() => {
    if (window.crossOriginIsolated || !window.isSecureContext || !('serviceWorker' in navigator)) return;
    const KEY = 'localcode.coi-reload';
    navigator.serviceWorker
      .register('./coi-sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then(() => {
        if (sessionStorage.getItem(KEY)) return; // reload at most once per tab
        sessionStorage.setItem(KEY, '1');
        window.location.reload();
      })
      .catch(() => {});
  }, []);

  // Prevent browser from opening dropped folders/files in native view
  useEffect(() => {
    const isExternalFileDrag = (e: DragEvent) =>
      !internalDragPathRef.current && !!e.dataTransfer?.types?.includes('Files');

    const onWindowDragEnter = (e: DragEvent) => {
      if (!isExternalFileDrag(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsDraggingOver(true);
    };
    const onWindowDragOver = (e: DragEvent) => {
      if (!isExternalFileDrag(e)) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    };
    const onWindowDragLeave = (e: DragEvent) => {
      if (!isExternalFileDrag(e)) return;
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDraggingOver(false);
      }
    };
    const onWindowDrop = async (e: DragEvent) => {
      if (!isExternalFileDrag(e)) {
        internalDragPathRef.current = null;
        setDraggedNodePath(null);
        setDropTargetDirPath(null);
        return;
      }
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDraggingOver(false);

      const items = e.dataTransfer?.items;
      if (!items || items.length === 0) return;

      const firstItem = items[0] as DataTransferItem & {
        getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>;
        webkitGetAsEntry?: () => FileSystemEntry | null;
      };

      if (typeof firstItem.getAsFileSystemHandle === 'function') {
        try {
          const handle = await firstItem.getAsFileSystemHandle();
          if (handle && handle.kind === 'directory') {
            const dirHandle = handle as FileSystemDirectoryHandle;
            const nextTree = await readDirectoryRecursive(dirHandle, '');
            await applyMountedWorkspace(`${dirHandle.name} (Local Disk)`, nextTree, dirHandle);
            setLogs((prev) => [
              ...prev,
              { level: 'system', text: `Mounted dropped folder "${dirHandle.name}" with live disk read/write.` },
            ]);
            return;
          } else if (handle && handle.kind === 'file') {
            const fileHandle = handle as FileSystemFileHandle;
            const node: WorkspaceNode = {
              id: fileHandle.name,
              name: fileHandle.name,
              path: fileHandle.name,
              kind: 'file',
              fileHandle,
            };
            const content = await readNodeContent(node);
            setTabs((prev) => {
              const filtered = prev.filter((t) => t.node.path !== node.path);
              return [...filtered, { node, content, dirty: false }];
            });
            setActivePath(node.path);
            return;
          }
        } catch {
          // Fall through to webkitGetAsEntry
        }
      }

      const flatFiles: Array<{ path: string; name: string; content: string; blob?: Blob }> = [];
      const readEntry = async (entry: FileSystemEntry, prefix: string): Promise<void> => {
        if (entry.isFile) {
          const fileEntry = entry as FileSystemFileEntry;
          const file = await new Promise<File>((resolve, reject) =>
            fileEntry.file(resolve, reject)
          );
          const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;
          if (BINARY_FILE_EXT.test(entry.name)) {
            if (file.size <= 64 * 1024 * 1024) {
              flatFiles.push({ path: fullPath, name: entry.name, content: `[binary file: ${file.size} bytes]`, blob: file });
            }
          } else if (file.size <= 1024 * 1024) {
            const text = await file.text();
            flatFiles.push({ path: fullPath, name: entry.name, content: text });
          }
        } else if (entry.isDirectory) {
          if (['node_modules', '.git', '.next', '__pycache__'].includes(entry.name)) return;
          const dirEntry = entry as FileSystemDirectoryEntry;
          const reader = dirEntry.createReader();
          const entries = await new Promise<FileSystemEntry[]>((resolve, reject) =>
            reader.readEntries(resolve, reject)
          );
          const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
          for (const child of entries) {
            await readEntry(child, nextPrefix);
          }
        }
      };

      for (const item of Array.from(items)) {
        const entry = (item as DataTransferItem & { webkitGetAsEntry?: () => FileSystemEntry | null }).webkitGetAsEntry?.();
        if (entry) {
          await readEntry(entry, '');
        }
      }

      if (flatFiles.length > 0) {
        const { rootName, tree: nextTree } = buildTreeFromFlatFiles(flatFiles);
        await applyMountedWorkspace(`${rootName} (Imported Folder)`, nextTree, null);
        setLogs((prev) => [
          ...prev,
          { level: 'system', text: `Loaded ${flatFiles.length} files from "${rootName}" into IDE.` },
        ]);
      }
    };

    window.addEventListener('dragenter', onWindowDragEnter);
    window.addEventListener('dragover', onWindowDragOver);
    window.addEventListener('dragleave', onWindowDragLeave);
    window.addEventListener('drop', onWindowDrop);
    return () => {
      window.removeEventListener('dragenter', onWindowDragEnter);
      window.removeEventListener('dragover', onWindowDragOver);
      window.removeEventListener('dragleave', onWindowDragLeave);
      window.removeEventListener('drop', onWindowDrop);
    };
  }, [applyMountedWorkspace]);

  useEffect(() => {
    setHasFsApi(supportsNativeDirectoryPicker());
    setHasSharedArrayBuffer(typeof SharedArrayBuffer !== 'undefined');
    const initial = tree[0];
    if (initial) {
      setTabs([{ node: initial, content: initial.content || '', dirty: false }]);
      setActivePath(initial.path);
    }
    const workers = workersRef.current;
    return () => {
      for (const w of Object.values(workers)) w?.terminate();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeTab = useMemo(
    () => tabs.find((t) => t.node.path === activePath) || null,
    [tabs, activePath]
  );

  const activeCapability = useMemo(
    () => (activeTab ? detectLanguageCapability(activeTab.node.name) : null),
    [activeTab]
  );

  useEffect(() => {
    if (activeCapability?.id === 'java') {
      void preloadJavaRuntime().catch(() => {});
    }
  }, [activeCapability?.id]);

  const handleOpenFile = async (node: WorkspaceNode) => {
    if (node.kind === 'directory') {
      setExpandedDirs((prev) => ({ ...prev, [node.path]: !prev[node.path] }));
      return;
    }
    const existing = tabs.find((t) => t.node.path === node.path);
    if (existing) {
      setActivePath(node.path);
      if (detectLanguageCapability(node.name).canPreview) setWorkspaceView('preview');
      return;
    }
    const content = await readNodeContent(node);
    setTabs((prev) => [...prev, { node, content, dirty: false }]);
    setActivePath(node.path);

    const cap = detectLanguageCapability(node.name);
    if (cap.canPreview) setWorkspaceView('preview');
  };

  const handleCloseTab = (path: string, e: React.MouseEvent) => {
    e.stopPropagation();
    disposeModels([path]);
    setTabs((prev) => {
      const next = prev.filter((t) => t.node.path !== path);
      if (activePath === path) {
        setActivePath(next.length > 0 ? next[next.length - 1].node.path : null);
      }
      return next;
    });
  };

  const handleEditorChange = (val: string | undefined) => {
    if (!activePath) return;
    const nextVal = val ?? '';
    setTabs((prev) =>
      prev.map((t) => (t.node.path === activePath ? { ...t, content: nextVal, dirty: true } : t))
    );
  };

  const handleSaveActive = useCallback(async () => {
    if (!activeTab) return;
    const wroteToDisk = await writeNodeContent(activeTab.node, activeTab.content);
    setTabs((prev) =>
      prev.map((t) => (t.node.path === activeTab.node.path ? { ...t, dirty: false } : t))
    );
    setLogs((prev) => [
      ...prev,
      {
        level: 'system',
        text: wroteToDisk
          ? `Saved "${activeTab.node.path}" directly to local PC disk.`
          : `Saved "${activeTab.node.path}" in browser workspace buffer.`,
      },
    ]);
    // Watch mode (node --watch, nodemon, run --watch, ...): re-run on every save.
    if (watchRef.current && !isRunningRef.current) {
      const cmd = watchRef.current;
      setTimeout(() => {
        if (watchRef.current === cmd && !isRunningRef.current) {
          setLogs([{ level: 'system', text: `[watch] change detected — re-running "${cmd}"` }]);
          void runShellRef.current?.(cmd, true);
        }
      }, 0);
    }
  }, [activeTab]);


  const handlePickLocalFolder = async () => {
    try {
      const res = await openLocalDirectory();
      await applyMountedWorkspace(`${res.rootName} (Local Disk)`, res.tree, res.rootHandle);
      setLogs((prev) => [
        ...prev,
        { level: 'system', text: `Mounted local folder "${res.rootName}" with read/write access.` },
      ]);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setLogs((prev) => [
          ...prev,
          {
            level: 'stderr',
            text: `Folder mount failed (${(err as Error).message}). Using folder picker fallback...`,
          },
        ]);
        fallbackFolderInputRef.current?.click();
      }
    }
  };

  const handleFallbackFolderUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const flatFiles: Array<{ path: string; name: string; content: string; blob?: Blob }> = [];
    for (const file of Array.from(fileList)) {
      const relPath = file.webkitRelativePath || file.name;
      if (relPath.includes('node_modules/') || relPath.includes('.git/')) continue;
      if (BINARY_FILE_EXT.test(file.name)) {
        if (file.size <= 64 * 1024 * 1024) {
          flatFiles.push({ path: relPath, name: file.name, content: `[binary file: ${file.size} bytes]`, blob: file });
        }
        continue;
      }
      if (file.size > 1024 * 1024) continue;
      const text = await file.text();
      flatFiles.push({ path: relPath, name: file.name, content: text });
    }
    const { rootName, tree: nextTree } = buildTreeFromFlatFiles(flatFiles);
    await applyMountedWorkspace(`${rootName} (Imported Folder)`, nextTree, null);
    setLogs((prev) => [
      ...prev,
      { level: 'system', text: `Imported folder "${rootName}" (${flatFiles.length} files).` },
    ]);
    e.target.value = '';
  };

  const handleNewFile = async () => {
    const fileName = window.prompt('Enter new file name (e.g., Main.java, script.py, app.cpp, query.sql):');
    if (!fileName || !fileName.trim()) return;
    const cleanName = fileName.trim();
    const initialContent = getBoilerplateForFile(cleanName);

    let newNode: WorkspaceNode;
    if (rootHandle) {
      newNode = await createLocalFile(rootHandle, cleanName, initialContent);
    } else {
      newNode = {
        id: cleanName,
        name: cleanName,
        path: cleanName,
        kind: 'file',
        content: initialContent,
      };
    }
    setTree((prev) => [...prev, newNode]);
    await handleOpenFile(newNode);
  };

  const handleEditorMount: OnMount = (editor, monaco) => {
    monacoRef.current = monaco;
    registerBoilerplateSnippets(monaco);
    const { KeyMod, KeyCode } = monaco;
    const call = (name: keyof ShortcutActions) => () => shortcutsRef.current?.[name]();
    // VS Code chords: Ctrl+K Ctrl+O (and Ctrl+K O) -> Open Folder.
    editor.addCommand(KeyMod.chord(KeyMod.CtrlCmd | KeyCode.KeyK, KeyMod.CtrlCmd | KeyCode.KeyO), call('openFolder'));
    editor.addCommand(KeyMod.chord(KeyMod.CtrlCmd | KeyCode.KeyK, KeyCode.KeyO), call('openFolder'));
    editor.addCommand(KeyMod.CtrlCmd | KeyCode.KeyO, call('openFile'));
    editor.addCommand(KeyMod.CtrlCmd | KeyCode.KeyS, call('save'));
    editor.addCommand(KeyMod.CtrlCmd | KeyMod.Shift | KeyCode.KeyV, call('togglePreview'));
    editor.addCommand(KeyMod.CtrlCmd | KeyCode.Enter, call('run'));
    editor.addCommand(KeyCode.F5, call('run'));
    editor.addCommand(KeyMod.CtrlCmd | KeyCode.F5, call('run'));
    editor.addCommand(KeyMod.Shift | KeyCode.F5, call('stop'));
  };

  const handleDeleteNode = async (node: WorkspaceNode, e?: React.MouseEvent, opts: { skipConfirm?: boolean } = {}) => {
    e?.stopPropagation();
    const isDir = node.kind === 'directory';
    const diskNote = rootHandle ? ' from your local PC disk' : '';
    const dirNote = isDir ? ' and all of its contents' : '';
    const confirmed = opts.skipConfirm || window.confirm(`Delete "${node.path}"${dirNote}${diskNote}?`);
    if (!confirmed) return;

    if (rootHandle) {
      try {
        await deleteLocalEntry(rootHandle, node.path, isDir);
      } catch (err) {
        setLogs((prev) => [
          ...prev,
          {
            level: 'stderr',
            text: `Failed to delete "${node.path}" from disk: ${err instanceof Error ? err.message : String(err)}`,
          },
        ]);
        return;
      }
    }

    const removedPaths = collectDescendantPaths(node);
    setTreeSync((prev) => removeNodeFromTree(prev, node.path));
    disposeModels(removedPaths);
    setTabs((prev) => {
      const next = prev.filter((t) => !removedPaths.has(t.node.path));
      if (activePath && removedPaths.has(activePath)) {
        setActivePath(next.length > 0 ? next[next.length - 1].node.path : null);
      }
      return next;
    });
    setLogs((prev) => [
      ...prev,
      {
        level: 'system',
        text: `Deleted "${node.path}"${rootHandle ? ' from local PC disk' : ' from workspace'}.`,
      },
    ]);
  };

  /** Problem with renaming `node` to `name` (validity, or a sibling with that name), or null. */
  const renameProblem = (node: WorkspaceNode, name: string): string | null => {
    const invalid = validateEntryName(name);
    if (invalid) return invalid;
    if (name === node.name) return null;
    const parent = getParentPath(node.path);
    const siblings = parent ? findNodeByPath(treeRef.current, parent)?.children ?? [] : treeRef.current;
    const clash = siblings.find((n) => n !== node && n.path !== node.path && n.name.toLowerCase() === name.toLowerCase());
    return clash ? `A ${clash.kind === 'directory' ? 'folder' : 'file'} named "${clash.name}" already exists here.` : null;
  };

  /**
   * Move `sourcePath` into `targetDirPath` and/or give it a new name (rename = same folder, new
   * name). Disk, explorer, open tabs (unsaved edits included) and editor models all follow.
   */
  const handleRelocateNode = async (sourcePath: string, targetDirPath: string, newName?: string): Promise<boolean> => {
    const sourceNode = findNodeByPath(treeRef.current, sourcePath);
    if (!sourceNode) return false;
    const name = newName ?? sourceNode.name;
    const isRename = name !== sourceNode.name;

    if (
      sourceNode.kind === 'directory' &&
      (targetDirPath === sourcePath || targetDirPath.startsWith(`${sourcePath}/`))
    ) {
      return false;
    }
    if (getParentPath(sourcePath) === targetDirPath && !isRename) return false;

    const newPath = targetDirPath ? `${targetDirPath}/${name}` : name;
    const existing = findNodeByPath(treeRef.current, newPath);
    // A case-only rename (main.py -> Main.py) finds the node itself.
    if (existing && existing !== sourceNode && existing.path !== sourcePath) {
      setLogs((prev) => [
        ...prev,
        { level: 'warn', text: `Cannot ${isRename ? 'rename' : 'move'} "${sourceNode.name}": "${newPath}" already exists.` },
      ]);
      return false;
    }

    let movedNode: WorkspaceNode;
    if (rootHandle) {
      try {
        movedNode = await moveLocalEntry(rootHandle, sourceNode, targetDirPath, name);
      } catch (err) {
        setLogs((prev) => [
          ...prev,
          {
            level: 'stderr',
            text: `Failed to ${isRename ? 'rename' : 'move'} "${sourcePath}" on disk: ${err instanceof Error ? err.message : String(err)}`,
          },
        ]);
        return false;
      }
    } else {
      movedNode = rewriteNodePaths(sourceNode, newPath);
    }

    const indexMovedNodes = (node: WorkspaceNode, map = new Map<string, WorkspaceNode>()) => {
      map.set(node.path, node);
      if (node.kind === 'directory' && node.children) {
        for (const child of node.children) indexMovedNodes(child, map);
      }
      return map;
    };
    const movedMap = indexMovedNodes(movedNode);
    const mapOldToNewPath = (oldPath: string): string | null => {
      if (oldPath === sourcePath) return newPath;
      if (sourceNode.kind === 'directory' && oldPath.startsWith(`${sourcePath}/`)) {
        return `${newPath}${oldPath.slice(sourcePath.length)}`;
      }
      return null;
    };

    setTreeSync((prev) => insertNodeIntoTree(removeNodeFromTree(prev, sourcePath), targetDirPath, movedNode));
    // Editor models are keyed by path (and the language comes from the extension): the open
    // tabs get fresh models at the new paths, created from their current (possibly unsaved) text.
    disposeModels(collectDescendantPaths(sourceNode));
    setExpandedDirs((prev) => {
      const next: Record<string, boolean> = {};
      for (const [p, open] of Object.entries(prev)) next[mapOldToNewPath(p) ?? p] = open;
      if (targetDirPath) next[targetDirPath] = true;
      return next;
    });

    const retab = (tabs: typeof tabsRef.current) =>
      tabs.map((tab) => {
        const nextTabPath = mapOldToNewPath(tab.node.path);
        if (!nextTabPath) return tab;
        const updatedNode = movedMap.get(nextTabPath);
        return updatedNode ? { ...tab, node: updatedNode } : tab;
      });
    tabsRef.current = retab(tabsRef.current);
    setTabs(retab);
    setActivePath((prev) => {
      if (!prev) return prev;
      return mapOldToNewPath(prev) ?? prev;
    });

    const sameFolder = getParentPath(sourcePath) === targetDirPath;
    setLogs((prev) => [
      ...prev,
      {
        level: 'system',
        text: `${sameFolder ? 'Renamed' : 'Moved'} "${sourcePath}" to "${newPath}"${rootHandle ? ' on local PC disk' : ''}.`,
      },
    ]);
    return true;
  };

  const startRename = (node: WorkspaceNode) => {
    // Reveal the item: expand its parent folders.
    const parts = node.path.split('/');
    setExpandedDirs((prev) => {
      const next = { ...prev };
      for (let i = 1; i < parts.length; i += 1) next[parts.slice(0, i).join('/')] = true;
      return next;
    });
    setRenameError(null);
    renamingRef.current = node.path;
    setRenamingPath(node.path);
  };

  const cancelRename = () => {
    renamingRef.current = null;
    setRenamingPath(null);
    setRenameError(null);
  };

  const commitRename = async (node: WorkspaceNode, rawName: string) => {
    if (renamingRef.current !== node.path) return; // already committed or cancelled
    const name = rawName.trim();
    cancelRename();
    if (!name || name === node.name) return;
    const problem = renameProblem(node, name);
    if (problem) {
      pushLog('warn', `Cannot rename "${node.name}": ${problem}`);
      return;
    }
    const moved = await handleRelocateNode(node.path, getParentPath(node.path), name);
    if (moved && node.kind === 'file') {
      const from = detectLanguageCapability(node.name);
      const to = detectLanguageCapability(name);
      if (from.id !== to.id) pushLog('system', `"${name}" is now treated as ${to.name}.`);
    }
  };

  const handleDownloadActiveFile = () => {
    if (!activeTab) return;
    const blob = new Blob([activeTab.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeTab.node.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  /** Divert stdout/stderr into the active capture (pipes/redirects); returns what is left to show. */
  const applyCapture = (chunks: LogLine[]): LogLine[] => {
    const cap = captureRef.current;
    if (!cap) return chunks;
    const shown: LogLine[] = [];
    for (const c of chunks) {
      if (c.level === 'stdout') cap.out += c.text;
      else if (c.level === 'stderr' && cap.mergeStderr) cap.out += c.text;
      else if (c.level === 'stderr' && cap.captureStderr) cap.err += c.text;
      else shown.push(c);
    }
    return shown;
  };

  const pushLog = useCallback((level: LogLine['level'], text: string) => {
    // Status lines are separate entries; terminal-style lines must end with a newline so they
    // don't run into streamed program output of the same level.
    const line = level === 'system' || text.endsWith('\n') ? text : `${text}\n`;
    if (level === 'stderr') stageErrorRef.current = true; // command failed (exit code != 0)
    const shown = applyCapture([{ level, text: line }]);
    if (shown.length) setLogs((prev) => appendChunks(prev, shown));
  }, []);

  const pushChunks = useCallback((chunks: LogLine[]) => {
    const shown = applyCapture(chunks);
    if (shown.length) setLogs((prev) => appendChunks(prev, shown));
  }, []);

  /** Next line of terminal input for the running program (with "\n"), or null at EOF (Ctrl+D). */
  const requestStdinLine = useCallback(
    (): Promise<string | null> =>
      new Promise((resolve) => {
        const hub = stdinHubRef.current;
        if (hub.lines.length) return resolve(hub.lines.shift()!);
        if (hub.eof) {
          hub.eof = false;
          return resolve(null);
        }
        hub.waiter = (line) => {
          hub.waiter = null;
          setAwaitingInput(false);
          resolve(line);
        };
        setAwaitingInput(true);
        window.setTimeout(() => termInputRef.current?.focus(), 0);
      }),
    []
  );

  /** A line typed while a program runs (null = Ctrl+D): echo it, then hand it over or queue it. */
  const submitStdin = useCallback((text: string | null) => {
    setLogs((prev) => appendChunks(prev, [{ level: 'stdout', text: text === null ? '^D\n' : `${text}\n` }]));
    const hub = stdinHubRef.current;
    const line = text === null ? null : `${text}\n`;
    if (hub.waiter) hub.waiter(line);
    else if (line === null) hub.eof = true;
    else hub.lines.push(line);
  }, []);

  /** Mark a program as running (terminal input goes to its stdin) or finished. */
  const setProgramRunning = useCallback((on: boolean) => {
    const hub = stdinHubRef.current;
    hub.waiter?.(null);
    stdinHubRef.current = { lines: [], eof: false, waiter: null };
    programRunningRef.current = on;
    setProgramRunningState(on);
    setAwaitingInput(false);
  }, []);

  const killWorker = useCallback((key: WorkerKey) => {
    workersRef.current[key]?.terminate();
    delete workersRef.current[key];
  }, []);

  /** Post a job to a (lazily created, reused) worker and resolve with its final result. */
  const execInWorker = useCallback(
    (key: WorkerKey, payload: Record<string, unknown>, opts: { interactive?: boolean } = {}): Promise<WorkerResult> =>
      new Promise((resolve) => {
        let sab: SharedArrayBuffer | null = null;
        if (opts.interactive && canBlockOnStdin()) {
          sab = stdinSabsRef.current[key] ?? new SharedArrayBuffer(8 + STDIN_SAB_BYTES);
          stdinSabsRef.current[key] = sab;
          payload = { ...payload, stdinSab: sab };
        }
        let worker = workersRef.current[key];
        if (!worker) {
          const spec = WORKER_SPECS[key];
          worker = new Worker(spec.url, spec.module ? { type: 'module' } : undefined);
          workersRef.current[key] = worker;
        }
        activeWorkerRef.current = key;
        let settled = false;
        const finish = (res: WorkerResult) => {
          if (settled) return;
          settled = true;
          stopResolverRef.current = null;
          activeWorkerRef.current = null;
          resolve(res);
        };
        stopResolverRef.current = () => finish({ ok: false, stopped: true });
        worker.onmessage = (e: MessageEvent) => {
          const d = e.data;
          if (d.type === 'status') pushLog('system', d.message);
          else if (d.type === 'stream') pushChunks(d.chunks);
          else if (d.type === 'result') finish(d as WorkerResult);
          else if (d.type === 'stdin-request' && sab) {
            const target = sab;
            void requestStdinLine().then((line) => answerStdin(target, line));
          }
        };
        worker.onerror = (e: ErrorEvent) => {
          e.preventDefault();
          killWorker(key);
          pushLog('stderr', `Runtime crashed: ${e.message || 'unknown worker error'}`);
          finish({ ok: false, crashed: true });
        };
        worker.postMessage(payload);
      }),
    [killWorker, pushChunks, pushLog, requestStdinLine]
  );

  /** Collect workspace files (unsaved editor buffers win) to ship to multi-file runtimes. */
  const collectProjectFiles = useCallback(
    async (pattern: RegExp): Promise<ProjectFile[]> => {
      const openBuffers = new Map(tabsRef.current.map((t) => [t.node.path, t.content]));
      const files: ProjectFile[] = [];
      let bytes = 0;
      const walk = async (nodes: WorkspaceNode[]) => {
        for (const n of nodes) {
          if (bytes > MAX_PROJECT_BYTES) return;
          if (n.kind === 'directory') {
            if (n.children) await walk(n.children);
            continue;
          }
          if (!pattern.test(n.name)) continue;
          try {
            const content = openBuffers.get(n.path) ?? (await readNodeContent(n));
            bytes += content.length;
            if (bytes <= MAX_PROJECT_BYTES) files.push({ path: n.path, content });
          } catch {
            // unreadable file: skip
          }
        }
      };
      await walk(treeRef.current);
      return files;
    },
    []
  );

  const handleStopWorkers = useCallback(() => {
    // Ctrl+C semantics: abort the rest of a command chain and leave watch mode.
    abortChainRef.current = true;
    if (watchRef.current) {
      watchRef.current = null;
      setWatchCommand(null);
      pushLog('warn', '[watch] stopped');
    }
    if (!isRunningRef.current) return;
    const key = activeWorkerRef.current;
    if (key === 'python' && pyInterruptRef.current) {
      // Raise KeyboardInterrupt inside Python; keeps the 12 MB runtime warm.
      Atomics.store(pyInterruptRef.current, 0, 2);
      stdinHubRef.current.waiter?.(null); // a pending input() returns and sees the interrupt
      pushLog('warn', 'Interrupt sent to Python...');
      const runAtStop = runIdRef.current;
      window.setTimeout(() => {
        if (activeWorkerRef.current === 'python' && runIdRef.current === runAtStop) {
          killWorker('python');
          stopResolverRef.current?.();
          pushLog('warn', 'Python did not respond to the interrupt; runtime terminated.');
          setIsRunning(false);
        }
      }, 2000);
      return;
    }
    stdinHubRef.current.waiter?.(null);
    if (key) {
      killWorker(key);
      stopResolverRef.current?.();
      pushLog('warn', `Execution stopped. The ${key === 'universal' ? 'sandbox' : key} runtime will reload on next run.`);
    } else {
      // Main-thread runtime (Java): we can only detach the UI from it.
      runIdRef.current += 1;
      setProgramRunning(false);
      pushLog('warn', 'Detached from the running JVM (main-thread runtimes cannot be force-stopped).');
    }
    setIsRunning(false);
  }, [killWorker, pushLog]);

  /** Text of a workspace file (unsaved editor buffer wins), or null if it does not exist. */
  const readWorkspaceText = async (path: string): Promise<string | null> => {
    const open = tabsRef.current.find((t) => t.node.path === path);
    if (open) return open.content;
    const node = findNodeByPath(treeRef.current, path);
    if (!node || node.kind !== 'file') return null;
    try {
      return await readNodeContent(node);
    } catch {
      return null;
    }
  };

  /** Create/overwrite a workspace file (disk when mounted) and sync tree, tabs and editor. */
  const saveWorkspaceFile = async (path: string, data: string | Blob): Promise<WorkspaceNode> => {
    const node = await writeWorkspaceFile(rootHandle, path, data);
    setTreeSync((prev) => upsertNodeInTree(prev, node));
    const parent = getParentPath(path);
    if (parent) {
      setExpandedDirs((prev) => {
        const next = { ...prev };
        const parts = parent.split('/');
        for (let i = 1; i <= parts.length; i += 1) next[parts.slice(0, i).join('/')] = true;
        return next;
      });
    }
    if (typeof data === 'string') {
      const model = monacoRef.current?.editor.getModel(monacoRef.current.Uri.parse(path));
      if (model && model.getValue() !== data) model.setValue(data);
      tabsRef.current = tabsRef.current.map((t) => (t.node.path === path ? { node, content: data, dirty: false } : t));
      setTabs((prev) => prev.map((t) => (t.node.path === path ? { node, content: data, dirty: false } : t)));
    }
    return node;
  };

  const findWorkspaceFile = (arg: string): WorkspaceNode | null => {
    const clean = arg.replace(/^\.\//, '');
    const direct = findNodeByPath(treeRef.current, clean);
    if (direct?.kind === 'file') return direct;
    let hit: WorkspaceNode | null = null;
    const walk = (nodes: WorkspaceNode[]) => {
      for (const n of nodes) {
        if (hit) return;
        if (n.kind === 'file' && n.name === clean) hit = n;
        else if (n.children) walk(n.children);
      }
    };
    walk(treeRef.current);
    return hit;
  };

  const collectJars = async (): Promise<Array<{ path: string; bytes: Uint8Array }>> => {
    const jars: WorkspaceNode[] = [];
    const walk = (nodes: WorkspaceNode[]) => {
      for (const n of nodes) {
        if (n.kind === 'file' && /\.jar$/i.test(n.name)) jars.push(n);
        else if (n.children) walk(n.children);
      }
    };
    walk(treeRef.current);
    return Promise.all(jars.map(async (n) => ({ path: n.path, bytes: await readNodeBytes(n) })));
  };

  const handleRunActive = async (
    target?: { node: WorkspaceNode; content: string },
    opts: {
      keepLogs?: boolean;
      stdin?: string;
      args?: string[];
      /** Terminal runs: no "▶ Running"/"finished" banners, like a real shell. */
      quiet?: boolean;
      javaCompileOnly?: boolean;
    } = {}
  ): Promise<boolean> => {
    const runTab = target ?? activeTab;
    const cap = runTab ? detectLanguageCapability(runTab.node.name) : null;
    if (!runTab || !cap || isRunningRef.current) return false;
    if (!cap.canRun) {
      pushLog('warn', `${runTab.node.name}: ${cap.name} cannot run in the browser (${cap.limitationSummary})`);
      return false;
    }
    const args = opts.args ?? [];

    const runId = ++runIdRef.current;
    const isCurrent = () => runId === runIdRef.current;
    setSqlTables([]);
    setIsRunning(true);
    const code = runTab.content;
    const path = runTab.node.path;
    const fileName = runTab.node.name;
    const langId = cap.id;
    // No piped/redirected input: the program reads what the user types in the terminal.
    const interactive = opts.stdin === undefined;
    let stdin = opts.stdin ?? '';
    setProgramRunning(true);
    const startLine: LogLine = { level: 'system', text: `▶ Running ${fileName} (${cap.name})...` };
    if (!opts.keepLogs) setLogs(opts.quiet ? [] : [startLine]);
    else if (!opts.quiet) pushChunks([startLine]);

    let res: WorkerResult = { ok: false };
    try {
      const inWorker = langId !== 'java';
      if (interactive && inWorker && (langId === 'bash' || !canBlockOnStdin()) && readsStdin(langId, code)) {
        // This runtime cannot pause for input mid-run: collect it first, then run.
        pushLog(
          'system',
          langId === 'bash'
            ? 'This script reads standard input. Type its input lines below, then press Ctrl+D to run it.'
            : 'Type the program input below, then press Ctrl+D to run it (live input needs a cross-origin isolated page).'
        );
        const lines: string[] = [];
        for (;;) {
          const line = await requestStdinLine();
          if (line === null || !isCurrent()) break;
          lines.push(line);
        }
        stdin = lines.join('');
      }
      if (langId === 'python') {
        if (typeof SharedArrayBuffer !== 'undefined' && window.crossOriginIsolated && !pyInterruptRef.current) {
          pyInterruptRef.current = new Int32Array(new SharedArrayBuffer(4));
        }
        const files = await collectProjectFiles(PROJECT_FILE_EXTS.python);
        const entryDir = getParentPath(path);
        const reqText =
          (entryDir ? await readWorkspaceText(`${entryDir}/requirements.txt`) : null) ??
          (await readWorkspaceText('requirements.txt'));
        const packages = [...new Set([...packageState.pip, ...(reqText ? parseRequirements(reqText) : [])])];
        res = await execInWorker('python', {
          code,
          path,
          files,
          stdin,
          args,
          packages,
          interruptBuffer: pyInterruptRef.current,
        }, { interactive });
      } else if (langId === 'sql') {
        res = await execInWorker('sql', { code });
        if (res.tables) setSqlTables(res.tables);
      } else if (langId === 'cpp') {
        const files = await collectProjectFiles(PROJECT_FILE_EXTS.cpp);
        if (!files.some((f) => f.path === path)) files.push({ path, content: code });
        const isCpp = !/\.c$/i.test(fileName);
        const compiled = await execInWorker('cpp', { entry: path, files, isCpp });
        if (compiled.diagnostics) pushLog(compiled.ok ? 'warn' : 'stderr', compiled.diagnostics.trimEnd());
        if (compiled.ok && compiled.wasm && isCurrent()) {
          registerRuntime(compiled.runtimeLabel);
          pushLog('system', compiled.cached ? 'Executing...' : `Compiled in ${compiled.durationMs} ms. Executing...`);
          res = await execInWorker('wasi', { wasm: compiled.wasm, stdin, args: [fileName.replace(/\.\w+$/, ''), ...args] }, { interactive });
          if (res.exitCode !== undefined && res.exitCode !== 0 && !res.stopped && !opts.quiet) {
            pushLog('warn', `Process exited with code ${res.exitCode}`);
          }
        } else {
          res = { ...compiled, ok: false };
        }
      } else if (langId === 'ruby') {
        const files = await collectProjectFiles(PROJECT_FILE_EXTS.ruby);
        res = await execInWorker('ruby', { code, fileName, path, stdin, files, args }, { interactive });
      } else if (langId === 'java') {
        const files = await collectProjectFiles(PROJECT_FILE_EXTS.java);
        const javaRes = await runJavaWithCheerpJ(
          code,
          path,
          files,
          (msg) => isCurrent() && pushLog('system', msg),
          (level: OutputLevel, text: string) => isCurrent() && pushChunks([{ level, text }]),
          {
            jars: await collectJars(),
            args,
            compileOnly: opts.javaCompileOnly,
            stdin,
            readStdin: interactive ? requestStdinLine : undefined,
          }
        );
        res = { ...javaRes };
      } else {
        const payload: Record<string, unknown> = { langId, code, fileName, path, stdin, args };
        if (langId === 'javascript' || langId === 'typescript') {
          const pkgJson = await readWorkspaceText('package.json');
          payload.npmVersions = pkgJson ? parsePackageJsonDeps(pkgJson) : {};
          payload.files = await collectProjectFiles(PROJECT_FILE_EXTS.js);
        } else if (langId === 'lua') {
          payload.files = await collectProjectFiles(PROJECT_FILE_EXTS.lua);
        } else if (langId === 'r') {
          payload.packages = packageState.r;
        }
        res = await execInWorker('universal', payload, { interactive: interactive && langId !== 'bash' });
      }
    } catch (err) {
      res = { ok: false };
      pushLog('stderr', err instanceof Error ? err.message : String(err));
    }

    if (!isCurrent()) return false;
    setProgramRunning(false);
    registerRuntime(res.runtimeLabel);
    if (!res.stopped && !res.crashed && !opts.quiet) {
      pushLog(
        'system',
        `${res.ok ? '✔' : '✖'} ${cap.name} ${res.ok ? 'finished' : 'failed'}${
          res.durationMs !== undefined ? ` in ${res.durationMs} ms` : ''
        }.`
      );
    }
    setIsRunning(false);
    return !!res.ok;
  };

  useEffect(() => {
    setPackageState(loadPackageState());
  }, []);

  const updatePackages = (fn: (prev: PackageState) => PackageState) => {
    setPackageState((prev) => {
      const next = fn(prev);
      savePackageState(next);
      return next;
    });
  };

  /** Run a long terminal task (install/download) with the busy indicator and Stop support. */
  const withBusy = async (task: () => Promise<void>) => {
    setIsRunning(true);
    const runId = ++runIdRef.current;
    try {
      await task();
    } catch (err) {
      pushLog('stderr', err instanceof Error ? err.message : String(err));
    } finally {
      if (runId === runIdRef.current) setIsRunning(false);
    }
  };

  const npmCommand = async (sub: string, args: string[]) => {
    const pkgText = await readWorkspaceText('package.json');
    let pkg: Record<string, unknown> = { name: 'workspace', version: '1.0.0', private: true };
    if (pkgText) {
      try {
        pkg = JSON.parse(pkgText);
      } catch {
        pushLog('stderr', 'npm ERR! package.json is not valid JSON');
        return;
      }
    }
    const deps = { ...((pkg.dependencies as Record<string, string>) || {}) };
    const devDeps = { ...((pkg.devDependencies as Record<string, string>) || {}) };
    const names = args.filter((a) => !a.startsWith('-'));
    const isDev = args.some((a) => a === '-D' || a === '--save-dev' || a === '--dev');

    if (['ls', 'list'].includes(sub)) {
      const all = { ...devDeps, ...deps };
      const entries = Object.entries(all);
      pushLog('stdout', entries.length ? `workspace\n${entries.map(([n, v], i) => `${i === entries.length - 1 ? '└──' : '├──'} ${n}@${v}`).join('\n')}` : '(empty)');
      return;
    }
    if (['uninstall', 'remove', 'rm', 'un'].includes(sub)) {
      for (const n of names) {
        const { name } = splitNpmSpec(n);
        delete deps[name];
        delete devDeps[name];
      }
      await saveWorkspaceFile('package.json', `${JSON.stringify({ ...pkg, dependencies: deps, devDependencies: Object.keys(devDeps).length ? devDeps : undefined }, null, 2)}\n`);
      pushLog('stdout', `removed ${names.length} package${names.length === 1 ? '' : 's'}`);
      return;
    }
    // install / add
    await withBusy(async () => {
      const specs = names.length ? names : Object.entries({ ...devDeps, ...deps }).map(([n, v]) => `${n}@${v}`);
      if (!specs.length) {
        pushLog('stdout', 'up to date, nothing to install (package.json has no dependencies)');
        return;
      }
      let added = 0;
      for (const spec of specs) {
        try {
          pushLog('system', `Resolving ${spec}...`);
          const r = await resolveNpmSpec(spec);
          if (names.length) {
            if (isDev) devDeps[r.name] = r.range;
            else deps[r.name] = r.range;
          }
          pushLog('stdout', `+ ${r.name}@${r.version}`);
          added += 1;
        } catch (err) {
          pushLog('stderr', `npm ERR! ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      if (names.length) {
        await saveWorkspaceFile(
          'package.json',
          `${JSON.stringify({ ...pkg, dependencies: deps, ...(Object.keys(devDeps).length ? { devDependencies: devDeps } : {}) }, null, 2)}\n`
        );
      }
      pushLog('stdout', `added ${added} package${added === 1 ? '' : 's'} (served from esm.sh; imports are pinned via package.json)`);
    });
  };

  const pipCommand = async (args: string[]) => {
    const sub = args[0];
    const rest = args.slice(1);
    if (sub === 'list' || sub === 'freeze') {
      await withBusy(async () => {
        const res = await execInWorker('python', { action: 'list' });
        if (!res.ok && !res.stopped) pushLog('stderr', 'pip list failed');
        if (!res.ok) stageErrorRef.current = true;
      });
      return;
    }
    if (sub === 'uninstall') {
      const names = rest.filter((a) => !a.startsWith('-'));
      updatePackages((prev) => ({ ...prev, pip: prev.pip.filter((p) => !names.map((n) => n.toLowerCase()).includes(pipName(p))) }));
      await withBusy(async () => {
        await execInWorker('python', { action: 'uninstall', packages: names });
      });
      return;
    }
    if (sub === 'install') {
      let specs: string[] = [];
      for (let i = 0; i < rest.length; i += 1) {
        const a = rest[i];
        if (a === '-r' || a === '--requirement') {
          const file = rest[++i];
          const text = file ? await readWorkspaceText(file.replace(/^\.\//, '')) : null;
          if (text === null) {
            pushLog('stderr', `ERROR: Could not open requirements file: ${file}`);
            return;
          }
          specs.push(...parseRequirements(text));
        } else if (!a.startsWith('-')) {
          specs.push(a);
        }
      }
      specs = [...new Set(specs)];
      if (!specs.length) {
        pushLog('stderr', 'ERROR: You must give at least one requirement to install');
        return;
      }
      await withBusy(async () => {
        const res = await execInWorker('python', { action: 'install', packages: specs });
        if (!res.ok) stageErrorRef.current = true;
        if (res.ok) {
          // Remember packages so they are re-installed automatically in fresh runtimes.
          updatePackages((prev) => {
            const byName = new Map(prev.pip.map((p) => [pipName(p), p]));
            for (const sp of specs) byName.set(pipName(sp), sp);
            return { ...prev, pip: [...byName.values()] };
          });
        }
      });
      return;
    }
    pushLog('stderr', `pip: unknown command "${sub ?? ''}" (supported: install, uninstall, list, freeze)`);
  };

  const rInstallCommand = async (pkgs: string[]) => {
    if (!pkgs.length) {
      pushLog('stderr', 'install.packages(): no package names found, e.g. install.packages("dplyr")');
      return;
    }
    await withBusy(async () => {
      const res = await execInWorker('universal', { action: 'r-install', packages: pkgs });
      if (!res.ok) stageErrorRef.current = true;
      if (res.ok) updatePackages((prev) => ({ ...prev, r: [...new Set([...prev.r, ...pkgs])] }));
    });
  };

  const downloadCommand = async (args: string[], isWget: boolean) => {
    let out: string | null = null;
    let url: string | null = null;
    let remoteName = false;
    for (let i = 0; i < args.length; i += 1) {
      const a = args[i];
      if ((a === '-o' && !isWget) || a === '-O' && isWget || a === '--output' || a === '--output-document') out = args[++i];
      else if (a === '-O' && !isWget) remoteName = true;
      else if (a.startsWith('-')) continue;
      else url = a;
    }
    if (!url) {
      pushLog('stderr', `${isWget ? 'wget' : 'curl'}: missing URL`);
      return;
    }
    const target = (out || (remoteName || isWget ? decodeURIComponent(new URL(url).pathname.split('/').pop() || 'download') : null))?.replace(/^\.\//, '');
    await withBusy(async () => {
      let resp: Response;
      try {
        resp = await fetch(url!);
      } catch {
        pushLog('stderr', `Download blocked: ${url} does not allow browser downloads (CORS). Tip: GitHub files work via https://cdn.jsdelivr.net/gh/<user>/<repo>@<tag>/<path>`);
        return;
      }
      if (!resp.ok) {
        pushLog('stderr', `HTTP ${resp.status} for ${url}`);
        return;
      }
      if (!target) {
        pushLog('stdout', (await resp.text()).slice(0, 200_000));
        return;
      }
      const blob = await resp.blob();
      const data = BINARY_FILE_EXT.test(target) ? blob : await blob.text();
      await saveWorkspaceFile(target, data);
      pushLog('stdout', `Saved ${target} (${blob.size.toLocaleString()} bytes)${rootHandle ? ' to local disk' : ''}`);
    });
  };

  // ───────────────────────────── Shell ─────────────────────────────
  const stageErrorRef = useRef(false);
  const abortChainRef = useRef(false);
  const runShellRef = useRef<((line: string, fromWatch?: boolean) => Promise<boolean>) | null>(null);

  const resolvePath = (p: string) => resolveShellPath(cwdRef.current, p);
  const fail = (text: string): false => {
    pushLog('stderr', text);
    return false;
  };

  const readFileOrNull = async (p: string) => readWorkspaceText(resolvePath(p));

  /** Run a workspace (or inline) source with the matching runtime, terminal-style. */
  const runSource = async (
    node: WorkspaceNode,
    content: string,
    args: string[],
    stdin: string | undefined
  ): Promise<boolean> =>
    handleRunActive({ node, content }, { keepLogs: true, quiet: true, args, stdin });

  const inlineNode = (ext: string): WorkspaceNode => {
    const path = resolveShellPath(cwdRef.current, `__inline__.${ext}`);
    return { id: path, name: `-.${ext}`, path, kind: 'file', content: '' };
  };

  const runFileArg = async (fileArg: string, args: string[], stdin: string | undefined, cmd: string) => {
    const path = resolvePath(fileArg);
    let node = findNodeByPath(treeRef.current, path);
    if (!node && !fileArg.includes('/')) node = findWorkspaceFile(fileArg);
    if (!node || node.kind !== 'file') return fail(`${cmd}: can't open file '${fileArg}': No such file or directory`);
    const content = (await readWorkspaceText(node.path)) ?? '';
    return runSource(node, content, args, stdin);
  };

  const SERVER_HINT =
    'cannot start a web server: a browser tab cannot open network ports (there is no localhost:PORT here).\n' +
    '  • Frontend apps: open the .html file and use the Live Preview tab.\n' +
    '  • APIs: call your handlers directly, or use the framework test client (FastAPI TestClient, Flask app.test_client(), supertest-style calls).';
  const SERVER_COMMANDS = new Set(['uvicorn', 'gunicorn', 'hypercorn', 'daphne', 'flask', 'streamlit', 'jupyter', 'http-server', 'serve', 'live-server', 'vite', 'next', 'nuxt', 'webpack-dev-server', 'react-scripts', 'ng', 'rails', 'json-server', 'nodemon-server']);
  const PY_SERVER_MODULES = new Set(['uvicorn', 'gunicorn', 'hypercorn', 'flask', 'http.server', 'SimpleHTTPServer', 'streamlit', 'jupyter', 'notebook', 'daphne', 'django']);

  const VERSIONS: Record<string, string> = {
    python: 'Python 3.14.2 (Pyodide 314.0.7 · WebAssembly)',
    node: 'v22.0.0-browser (JavaScript Web Worker · no Node.js runtime)',
    deno: 'deno (browser JavaScript worker)',
    bun: 'bun (browser JavaScript worker)',
    tsc: 'Version 6.0.3',
    ruby: 'ruby 4.0.0 (wasm32-wasi, ruby.wasm 2.10.1)',
    php: 'PHP 8.4 (php-wasm 0.2.0)',
    lua: 'Lua 5.4 (Wasmoon 1.16.0)',
    R: 'R (webR, WebAssembly)',
    java: 'openjdk version "21" (CheerpJ 5.0 WebAssembly JVM)',
    javac: 'javac 21 (CheerpJ 5.0)',
    clang: 'clang version 22.0.0 (YoWASP)\nTarget: wasm32-unknown-wasip1',
    bash: 'GNU bash compatible — just-bash 3.6.5 (virtual shell)',
    sqlite3: 'SQLite 3 (sql.js 1.17.0)',
    pip: 'pip (micropip, Pyodide 314.0.7)',
    npm: '10.0.0-esm.sh (LocalCode)',
  };

  interface InterpSpec {
    lang: string; // extension used for inline code
    inline: string[];
    print?: string[];
    wrap?: (code: string) => string;
    version: string;
    valueFlags?: string[];
  }
  const INTERPRETERS: Record<string, InterpSpec> = {
    python: { lang: 'py', inline: ['-c'], version: VERSIONS.python, valueFlags: ['-W', '-X', '-Q'] },
    node: { lang: 'js', inline: ['-e', '--eval'], print: ['-p', '--print'], version: VERSIONS.node, valueFlags: ['-r', '--require', '--import', '--loader'] },
    deno: { lang: 'ts', inline: [], version: VERSIONS.deno },
    bun: { lang: 'ts', inline: ['-e', '--eval'], print: ['-p', '--print'], version: VERSIONS.bun },
    tsx: { lang: 'ts', inline: ['-e', '--eval'], print: ['-p', '--print'], version: VERSIONS.node },
    'ts-node': { lang: 'ts', inline: ['-e', '--eval'], print: ['-p', '--print'], version: VERSIONS.node },
    ruby: { lang: 'rb', inline: ['-e'], version: VERSIONS.ruby, valueFlags: ['-I', '-r'] },
    php: { lang: 'php', inline: ['-r'], wrap: (c) => `<?php ${c}`, version: VERSIONS.php, valueFlags: ['-d', '-c'] },
    lua: { lang: 'lua', inline: ['-e'], version: VERSIONS.lua, valueFlags: ['-l'] },
    Rscript: { lang: 'R', inline: ['-e'], version: VERSIONS.R },
    R: { lang: 'R', inline: ['-e'], version: VERSIONS.R },
    bash: { lang: 'sh', inline: ['-c'], version: VERSIONS.bash },
    clojure: { lang: 'clj', inline: ['-e', '-M', '-X'], version: 'Clojure (Scittle SCI)' },
    bb: { lang: 'clj', inline: ['-e'], version: 'babashka-compatible (Scittle SCI)' },
    scheme: { lang: 'scm', inline: [], version: 'BiwaScheme 0.8.3' },
    swipl: { lang: 'pl', inline: [], version: 'Tau Prolog 0.3.4' },
  };
  const INTERP_ALIASES: Record<string, string> = {
    python3: 'python', py: 'python', 'python3.14': 'python', nodejs: 'node', sh: 'bash', zsh: 'bash', dash: 'bash',
    clj: 'clojure', guile: 'scheme', racket: 'scheme', 'ts-node-dev': 'ts-node', irb: 'ruby',
  };

  const startWatch = (line: string) => {
    watchRef.current = line;
    setWatchCommand(line);
    pushLog('system', `[watch] Running "${line}" now and again every time you save a file (Ctrl+S). Stop with Ctrl+C / Shift+F5.`);
  };

  const stopWatch = () => {
    if (!watchRef.current) return false;
    watchRef.current = null;
    setWatchCommand(null);
    pushLog('warn', '[watch] stopped');
    return true;
  };

  /** Runs an interpreter command line (python/node/ruby/...): flags, -c/-e code, -m, files, args. */
  const runInterpreter = async (name: string, argv: string[], stdin: string | undefined, line: string): Promise<boolean> => {
    let spec = INTERPRETERS[name];
    let rest = argv.slice(1);
    if (name === 'deno') {
      if (rest[0] === 'eval') return runInlineCode('ts', rest.slice(1).join(' '), [], stdin);
      if (rest[0] === 'run' || rest[0] === 'task') {
        if (rest[0] === 'task') return runPackageScript(rest[1], rest.slice(2), stdin, 'deno');
        rest = rest.slice(1);
      }
    }
    if (name === 'bun' && rest[0] === 'run') {
      rest = rest.slice(1);
      const target = rest.find((a) => !a.startsWith('-'));
      if (target && !/\.[cm]?[jt]sx?$/.test(target)) return runPackageScript(target, rest.slice(rest.indexOf(target) + 1), stdin, 'bun');
    }
    if (name === 'R' && rest[0] === 'CMD') return fail('R CMD is not available in the browser runtime.');
    if (name === 'clojure' && rest[0] === '-M' && rest[1]?.startsWith('-m')) return fail('clojure -M -m: run a .clj file instead (clojure file.clj).');

    let watch = false;
    const inlineCode: string[] = [];
    let printMode = false;
    let i = 0;
    for (; i < rest.length; i += 1) {
      const f = rest[i];
      if (!f.startsWith('-') || f === '-') break;
      if (spec.inline.includes(f)) {
        inlineCode.push(rest[i + 1] ?? '');
        i += 1;
        if (name !== 'Rscript' && name !== 'R') {
          i += 1;
          break;
        }
        continue;
      }
      if (spec.print?.includes(f)) {
        inlineCode.push(rest[i + 1] ?? '');
        printMode = true;
        i += 2;
        break;
      }
      if (f === '--version' || f === '-v' || f === '-V' || f === '-version') {
        pushLog('stdout', spec.version);
        return true;
      }
      if (f === '--watch' || f === '--reload' || f === 'watch') {
        watch = true;
        continue;
      }
      if (name === 'python' && f === '-m') {
        return runPythonModule(rest[i + 1], rest.slice(i + 2), stdin, line);
      }
      if (spec.valueFlags?.includes(f)) i += 1;
    }
    if (name === 'tsx' && rest[0] === 'watch') {
      watch = true;
      i = Math.max(i, 1);
    }
    if (watch && !watchRef.current) {
      startWatch(line);
    }
    if (inlineCode.length) {
      let code = inlineCode.join('\n');
      if (printMode) code = `console.log((${code}))`;
      if (spec.wrap) code = spec.wrap(code);
      return runInlineCode(spec.lang, code, rest.slice(i), stdin);
    }
    const fileArg = rest[i];
    if (!fileArg) {
      if (stdin !== undefined && stdin !== '') {
        // `echo "print(1)" | python` / `python < script.py`: program comes from stdin.
        const code = spec.wrap && !stdin.trimStart().startsWith('<?') ? spec.wrap(stdin) : stdin;
        return runInlineCode(spec.lang, code, [], '');
      }
      return fail(`${argv[0]}: interactive REPL is not available here. Run a file (${argv[0]} main.${spec.lang}) or a one-liner (${argv[0]} ${spec.inline[0] ?? ''} "...").`);
    }
    if (fileArg === '-') return runInlineCode(spec.lang, stdin ?? '', rest.slice(i + 1), '');
    if (rest.slice(i + 1).some((a) => a === 'runserver')) return fail(`${argv[0]} ${fileArg} runserver: ${SERVER_HINT}`);
    return runFileArg(fileArg, rest.slice(i + 1), stdin, argv[0]);
  };

  const runInlineCode = async (ext: string, code: string, args: string[], stdin: string | undefined) => {
    const node = inlineNode(ext);
    return runSource(node, code, args, stdin);
  };

  const runPythonModule = async (mod: string | undefined, args: string[], stdin: string | undefined, line: string) => {
    if (!mod) return fail('python: -m requires a module name');
    if (mod === 'pip') {
      await pipCommand(args);
      return !stageErrorRef.current;
    }
    if (mod === 'venv' || mod === 'virtualenv') {
      pushLog('stdout', 'Virtual environments are not needed here: packages install into the in-browser Python runtime (use pip install).');
      return true;
    }
    if (PY_SERVER_MODULES.has(mod) || args.includes('runserver')) return fail(`python -m ${mod}: ${SERVER_HINT}`);
    if (args.includes('--reload') && !watchRef.current) startWatch(line);
    const argvList = [mod, ...args.filter((a) => a !== '--reload')];
    const code = `import runpy, sys\nsys.argv = ${JSON.stringify(argvList)}\nrunpy.run_module(${JSON.stringify(mod)}, run_name="__main__", alter_sys=True)\n`;
    return runInlineCode('py', code, [], stdin);
  };

  const compileC = async (cmd: string, argv: string[]): Promise<boolean> => {
    const rest = argv.slice(1);
    if (rest.some((a) => a === '--version' || a === '-v' || a === '-dumpversion')) {
      pushLog('stdout', VERSIONS.clang);
      return true;
    }
    if (rest.includes('-c')) return fail(`${cmd}: separate compilation (-c) is not supported; compile and link in one step: ${cmd} a.cpp b.cpp -o app`);
    let out = 'a.out';
    const sources: string[] = [];
    const userFlags: string[] = [];
    for (let i = 0; i < rest.length; i += 1) {
      const a = rest[i];
      if (a === '-o') out = rest[++i] ?? out;
      else if (a.startsWith('-o') && a.length > 2) out = a.slice(2);
      else if (/^-[IDU]$/.test(a)) userFlags.push(a + (rest[++i] ?? ''));
      else if (a.startsWith('-')) userFlags.push(a);
      else if (/\.(c|cc|cpp|cxx|c\+\+)$/i.test(a)) sources.push(resolvePath(a));
    }
    if (!sources.length) return fail(`${cmd}: fatal error: no input files`);
    for (const src of sources) if (!findNodeByPath(treeRef.current, src)) return fail(`${cmd}: error: no such file or directory: '${src}'`);
    const isCpp = cmd.includes('++') || sources.some((x) => !/\.c$/i.test(x));
    let ok = false;
    await withBusy(async () => {
      const files = await collectProjectFiles(PROJECT_FILE_EXTS.cpp);
      const res = await execInWorker('cpp', { entry: sources[0], files, isCpp, units: sources, userFlags });
      if (res.diagnostics) pushLog(res.ok ? 'warn' : 'stderr', res.diagnostics.trimEnd());
      if (res.ok && res.wasm) {
        const outPath = resolvePath(out);
        await saveWorkspaceFile(outPath, new Blob([res.wasm as BlobPart], { type: 'application/wasm' }));
        pushLog('system', `${res.cached ? 'Up to date' : `Compiled in ${res.durationMs} ms`} → ./${outPath} (${Math.round(res.wasm.length / 1024)} KB WebAssembly)`);
        ok = true;
      }
    });
    return ok;
  };

  const runBinary = async (argv: string[], stdin: string | undefined): Promise<boolean> => {
    const path = resolvePath(argv[0]);
    const node = findNodeByPath(treeRef.current, path);
    if (!node || node.kind !== 'file') return fail(`bash: ${argv[0]}: No such file or directory`);
    const bytes = await readNodeBytes(node);
    const isWasm = bytes[0] === 0 && bytes[1] === 0x61 && bytes[2] === 0x73 && bytes[3] === 0x6d;
    if (!isWasm) {
      // ./script.sh, ./tool.py: dispatch by extension / shebang.
      const text = new TextDecoder().decode(bytes);
      const shebang = text.match(/^#!\s*\S*?(?:\/env\s+)?(\w+)/)?.[1];
      if (detectLanguageCapability(node.name).canRun) return runSource(node, text, argv.slice(1), stdin);
      if (shebang && INTERPRETERS[INTERP_ALIASES[shebang] ?? shebang]) {
        const spec = INTERPRETERS[INTERP_ALIASES[shebang] ?? shebang];
        return runInlineCode(spec.lang, text, argv.slice(1), stdin);
      }
      return fail(`bash: ${argv[0]}: cannot execute binary file: Exec format error`);
    }
    let ok = false;
    setIsRunning(true);
    setProgramRunning(true);
    const runId = ++runIdRef.current;
    try {
      const res = await execInWorker(
        'wasi',
        { wasm: bytes, stdin: stdin ?? '', args: [node.name, ...argv.slice(1)] },
        { interactive: stdin === undefined }
      );
      ok = !!res.ok;
    } finally {
      if (runId === runIdRef.current) {
        setProgramRunning(false);
        setIsRunning(false);
      }
    }
    return ok;
  };

  const runJava = async (argv: string[], stdin: string | undefined): Promise<boolean> => {
    const rest = argv.slice(1);
    if (rest.some((a) => a === '-version' || a === '--version')) {
      pushLog('stdout', VERSIONS.java);
      return true;
    }
    let i = 0;
    for (; i < rest.length; i += 1) {
      const a = rest[i];
      if (a === '-jar') return fail('java -jar: running .jar applications is not supported; put library jars in lib/ and run your Main class.');
      if (a === '-cp' || a === '-classpath' || a === '--class-path') {
        i += 1;
        continue;
      }
      if (!a.startsWith('-')) break;
    }
    const target = rest[i];
    if (!target) return fail('Usage: java [options] <mainclass> [args...]  |  java <File.java> [args...]');
    const args = rest.slice(i + 1);
    if (target.endsWith('.java')) return runFileArg(target, args, stdin, 'java');
    // Class name: find its source (Main -> Main.java, com.acme.App -> com/acme/App.java).
    const rel = `${target.replace(/\./g, '/')}.java`;
    const candidates = [resolvePath(rel), rel, resolvePath(`src/${rel}`), resolvePath(`src/main/java/${rel}`)];
    let node = candidates.map((c) => findNodeByPath(treeRef.current, c)).find(Boolean) ?? null;
    if (!node) node = findWorkspaceFile(`${target.split('.').pop()}.java`);
    if (!node) return fail(`Error: Could not find or load main class ${target}\nCaused by: java.lang.ClassNotFoundException: ${target}`);
    const content = (await readWorkspaceText(node.path)) ?? '';
    return runSource(node, content, args, stdin);
  };

  const runJavac = async (argv: string[]): Promise<boolean> => {
    const files = argv.slice(1).filter((a) => a.endsWith('.java'));
    if (argv.includes('-version') || argv.includes('--version')) {
      pushLog('stdout', VERSIONS.javac);
      return true;
    }
    if (!files.length) return fail('error: no source files');
    let ok = true;
    for (const f of files) {
      const node = findNodeByPath(treeRef.current, resolvePath(f));
      if (!node) return fail(`error: file not found: ${f}`);
      const content = (await readWorkspaceText(node.path)) ?? '';
      ok = (await handleRunActive({ node, content }, { keepLogs: true, quiet: true, javaCompileOnly: true })) && ok;
    }
    return ok;
  };

  const runTsc = async (argv: string[]): Promise<boolean> => {
    const rest = argv.slice(1);
    if (rest.includes('-v') || rest.includes('--version')) {
      pushLog('stdout', VERSIONS.tsc);
      return true;
    }
    const outDirIdx = rest.indexOf('--outDir');
    const outDir = outDirIdx >= 0 ? rest[outDirIdx + 1] : null;
    let files = rest.filter((a, idx) => /\.(tsx?|mts|cts)$/.test(a) && rest[idx - 1] !== '--outDir');
    if (!files.length) {
      // `tsc` with a tsconfig: compile every .ts file in the workspace (skipping .d.ts).
      const all: string[] = [];
      const walk = (nodes: WorkspaceNode[]) => {
        for (const n of nodes) {
          if (n.kind === 'file' && /\.(tsx?)$/.test(n.name) && !n.name.endsWith('.d.ts')) all.push(n.path);
          else if (n.children) walk(n.children);
        }
      };
      walk(treeRef.current);
      if (!all.length) return fail('error TS18003: No inputs were found.');
      files = all;
    } else {
      files = files.map(resolvePath);
    }
    if (rest.includes('--noEmit')) {
      pushLog('stdout', 'Syntax OK (full type checking runs live in the editor).');
      return true;
    }
    let ok = true;
    await withBusy(async () => {
      for (const f of files) {
        const code = await readWorkspaceText(f);
        if (code === null) {
          ok = fail(`error TS6053: File '${f}' not found.`);
          continue;
        }
        const res = await execInWorker('universal', { action: 'ts-transpile', code, fileName: f });
        const text = (res as WorkerResult & { text?: string }).text;
        if (!res.ok || text === undefined) {
          ok = false;
          continue;
        }
        const base = f.replace(/\.(tsx?|mts|cts)$/, (m) => (m === '.mts' ? '.mjs' : m === '.cts' ? '.cjs' : '.js'));
        const target = outDir ? resolveShellPath(resolvePath(outDir), base.split('/').pop() || base) : base;
        await saveWorkspaceFile(target, text);
      }
    });
    return ok;
  };

  const runSqlite = async (argv: string[], stdin: string | undefined): Promise<boolean> => {
    const rest = argv.slice(1).filter((a) => !a.startsWith('-'));
    if (argv.includes('--version') || argv.includes('-version')) {
      pushLog('stdout', VERSIONS.sqlite3);
      return true;
    }
    const dbArg = rest[0] && !/\s/.test(rest[0]) && !/^(select|create|insert|update|delete|with|pragma|drop|alter)\b/i.test(rest[0]) ? rest[0] : null;
    const sql = (dbArg ? rest.slice(1) : rest).join(' ') || stdin || '';
    if (!sql.trim()) return fail('sqlite3: no SQL given (interactive mode is not available). Usage: sqlite3 app.db "SELECT ..." or sqlite3 app.db < schema.sql');
    const dbPath = dbArg && dbArg !== ':memory:' ? resolvePath(dbArg) : null;
    const dbNode = dbPath ? findNodeByPath(treeRef.current, dbPath) : null;
    const dbBytes = dbNode ? await readNodeBytes(dbNode) : undefined;
    let ok = false;
    await withBusy(async () => {
      const res = (await execInWorker('sql', { code: sql, dbBytes, exportDb: !!dbPath })) as WorkerResult & { dbBytes?: Uint8Array };
      ok = !!res.ok;
      // sqlite3's default "list" output mode: columns separated by |.
      for (const t of res.tables || []) {
        const lines = t.values.map((row) => row.map((v) => (v === null ? '' : String(v))).join('|'));
        if (lines.length) pushLog('stdout', lines.join('\n'));
        if (t.totalRows && t.totalRows > t.values.length) pushLog('warn', `... ${t.totalRows - t.values.length} more rows`);
      }
      if (ok && dbPath && res.dbBytes) {
        await saveWorkspaceFile(dbPath, new Blob([res.dbBytes as BlobPart], { type: 'application/vnd.sqlite3' }));
      }
    });
    return ok;
  };

  const runPackageScript = async (script: string | undefined, extra: string[], stdin: string | undefined, tool: string): Promise<boolean> => {
    const pkgText = await readWorkspaceText('package.json');
    let scripts: Record<string, string> = {};
    try {
      scripts = pkgText ? (JSON.parse(pkgText).scripts as Record<string, string>) || {} : {};
    } catch {
      return fail(`${tool} ERR! package.json is not valid JSON`);
    }
    if (!script) {
      const names = Object.keys(scripts);
      pushLog('stdout', names.length ? `Scripts available via \`${tool} run\`:\n${names.map((n) => `  ${n}\n    ${scripts[n]}`).join('\n')}` : 'No scripts in package.json.');
      return true;
    }
    const body = scripts[script];
    if (body === undefined) {
      if (script === 'test') return fail('Error: no test specified');
      return fail(`${tool} ERR! Missing script: "${script}"\n\nTo see a list of scripts, run:\n  ${tool} run`);
    }
    pushLog('system', `> ${script}\n> ${body}${extra.length ? ` ${extra.join(' ')}` : ''}`);
    const pre = scripts[`pre${script}`];
    if (pre && !(await runShellLine(pre, false, stdin))) return false;
    const ok = await runShellLine(`${body}${extra.length ? ` ${extra.map((a) => JSON.stringify(a)).join(' ')}` : ''}`, false, stdin);
    const post = scripts[`post${script}`];
    if (ok && post) return runShellLine(post, false, stdin);
    return ok;
  };

  const fileOps = {
    mkdir: async (args: string[]) => {
      const dirs = args.filter((a) => !a.startsWith('-'));
      if (!dirs.length) return fail('mkdir: missing operand');
      for (const d of dirs) {
        const path = resolvePath(d);
        const existing = findNodeByPath(treeRef.current, path);
        if (existing) {
          if (!args.includes('-p')) return fail(`mkdir: cannot create directory '${d}': File exists`);
          continue;
        }
        const handle = rootHandle ? await getOrCreateDirHandle(rootHandle, path) : undefined;
        setTreeSync((prev) => ensureDirInTree(prev, path, handle));
        treeRefreshHint.current.add(path);
      }
      return true;
    },
    touch: async (args: string[]) => {
      for (const f of args.filter((a) => !a.startsWith('-'))) {
        const path = resolvePath(f);
        if (!findNodeByPath(treeRef.current, path)) await saveWorkspaceFile(path, '');
      }
      return true;
    },
    rm: async (args: string[]) => {
      const recursive = args.some((a) => /^-[a-zA-Z]*r/i.test(a) || a === '--recursive');
      const force = args.some((a) => /^-[a-zA-Z]*f/.test(a) || a === '--force');
      const targets = args.filter((a) => !a.startsWith('-'));
      if (!targets.length) return fail('rm: missing operand');
      let ok = true;
      for (const t of targets) {
        const node = findNodeByPath(treeRef.current, resolvePath(t));
        if (!node) {
          if (!force) ok = fail(`rm: cannot remove '${t}': No such file or directory`);
          continue;
        }
        if (node.kind === 'directory' && !recursive) {
          ok = fail(`rm: cannot remove '${t}': Is a directory`);
          continue;
        }
        await handleDeleteNode(node, undefined, { skipConfirm: true });
      }
      return ok;
    },
    cpOrMv: async (args: string[], move: boolean) => {
      const name = move ? 'mv' : 'cp';
      const paths = args.filter((a) => !a.startsWith('-'));
      if (paths.length < 2) return fail(`${name}: missing destination file operand`);
      const dest = resolvePath(paths[paths.length - 1]);
      const destNode = findNodeByPath(treeRef.current, dest);
      for (const src of paths.slice(0, -1)) {
        const node = findNodeByPath(treeRef.current, resolvePath(src));
        if (!node) return fail(`${name}: cannot stat '${src}': No such file or directory`);
        const target = destNode?.kind === 'directory' ? `${dest}/${node.name}` : dest;
        if (move && !destNode) {
          // `mv old.py new.py`, `mv src lib/source`: rename (and move) in place, keeping open tabs.
          const destDir = getParentPath(dest);
          const destName = dest.split('/').pop() ?? '';
          const problem = validateEntryName(destName);
          if (problem) return fail(`mv: cannot move '${src}' to '${paths[paths.length - 1]}': ${problem}`);
          if (destDir && findNodeByPath(treeRef.current, destDir)?.kind !== 'directory') {
            return fail(`mv: cannot move '${src}' to '${paths[paths.length - 1]}': No such file or directory`);
          }
          if (node.kind === 'directory' && (dest === node.path || dest.startsWith(`${node.path}/`))) {
            return fail(`mv: cannot move '${src}' to a subdirectory of itself`);
          }
          if (!(await handleRelocateNode(node.path, destDir, destName))) return false;
          continue;
        }
        if (node.kind === 'directory') {
          if (move && destNode?.kind === 'directory') {
            await handleRelocateNode(node.path, dest);
            continue;
          }
          return fail(`${name}: directories can only be moved into an existing directory (-r copy is not supported)`);
        }
        if (move && destNode?.kind === 'directory') {
          await handleRelocateNode(node.path, dest);
          continue;
        }
        const data: string | Blob = BINARY_FILE_EXT.test(node.name) || node.blob
          ? new Blob([(await readNodeBytes(node)) as BlobPart])
          : ((await readWorkspaceText(node.path)) ?? '');
        await saveWorkspaceFile(target, data);
        if (move) await handleDeleteNode(node, undefined, { skipConfirm: true });
      }
      return true;
    },
  };
  const treeRefreshHint = useRef(new Set<string>());

  const textTool = async (cmd: string, args: string[], stdin: string | undefined): Promise<boolean> => {
    const nArg = args.find((a, idx) => /^-\d+$/.test(a) || args[idx - 1] === '-n');
    const n = nArg ? Math.abs(Number(nArg.replace(/^-/, ''))) : 10;
    let files = args.filter((a, idx) => !a.startsWith('-') && args[idx - 1] !== '-n');
    if (cmd === 'grep') files = []; // grep's first operand is the pattern; it reads its own files below
    const texts: string[] = [];
    if (files.length) {
      for (const f of files) {
        const t = await readFileOrNull(f);
        if (t === null) return fail(`${cmd}: ${f}: No such file or directory`);
        texts.push(t);
      }
    } else texts.push(stdin ?? '');
    const text = texts.join('');
    const lines = text.replace(/\n$/, '').split('\n');
    if (cmd === 'head') pushLog('stdout', lines.slice(0, n).join('\n'));
    else if (cmd === 'tail') pushLog('stdout', lines.slice(-n).join('\n'));
    else if (cmd === 'wc') {
      const l = text ? (text.match(/\n/g) || []).length : 0;
      const w = text.split(/\s+/).filter(Boolean).length;
      if (args.includes('-l')) pushLog('stdout', String(l));
      else if (args.includes('-w')) pushLog('stdout', String(w));
      else if (args.includes('-c')) pushLog('stdout', String(new TextEncoder().encode(text).length));
      else pushLog('stdout', `${l} ${w} ${new TextEncoder().encode(text).length}`);
    } else if (cmd === 'grep') {
      const pattern = args.find((a) => !a.startsWith('-'));
      if (!pattern) return fail('Usage: grep [-i] [-v] [-n] PATTERN [FILE...]');
      const fileArgs = args.filter((a) => !a.startsWith('-')).slice(1);
      const src = fileArgs.length ? (await Promise.all(fileArgs.map(readFileOrNull))).map((t) => t ?? '').join('') : stdin ?? '';
      let re: RegExp;
      try {
        re = new RegExp(pattern, args.includes('-i') ? 'i' : '');
      } catch {
        re = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), args.includes('-i') ? 'i' : '');
      }
      const invert = args.includes('-v');
      const matches = src.replace(/\n$/, '').split('\n').map((l, idx) => [l, idx + 1] as const).filter(([l]) => re.test(l) !== invert);
      if (!matches.length) return false;
      pushLog('stdout', matches.map(([l, idx]) => (args.includes('-n') ? `${idx}:${l}` : l)).join('\n'));
    } else if (cmd === 'sort') {
      const sorted = [...lines].sort(args.includes('-n') ? (a, b) => parseFloat(a) - parseFloat(b) : undefined);
      if (args.includes('-r')) sorted.reverse();
      pushLog('stdout', (args.includes('-u') ? [...new Set(sorted)] : sorted).join('\n'));
    } else if (cmd === 'uniq') {
      pushLog('stdout', lines.filter((l, idx) => idx === 0 || l !== lines[idx - 1]).join('\n'));
    }
    return true;
  };

  /** Execute one pipeline stage. Returns success (exit code 0). */
  const execStage = async (argv: string[], stdin: string | undefined, line: string): Promise<boolean> => {
    let cmd = argv[0];
    const args = argv.slice(1);

    // VAR=value cmd ...: environment prefixes are accepted and ignored.
    while (/^[A-Za-z_][A-Za-z0-9_]*=/.test(cmd) && argv.length > 1) {
      argv = argv.slice(1);
      cmd = argv[0];
    }
    if (argv.length === 1 && /^[A-Za-z_][A-Za-z0-9_]*=/.test(cmd)) return true;

    const interpName = INTERPRETERS[cmd] ? cmd : INTERP_ALIASES[cmd];
    if (interpName) return runInterpreter(interpName, [cmd, ...argv.slice(1)], stdin, line);
    if (cmd.includes('/') || cmd.startsWith('.')) return runBinary(argv, stdin);
    if (SERVER_COMMANDS.has(cmd)) return fail(`${cmd}: ${SERVER_HINT}`);
    if (UNREACHABLE_ECOSYSTEMS[cmd]) return fail(`${cmd}: ${UNREACHABLE_ECOSYSTEMS[cmd]}`);

    switch (cmd) {
      case 'help':
      case '--help':
        pushLog('stdout', TERMINAL_HELP);
        return true;
      case 'true':
      case ':':
        return true;
      case 'false':
        return false;
      case 'exit':
      case 'logout': {
        // Inside a chain/script (e.g. an npm script `... && exit 1`) `exit N` sets the status.
        const code = Number(args[0] ?? 0);
        if (Number.isFinite(code) && code !== 0) return false;
        if (!stopWatch() && !args.length) pushLog('stdout', 'There is nothing to exit — this terminal lives in the IDE.');
        return true;
      }
      case 'history':
        pushLog('stdout', termHistoryRef.current.map((h, idx) => `${String(idx + 1).padStart(4)}  ${h}`).join('\n'));
        return true;
      case 'pwd':
        pushLog('stdout', `/${cwdRef.current}`);
        return true;
      case 'cd': {
        const target = args[0] && args[0] !== '~' ? resolvePath(args[0]) : '';
        if (target) {
          const node = findNodeByPath(treeRef.current, target);
          if (!node && !treeRefreshHint.current.has(target)) return fail(`cd: ${args[0]}: No such file or directory`);
          if (node && node.kind !== 'directory') return fail(`cd: ${args[0]}: Not a directory`);
        }
        cwdRef.current = target;
        setTermCwd(target);
        return true;
      }
      case 'echo': {
        const noNewline = args[0] === '-n';
        const words = noNewline ? args.slice(1) : args.filter((a) => a !== '-e');
        const text = words.join(' ').replace(/\\n/g, args.includes('-e') ? '\n' : '\\n').replace(/\\t/g, args.includes('-e') ? '\t' : '\\t');
        pushLog('stdout', noNewline ? text : `${text}\n`);
        return true;
      }
      case 'cat': {
        const files = args.filter((a) => !a.startsWith('-') || a === '-');
        if (!files.length) {
          pushLog('stdout', stdin ?? '');
          return true;
        }
        let ok = true;
        for (const f of files) {
          const text = f === '-' ? stdin ?? '' : await readFileOrNull(f);
          if (text === null) ok = fail(`cat: ${f}: No such file or directory`);
          else pushLog('stdout', text);
        }
        return ok;
      }
      case 'head':
      case 'tail':
      case 'wc':
      case 'grep':
      case 'sort':
      case 'uniq':
        return textTool(cmd, args, stdin);
      case 'ls':
      case 'dir':
      case 'll': {
        const showAll = cmd === 'll' || args.some((a) => /^-[a-zA-Z]*l/.test(a));
        const dirArg = args.find((a) => !a.startsWith('-'));
        const dirPath = dirArg ? resolvePath(dirArg) : cwdRef.current;
        const dir = dirPath ? findNodeByPath(treeRef.current, dirPath) : null;
        if (dirPath && !dir) return fail(`ls: cannot access '${dirArg ?? dirPath}': No such file or directory`);
        if (dir && dir.kind === 'file') {
          pushLog('stdout', dir.name);
          return true;
        }
        const list = dir ? dir.children ?? [] : treeRef.current;
        pushLog(
          'stdout',
          showAll
            ? list.map((n) => `${n.kind === 'directory' ? 'drwxr-xr-x' : '-rw-r--r--'}  ${n.kind === 'directory' ? `${n.name}/` : n.name}`).join('\n')
            : list.map((n) => (n.kind === 'directory' ? `${n.name}/` : n.name)).join('  ')
        );
        return true;
      }
      case 'mkdir':
        return fileOps.mkdir(args);
      case 'touch':
        return fileOps.touch(args);
      case 'rm':
      case 'rmdir':
        return fileOps.rm(cmd === 'rmdir' ? ['-r', ...args] : args);
      case 'mv':
        return fileOps.cpOrMv(args, true);
      case 'cp':
        return fileOps.cpOrMv(args, false);
      case 'which':
      case 'type': {
        const known = (c: string) => !!(INTERPRETERS[c] || INTERP_ALIASES[c] || ['pip', 'pip3', 'npm', 'yarn', 'pnpm', 'gcc', 'g++', 'clang', 'clang++', 'javac', 'java', 'tsc', 'sqlite3', 'curl', 'wget', 'pytest'].includes(c));
        const missing = args.filter((c) => !known(c));
        if (args.filter(known).length) pushLog('stdout', args.filter(known).map((c) => `/usr/bin/${c}`).join('\n'));
        missing.forEach((c) => pushLog('stderr', `${c} not found`));
        return !missing.length;
      }
      case 'env':
      case 'printenv':
        pushLog('stdout', 'HOME=/\nPWD=/' + cwdRef.current + '\nSHELL=/bin/localcode-sh\nPATH=/usr/bin');
        return true;
      case 'export':
      case 'source':
      case '.':
      case 'set':
      case 'unset':
      case 'alias':
      case 'chmod':
      case 'conda':
      case 'deactivate':
        if (cmd === 'source' || cmd === '.') pushLog('stdout', 'Nothing to activate: Python packages live in the in-browser runtime.');
        return true;
      case 'watch': {
        const inner = line.replace(/^\s*watch\s+(-n\s*\S+\s+)?/, '');
        if (!inner.trim()) return fail('Usage: watch <command>   (re-runs on every save)');
        if (!watchRef.current) startWatch(inner);
        return runShellLine(inner, true, stdin);
      }
      case 'nodemon': {
        const file = args.find((a) => !a.startsWith('-'));
        const inner = file ? `node ${args.join(' ')}` : 'npm start';
        if (!watchRef.current) startWatch(inner);
        return runShellLine(inner, true, stdin);
      }
      case 'pytest':
      case 'py.test':
        return runPythonModule('pytest', args, stdin, line);
      case 'pip':
      case 'pip3':
        await pipCommand(args);
        return !stageErrorRef.current;
      case 'npm':
      case 'pnpm':
      case 'yarn': {
        let sub = args[0] ?? (cmd === 'yarn' || cmd === 'pnpm' ? 'install' : '');
        if (!sub) return fail(`Usage: ${cmd} <command>\n  install, uninstall, ls, run <script>, start, test, init`);
        if (sub === '-v' || sub === '--version') {
          pushLog('stdout', VERSIONS.npm);
          return true;
        }
        if (['add', 'i', 'ci', 'install'].includes(sub)) sub = 'install';
        if (sub === 'init' || sub === 'create') {
          if (sub === 'create' || args.some((a) => /vite|react|next/.test(a))) {
            return fail(`${cmd} ${args.join(' ')}: project generators need Node.js; create index.html + src/main.tsx yourself, then npm i react react-dom.`);
          }
          if (await readWorkspaceText('package.json')) return fail('package.json already exists');
          const pkg = { name: (workspaceName.replace(/ \(.*\)$/, '') || 'workspace').toLowerCase().replace(/[^a-z0-9-]+/g, '-'), version: '1.0.0', private: true, type: 'module', scripts: { start: 'node index.js', test: 'echo "Error: no test specified" && exit 1' }, dependencies: {} };
          await saveWorkspaceFile('package.json', `${JSON.stringify(pkg, null, 2)}\n`);
          pushLog('stdout', `Wrote to /package.json:\n\n${JSON.stringify(pkg, null, 2)}`);
          return true;
        }
        if (sub === 'run' || sub === 'run-script') return runPackageScript(args[1], args.slice(2).filter((a) => a !== '--'), stdin, cmd);
        if (['start', 'test', 't', 'tst', 'stop', 'restart'].includes(sub)) return runPackageScript(sub === 't' || sub === 'tst' ? 'test' : sub, args.slice(1).filter((a) => a !== '--'), stdin, cmd);
        if (['ls', 'list', 'uninstall', 'remove', 'rm', 'un', 'install'].includes(sub)) {
          await npmCommand(sub, args.slice(1));
          return !stageErrorRef.current;
        }
        if (cmd !== 'npm') return runPackageScript(sub, args.slice(1), stdin, cmd); // `yarn dev`, `pnpm build`
        return fail(`npm ${sub}: not supported here. Supported: install, uninstall, ls, run, start, test, init`);
      }
      case 'npx':
      case 'pnpx': {
        const tool = args[0];
        if (!tool) return fail('npx: missing command');
        if (['tsc', 'tsx', 'ts-node', 'nodemon', 'prettier'].includes(tool) && tool !== 'prettier') return execStage(args, stdin, line);
        if (SERVER_COMMANDS.has(tool) || /^create-/.test(tool)) return fail(`npx ${tool}: ${SERVER_COMMANDS.has(tool) ? SERVER_HINT : 'project generators need Node.js'}`);
        return fail(`npx ${tool}: CLI tools from npm cannot run (no Node.js). Import the package in a .js/.ts file instead.`);
      }
      case 'gcc':
      case 'g++':
      case 'clang':
      case 'clang++':
      case 'cc':
      case 'c++':
        return compileC(cmd, argv);
      case 'make':
      case 'cmake':
        return fail(`${cmd}: build systems are not available; compile directly, e.g. g++ -O2 src/*.cpp -o app && ./app`);
      case 'javac':
        return runJavac(argv);
      case 'java':
        return runJava(argv, stdin);
      case 'tsc':
        return runTsc(argv);
      case 'sqlite3':
        return runSqlite(argv, stdin);
      case 'curl':
      case 'wget':
        await downloadCommand(args, cmd === 'wget');
        return !stageErrorRef.current;
      case 'run': {
        const watch = args.includes('--watch') || args.includes('-w');
        const rest = args.filter((a) => a !== '--watch' && a !== '-w');
        if (watch && !watchRef.current) startWatch(['run', ...rest].join(' '));
        if (!rest.length) {
          if (!activeTab) return fail('run: no file is open');
          return runSource(activeTab.node, activeTab.content, [], stdin);
        }
        return runFileArg(rest[0], rest.slice(1), stdin, 'run');
      }
      default:
        break;
    }
    if (/\.(py|js|mjs|ts|rb|php|lua|r|sh|java|c|cpp|sql|clj|scm|pl|wat)$/i.test(cmd) && findWorkspaceFile(cmd)) {
      return fail(`${cmd}: command not found. Did you mean "run ${cmd}"?`);
    }
    return fail(`${cmd}: command not found. Type "help" for available commands.`);
  };

  /** Execute a whole command line: `a && b || c; d | e > out.txt`. */
  const runShellLine = async (line: string, fromWatch = false, inheritedStdin?: string): Promise<boolean> => {
    let chain: ChainItem[];
    try {
      chain = parseShell(line);
    } catch (err) {
      return fail(`bash: ${err instanceof Error ? err.message : String(err)}`);
    }
    let lastOk = true;
    for (const item of chain) {
      if (abortChainRef.current) break;
      if (item.op === '&&' && !lastOk) continue;
      if (item.op === '||' && lastOk) continue;
      let pipeInput: string | undefined = inheritedStdin;
      for (let s = 0; s < item.pipeline.length; s += 1) {
        const stage = item.pipeline[s];
        const isLast = s === item.pipeline.length - 1;
        let stdin = pipeInput;
        if (stage.stdinFile) {
          const text = await readFileOrNull(stage.stdinFile);
          if (text === null) {
            lastOk = fail(`bash: ${stage.stdinFile}: No such file or directory`);
            break;
          }
          stdin = text;
        }
        const capture = !isLast || !!stage.stdoutFile || !!stage.stderrFile;
        const prevCapture = captureRef.current;
        if (capture) {
          captureRef.current = { out: '', err: '', mergeStderr: !!stage.mergeStderr, captureStderr: !!stage.stderrFile };
        }
        stageErrorRef.current = false;
        let ok: boolean;
        try {
          ok = await execStage(stage.argv, stdin, line);
        } catch (err) {
          ok = fail(err instanceof Error ? err.message : String(err));
        }
        if (stageErrorRef.current) ok = false;
        const captured = captureRef.current;
        if (capture) captureRef.current = prevCapture;
        if (capture && captured) {
          if (stage.stdoutFile) {
            const target = resolvePath(stage.stdoutFile);
            const prev = stage.appendStdout ? (await readWorkspaceText(target)) ?? '' : '';
            await saveWorkspaceFile(target, prev + captured.out);
          }
          if (stage.stderrFile && stage.stderrFile !== '/dev/null') {
            await saveWorkspaceFile(resolvePath(stage.stderrFile), captured.err);
          }
          pipeInput = stage.stdoutFile ? '' : captured.out;
        }
        lastOk = ok;
      }
    }
    if (fromWatch && watchRef.current) pushLog('system', `[watch] waiting for changes... (save a file to re-run)`);
    return lastOk;
  };
  runShellRef.current = runShellLine;

  const runTerminalCommand = async (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    termHistoryRef.current = [...termHistoryRef.current.filter((h) => h !== trimmed), trimmed].slice(-200);
    termHistoryIdxRef.current = -1;
    if (/^(clear|cls|reset)$/.test(trimmed)) {
      setLogs([]);
      setSqlTables([]);
      return;
    }
    pushLog('system', `${cwdRef.current ? `~/${cwdRef.current}` : '~'} $ ${trimmed}`);
    if (isRunningRef.current) {
      pushLog('warn', 'A program or install is still running — press Stop (Shift+F5 or Ctrl+C) first.');
      return;
    }
    // R syntax typed directly: install.packages("x")
    if (/^\s*install\.packages\s*\(/.test(trimmed)) {
      await rInstallCommand(parseRInstall(trimmed) ?? []);
      return;
    }
    abortChainRef.current = false;
    await runShellLine(trimmed);
  };

  const openFileNode = async (node: WorkspaceNode) => {
    const content = await readNodeContent(node);
    disposeModels([node.path]);
    setTabs((prev) => [...prev.filter((t) => t.node.path !== node.path), { node, content, dirty: false }]);
    setActivePath(node.path);
    if (detectLanguageCapability(node.name).canPreview) setWorkspaceView('preview');
  };

  const handleOpenSingleFile = async () => {
    const picker = (window as unknown as {
      showOpenFilePicker?: (opts?: { multiple?: boolean }) => Promise<FileSystemFileHandle[]>;
    }).showOpenFilePicker;
    if (!picker) {
      fallbackFileInputRef.current?.click();
      return;
    }
    try {
      const [fileHandle] = await picker({ multiple: false });
      if (!fileHandle) return;
      await openFileNode({ id: fileHandle.name, name: fileHandle.name, path: fileHandle.name, kind: 'file', fileHandle });
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') pushLog('stderr', `Open file failed: ${(err as Error).message}`);
    }
  };

  const handleFallbackFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const content = await file.text();
    await openFileNode({ id: file.name, name: file.name, path: file.name, kind: 'file', content });
  };

  const openFolderAction = () => {
    if (hasFsApi) void handlePickLocalFolder();
    else fallbackFolderInputRef.current?.click();
  };

  // Latest handlers for keyboard shortcuts (Monaco commands + window listener read this ref).
  shortcutsRef.current = {
    openFolder: openFolderAction,
    openFile: () => void handleOpenSingleFile(),
    save: () => void handleSaveActive(),
    run: () => void handleRunActive(),
    stop: () => {
      if (isRunningRef.current || watchRef.current) handleStopWorkers();
    },
    togglePreview: () => setWorkspaceView((current) =>
      current === 'preview' ? 'editor' : activeCapability?.canPreview ? 'preview' : 'editor'
    ),
  };

  // VS Code-style global shortcuts when focus is outside the editor.
  useEffect(() => {
    let hintTimer = 0;
    const clearChord = () => {
      chordRef.current = 0;
      setChordHint(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('.monaco-editor')) return; // Monaco handles its own commands/chords
      const actions = shortcutsRef.current;
      if (!actions) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (chordRef.current && performance.now() - chordRef.current < 3000) {
        if (['control', 'meta', 'shift', 'alt'].includes(key)) return;
        e.preventDefault();
        clearChord();
        window.clearTimeout(hintTimer);
        if (key === 'o') actions.openFolder();
        return;
      }
      if (mod && !e.shiftKey && !e.altKey && key === 'k') {
        e.preventDefault();
        chordRef.current = performance.now();
        setChordHint('(Ctrl+K) was pressed. Waiting for second key of chord...');
        window.clearTimeout(hintTimer);
        hintTimer = window.setTimeout(clearChord, 3000);
        return;
      }
      if (mod && e.shiftKey && key === 'v') {
        e.preventDefault();
        actions.togglePreview();
      } else if (mod && key === 's') {
        e.preventDefault();
        actions.save();
      } else if (mod && !e.shiftKey && key === 'o') {
        e.preventDefault();
        actions.openFile();
      } else if ((mod && key === 'enter') || (key === 'f5' && !e.shiftKey)) {
        e.preventDefault();
        actions.run();
      } else if (key === 'f5' && e.shiftKey) {
        e.preventDefault();
        actions.stop();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(hintTimer);
    };
  }, []);

  const treeHandlersRef = useRef({
    open: handleOpenFile,
    remove: handleDeleteNode,
    move: handleRelocateNode,
    startRename,
    commitRename,
    cancelRename,
    renameProblem,
  });
  treeHandlersRef.current = {
    open: handleOpenFile,
    remove: handleDeleteNode,
    move: handleRelocateNode,
    startRename,
    commitRename,
    cancelRename,
    renameProblem,
  };

  // Auto-scroll the console while output streams, unless the user scrolled up to read.
  useEffect(() => {
    const scroller = consoleEndRef.current?.closest('.overflow-auto') as HTMLElement | null;
    if (!scroller) return;
    const nearBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120;
    if (nearBottom || logs.length <= 1) scroller.scrollTop = scroller.scrollHeight;
  }, [logs, sqlTables]);

  const renderTreeNodes = (nodes: WorkspaceNode[], depth = 0): React.ReactNode =>
    nodes.map((node) => {
      const cap = node.kind === 'file' ? detectLanguageCapability(node.name) : null;
      const isExpanded = !!expandedDirs[node.path];
      const tierDotColor =
        cap?.tier === 'wasm-full'
          ? 'bg-emerald-400'
          : cap?.tier === 'preview-only'
          ? 'bg-sky-400'
          : cap?.tier === 'wasm-tooling-only'
          ? 'bg-amber-400'
          : 'bg-rose-400';

      const targetDirForDrop = node.kind === 'directory' ? node.path : getParentPath(node.path);
      const isDropTarget =
        draggedNodePath !== null &&
        draggedNodePath !== node.path &&
        dropTargetDirPath === targetDirForDrop &&
        node.kind === 'directory';

      return (
        <div key={node.id}>
          <div
            draggable={renamingPath !== node.path}
            onDragStart={(e) => {
              e.stopPropagation();
              internalDragPathRef.current = node.path;
              setDraggedNodePath(node.path);
              e.dataTransfer.setData('application/x-wasm-studio-node', node.path);
              e.dataTransfer.effectAllowed = 'move';
            }}
            onDragOver={(e) => {
              if (!internalDragPathRef.current) return;
              e.preventDefault();
              e.stopPropagation();
              e.dataTransfer.dropEffect = 'move';
              setDropTargetDirPath(targetDirForDrop);
            }}
            onDrop={(e) => {
              const sourcePath =
                internalDragPathRef.current ||
                e.dataTransfer.getData('application/x-wasm-studio-node');
              if (!sourcePath) return;
              e.preventDefault();
              e.stopPropagation();
              internalDragPathRef.current = null;
              setDraggedNodePath(null);
              setDropTargetDirPath(null);
              void treeHandlersRef.current.move(sourcePath, targetDirForDrop);
            }}
            onDragEnd={() => {
              internalDragPathRef.current = null;
              setDraggedNodePath(null);
              setDropTargetDirPath(null);
            }}
            style={{ paddingLeft: `${10 + depth * 12}px` }}
            className={`group w-full flex items-center justify-between pr-2 py-1 text-left text-xs hover:bg-[#2a2d2e] ${
              draggedNodePath === node.path ? 'opacity-50' : ''
            } ${
              isDropTarget
                ? 'bg-[#094771]/70 ring-1 ring-inset ring-sky-400 text-white'
                : activePath === node.path
                ? 'bg-[#37373d] text-white'
                : 'text-[#cccccc]'
            }`}
          >
            {renamingPath === node.path ? (
              <div className="flex-1 min-w-0 flex items-center gap-1 relative">
                {node.kind === 'directory' ? (
                  <FolderOpen className="w-3.5 h-3.5 text-amber-300 shrink-0 ml-3.5" />
                ) : (
                  <FileCode2 className="w-3.5 h-3.5 text-sky-300 shrink-0 ml-3.5" />
                )}
                <input
                  autoFocus
                  defaultValue={node.name}
                  spellCheck={false}
                  aria-label={`Rename ${node.name}`}
                  onFocus={(e) => {
                    // Like VS Code: select the name without its extension (Tab/Home/End to edit it).
                    const dot = node.kind === 'file' ? node.name.lastIndexOf('.') : -1;
                    e.currentTarget.setSelectionRange(0, dot > 0 ? dot : node.name.length);
                  }}
                  onChange={(e) => setRenameError(treeHandlersRef.current.renameProblem(node, e.currentTarget.value.trim()))}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (!treeHandlersRef.current.renameProblem(node, e.currentTarget.value.trim())) {
                        void treeHandlersRef.current.commitRename(node, e.currentTarget.value);
                      }
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      treeHandlersRef.current.cancelRename();
                    }
                  }}
                  onBlur={(e) => {
                    // Clicking away keeps a valid name (VS Code behaviour) and drops an invalid one.
                    const value = e.currentTarget.value;
                    if (treeHandlersRef.current.renameProblem(node, value.trim())) treeHandlersRef.current.cancelRename();
                    else void treeHandlersRef.current.commitRename(node, value);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  onDragStart={(e) => e.preventDefault()}
                  className={`flex-1 min-w-0 bg-[#1b1b1b] text-white text-xs px-1 py-0.5 outline-none border ${
                    renameError ? 'border-rose-500' : 'border-sky-500'
                  }`}
                />
                {renameError && (
                  <div className="absolute left-5 right-0 top-full z-20 mt-0.5 px-1.5 py-1 text-[11px] leading-snug bg-[#5a1d1d] border border-rose-500 text-rose-100 whitespace-normal">
                    {renameError}
                  </div>
                )}
              </div>
            ) : (
            <button
              onClick={() => void treeHandlersRef.current.open(node)}
              onKeyDown={(e) => {
                if (e.key === 'F2') {
                  e.preventDefault();
                  treeHandlersRef.current.startRename(node);
                } else if (e.key === 'Delete') {
                  e.preventDefault();
                  void treeHandlersRef.current.remove(node);
                }
              }}
              className="flex-1 min-w-0 flex items-center gap-1 text-left truncate"
              title={`${node.path} (F2 to rename)`}
            >
              {node.kind === 'directory' ? (
                <>
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5 text-[#858585] shrink-0" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-[#858585] shrink-0" />
                  )}
                  <FolderOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                </>
              ) : (
                <FileCode2 className="w-3.5 h-3.5 text-sky-300 shrink-0 ml-3.5" />
              )}
              <span className="truncate">{node.name}</span>
            </button>
            )}
            <div className="flex items-center gap-1.5 shrink-0 ml-1">
              {renamingPath !== node.path && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    treeHandlersRef.current.startRename(node);
                  }}
                  title={`Rename ${node.name} (F2)`}
                  aria-label={`Rename ${node.name}`}
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 rounded hover:bg-[#3e3e42] text-[#858585] hover:text-sky-300 transition-opacity"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              )}
              <button
                onClick={(e) => void treeHandlersRef.current.remove(node, e)}
                title={`Delete ${node.name}`}
                aria-label={`Delete ${node.name}`}
                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 rounded hover:bg-[#3e3e42] text-[#858585] hover:text-rose-400 transition-opacity"
              >
                <Trash2 className="w-3 h-3" />
              </button>
              {cap && (
                <span
                  title={cap.tierLabel}
                  className={`w-2 h-2 rounded-full shrink-0 ${tierDotColor}`}
                />
              )}
            </div>
          </div>
          {node.kind === 'directory' &&
            isExpanded &&
            node.children &&
            renderTreeNodes(node.children, depth + 1)}
        </div>
      );
    });

  // Only re-render the explorer when something it shows changes (not on every keystroke).
  const renderedTree = useMemo(
    () => renderTreeNodes(tree),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tree, expandedDirs, activePath, draggedNodePath, dropTargetDirPath, renamingPath, renameError]
  );

  const isLargeFile = (activeTab?.content.length ?? 0) > 400_000;
  const editorOptions = useMemo(
    () => ({
      minimap: { enabled: !isLargeFile },
      fontSize: 14,
      automaticLayout: true,
      scrollBeyondLastLine: false,
      tabSize: 2,
      snippetSuggestions: 'top' as const,
      tabCompletion: 'on' as const,
      largeFileOptimizations: true,
      smoothScrolling: false,
      renderValidationDecorations: 'on' as const,
      occurrencesHighlight: (isLargeFile ? 'off' : 'singleFile') as 'off' | 'singleFile',
      folding: !isLargeFile,
    }),
    [isLargeFile]
  );

  const filteredCapabilities = useMemo(() => {
    if (tierFilter === 'all') return LANGUAGE_CAPABILITIES;
    return LANGUAGE_CAPABILITIES.filter((c) => c.tier === tierFilter);
  }, [tierFilter]);

  return (
    <div data-theme={theme} className="h-screen w-screen flex flex-col bg-[#1e1e1e] text-[#cccccc] select-none overflow-hidden font-sans relative">
      {/* Drag-and-Drop Overlay */}
      {isDraggingOver && (
        <div className="fixed inset-0 z-50 bg-[#0e639c]/30 backdrop-blur-xs border-2 border-dashed border-sky-400 flex flex-col items-center justify-center pointer-events-none">
          <UploadCloud className="w-12 h-12 text-sky-300 mb-2" />
          <p className="text-base font-semibold text-white">
            Drop folder or file to open inside Wasm Code Studio
          </p>
          <p className="text-xs text-sky-200 mt-1">
            Mounted directly in your browser workspace — zero server uploads
          </p>
        </div>
      )}

      {/* Hidden directory input for Firefox/Safari/fallback */}
      <input
        ref={(el) => {
          fallbackFolderInputRef.current = el;
          if (el) {
            el.webkitdirectory = true;
            el.setAttribute('webkitdirectory', '');
            el.setAttribute('directory', '');
          }
        }}
        type="file"
        multiple
        className="hidden"
        onChange={handleFallbackFolderUpload}
      />

      <input ref={fallbackFileInputRef} type="file" className="hidden" onChange={handleFallbackFileUpload} />

      {/* Top Title / Action Bar */}
      <header className="h-9 bg-[#323233] border-b border-[#252526] flex items-center justify-between px-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-white">Wasm Code Studio</span>
          <span className="px-1.5 py-0.5 rounded bg-[#252526] text-[11px] text-emerald-400 border border-emerald-500/30">
            15+ Languages • 100% Client-Side
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
            className="p-1.5 rounded hover:bg-[#3e3e42]"
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          {activeCapability?.canPreview && (
            <button
              onClick={() => setWorkspaceView('preview')}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#2d2d30] hover:bg-[#3e3e42]"
              title="Open Live Preview (Ctrl+Shift+V)"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview
            </button>
          )}
          {activeTab && (
            <>
              <button
                onClick={handleSaveActive}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#2d2d30] hover:bg-[#3e3e42] text-white"
                title="Save to local disk (Ctrl+S)"
              >
                <Save className="w-3.5 h-3.5 text-sky-400" />
                Save
              </button>
              <button
                onClick={handleDownloadActiveFile}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#2d2d30] hover:bg-[#3e3e42]"
                title="Download copy of current file"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => {
                  setActivityTab('explorer');
                  startRename(activeTab.node);
                }}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#2d2d30] hover:bg-[#3e3e42]"
                title="Rename current file (F2 in the Explorer)"
                aria-label="Rename current file"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => handleDeleteNode(activeTab.node)}
                className="flex items-center gap-1 px-2 py-1 rounded bg-[#2d2d30] hover:bg-rose-900/60 hover:text-rose-200"
                title="Delete current file"
                aria-label="Delete current file"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {(isRunning || watchCommand) && (
            <button
              onClick={handleStopWorkers}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-rose-700 hover:bg-rose-600 text-white font-medium"
              title="Stop execution (Shift+F5)"
            >
              <Square className="w-3 h-3 fill-current" />
              Stop
            </button>
          )}

          {activeCapability?.canRun && (
            <button
              onClick={() => void handleRunActive()}
              disabled={isRunning}
              title="Run (F5 / Ctrl+Enter)"
              className="flex items-center gap-1.5 px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium"
            >
              {isRunning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current" />
              )}
              run
            </button>
          )}
        </div>
      </header>

      {/* Main Workbench Area */}
      <div className="flex-1 flex min-h-0">
        {/* Activity Bar */}
        <aside className="w-12 bg-[#333333] border-r border-[#252526] flex flex-col items-center py-2 gap-3">
          <button
            onClick={() => setActivityTab('explorer')}
            className={`p-2 rounded ${
              activityTab === 'explorer' ? 'text-white border-l-2 border-sky-400' : 'text-[#858585] hover:text-white'
            }`}
            title="Local File Explorer"
          >
            <FolderTree className="w-5 h-5" />
          </button>
          <button
            onClick={() => setActivityTab('limitations')}
            className={`p-2 rounded ${
              activityTab === 'limitations'
                ? 'text-white border-l-2 border-amber-400'
                : 'text-[#858585] hover:text-white'
            }`}
            title="Language Support & Browser Limitations"
          >
            <ShieldAlert className="w-5 h-5" />
          </button>
        </aside>

        {/* Primary Side Bar */}
        <aside className="w-72 bg-[#252526] border-r border-[#1e1e1e] flex flex-col min-h-0">
          {activityTab === 'explorer' ? (
            <>
              <div className="p-2.5 border-b border-[#1e1e1e] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#bbbbbb]">
                    Explorer
                  </span>
                  <button
                    onClick={handleNewFile}
                    className="p-1 rounded hover:bg-[#37373d]"
                    title="New File"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => void handleOpenSingleFile()}
                    className="p-1 rounded hover:bg-[#37373d]"
                    title="Open File (Ctrl+O)"
                  >
                    <FileCode2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {hasFsApi ? (
                  <button
                    onClick={handlePickLocalFolder}
                    title="Open Folder (Ctrl+K Ctrl+O)"
                    className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-xs font-medium"
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    Open Local PC Folder
                  </button>
                ) : (
                  <div className="space-y-1.5">
                    <div className="p-2 rounded bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200">
                      Direct disk handles (<code>showDirectoryPicker</code>) are disabled in this browser. Select a folder below or drag & drop any folder onto this window.
                    </div>
                    <button
                      onClick={() => fallbackFolderInputRef.current?.click()}
                      className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-xs font-medium"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Select Local Folder
                    </button>
                  </div>
                )}

                <div className="text-[11px] text-[#969696] truncate" title={workspaceName}>
                  Workspace: <span className="text-[#cccccc]">{workspaceName}</span>
                </div>
              </div>

              <div
                onDragOver={(e) => {
                  if (!internalDragPathRef.current) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  setDropTargetDirPath('');
                }}
                onDrop={(e) => {
                  const sourcePath =
                    internalDragPathRef.current ||
                    e.dataTransfer.getData('application/x-wasm-studio-node');
                  if (!sourcePath) return;
                  e.preventDefault();
                  internalDragPathRef.current = null;
                  setDraggedNodePath(null);
                  setDropTargetDirPath(null);
                  void handleRelocateNode(sourcePath, '');
                }}
                className={`flex-1 overflow-y-auto py-1 ${
                  draggedNodePath && dropTargetDirPath === ''
                    ? 'ring-1 ring-inset ring-sky-400/70 bg-[#094771]/20'
                    : ''
                }`}
              >
                {renderedTree}
              </div>

              {/* Legend */}
              <div className="p-2.5 border-t border-[#1e1e1e] text-[11px] text-[#969696] space-y-1">
                <div className="font-semibold text-[#bbbbbb]">Runtime Indicators</div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" /> Wasm / Worker Executable (15)
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-sky-400" /> Live Preview / Validation
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400" /> Syntax Only (Exceeds Tab RAM)
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-400" /> Blocked by Browser Sandbox
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
              <div className="font-semibold uppercase tracking-wider text-[11px] text-amber-300">
                Client-Side Capability Audit
              </div>

              <div className="p-2.5 rounded bg-[#1e1e1e] border border-[#333333] space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span>Local Disk API:</span>
                  <span className={hasFsApi ? 'text-emerald-400' : 'text-amber-400'}>
                    {hasFsApi ? 'Available (Read/Write)' : 'Fallback / Drag-Drop'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>SharedArrayBuffer:</span>
                  <span className={hasSharedArrayBuffer ? 'text-emerald-400' : 'text-amber-400'}>
                    {hasSharedArrayBuffer ? 'Isolated (COOP/COEP)' : 'Single-Threaded'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Loaded Runtimes:</span>
                  <span className="text-sky-300">{loadedRuntimes.length}</span>
                </div>
                <div className="text-[#858585] pt-1">
                  Browser tabs enforce a ~2–4 GB Wasm heap ceiling and block raw TCP/UDP sockets or host processes.
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                {(['all', 'wasm-full', 'preview-only', 'wasm-tooling-only', 'unsupported-browser'] as const).map(
                  (f) => (
                    <button
                      key={f}
                      onClick={() => setTierFilter(f)}
                      className={`px-2 py-0.5 rounded text-[10px] ${
                        tierFilter === f ? 'bg-sky-600 text-white' : 'bg-[#333333] text-[#cccccc]'
                      }`}
                    >
                      {f === 'all' ? 'All' : f}
                    </button>
                  )
                )}
              </div>

              <div className="space-y-2">
                {filteredCapabilities.map((cap) => (
                  <div
                    key={cap.id}
                    className="p-2 rounded bg-[#1e1e1e] border border-[#333333] space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">{cap.name}</span>
                      <span className="text-[10px] text-[#969696]">{cap.approxPayload}</span>
                    </div>
                    <div
                      className={`text-[11px] font-medium ${
                        cap.tier === 'wasm-full'
                          ? 'text-emerald-400'
                          : cap.tier === 'preview-only'
                          ? 'text-sky-400'
                          : cap.tier === 'wasm-tooling-only'
                          ? 'text-amber-400'
                          : 'text-rose-400'
                      }`}
                    >
                      {cap.tierLabel}
                    </div>
                    <p className="text-[11px] text-[#a0a0a0] leading-relaxed">{cap.limitationSummary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Center Editor + Bottom Console Split */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Open File Tabs */}
          <div className="h-9 bg-[#252526] flex items-center overflow-x-auto border-b border-[#1e1e1e]">
            {tabs.map((tab) => {
              const isActive = tab.node.path === activePath;
              return (
                <div
                  key={tab.node.path}
                  onClick={() => setActivePath(tab.node.path)}
                  className={`h-full flex items-center gap-2 px-3 text-xs cursor-pointer border-r border-[#1e1e1e] ${
                    isActive
                      ? 'bg-[#1e1e1e] text-white border-t-2 border-t-sky-400'
                      : 'bg-[#2d2d2d] text-[#969696] hover:bg-[#2a2a2a]'
                  }`}
                >
                  <span>{tab.node.name}</span>
                  {tab.dirty && <span className="w-2 h-2 rounded-full bg-amber-400" />}
                  <button
                    onClick={(e) => handleCloseTab(tab.node.path, e)}
                    className="hover:bg-[#3c3c3c] rounded p-0.5"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
            <div className="ml-auto flex h-full shrink-0 items-center border-l border-[#1e1e1e]">
              <button
                onClick={() => setWorkspaceView('editor')}
                aria-pressed={workspaceView === 'editor'}
                className={`h-full px-3 text-xs border-t-2 ${
                  workspaceView === 'editor'
                    ? 'bg-[#1e1e1e] text-white border-t-sky-400'
                    : 'bg-[#252526] text-[#969696] border-t-transparent hover:bg-[#2a2a2a]'
                }`}
              >
                Editor
              </button>
              <button
                onClick={() => setWorkspaceView('preview')}
                disabled={!activeCapability?.canPreview}
                aria-pressed={workspaceView === 'preview'}
                title="Live Preview (Ctrl+Shift+V)"
                className={`h-full px-3 text-xs border-t-2 disabled:opacity-40 ${
                  workspaceView === 'preview'
                    ? 'bg-[#1e1e1e] text-white border-t-sky-400'
                    : 'bg-[#252526] text-[#969696] border-t-transparent hover:bg-[#2a2a2a]'
                }`}
              >
                Live Preview
              </button>
            </div>
          </div>

          {/* Transparent Limitation Banner for Partial / Unsupported Languages */}
          {activeCapability &&
            (activeCapability.tier === 'wasm-tooling-only' ||
              activeCapability.tier === 'unsupported-browser') && (
              <div className="bg-amber-950/60 border-b border-amber-500/40 px-4 py-2 flex items-start justify-between gap-3 text-xs">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-amber-200">
                      {activeCapability.name} — {activeCapability.tierLabel}:
                    </span>{' '}
                    <span className="text-amber-100/90">{activeCapability.limitationSummary}</span>
                    <div className="text-[11px] text-amber-200/70 mt-0.5">{activeCapability.details}</div>
                  </div>
                </div>
                <button
                  onClick={() => setActivityTab('limitations')}
                  className="shrink-0 px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-[11px]"
                >
                  View Matrix
                </button>
              </div>
            )}

          {/* Monaco Editor */}
          <div className="flex-1 min-h-0">
            {workspaceView === 'preview' ? (
              activeTab && activeCapability?.canPreview ? (
                activeCapability.id === 'html-svg' ? (
                  <iframe
                    title="Sandboxed HTML Preview"
                    sandbox="allow-scripts"
                    srcDoc={themedHtmlPreviewDoc(activeTab.content, theme)}
                    className="w-full h-full border-0"
                    style={{ backgroundColor: theme === 'dark' ? '#1e1e1e' : '#ffffff' }}
                  />
                ) : (
                  <iframe
                    title="Markdown Preview"
                    sandbox="allow-scripts"
                    srcDoc={markdownPreviewDoc(activeTab.content, theme)}
                    className="w-full h-full border-0"
                  />
                )
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-[#858585]">
                  Live Preview is available for HTML, SVG, and Markdown files.
                </div>
              )
            ) : activeTab && activeCapability ? (
              <Editor
                key={workspaceGen}
                height="100%"
                theme={theme === 'dark' ? 'vs-dark' : 'vs-light'}
                path={activeTab.node.path}
                language={activeCapability.monacoLanguage}
                defaultValue={activeTab.content}
                onMount={handleEditorMount}
                onChange={handleEditorChange}
                options={editorOptions}
              />
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-sm text-[#858585] gap-2">
                <Info className="w-6 h-6 text-sky-400" />
                <p>Select a file from the Explorer, click Open Local PC Folder, or drag & drop a folder here.</p>
              </div>
            )}
          </div>

          {/* Bottom Output & Live Preview Panel */}
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              const startY = e.clientY;
              const startH = panelHeight;
              const onMove = (ev: MouseEvent) => {
                const maxH = window.innerHeight - 160;
                setPanelHeight(Math.min(maxH, Math.max(80, startH + (startY - ev.clientY))));
              };
              const onUp = () => {
                window.removeEventListener('mousemove', onMove);
                window.removeEventListener('mouseup', onUp);
              };
              window.addEventListener('mousemove', onMove);
              window.addEventListener('mouseup', onUp);
            }}
            className="h-1 cursor-row-resize bg-[#333333] hover:bg-sky-500 transition-colors"
            title="Drag to resize panel"
          />
          <section style={{ height: panelHeight }} className="bg-[#1e1e1e] flex flex-col shrink-0">
            <div className="h-8 bg-[#252526] px-3 flex items-center justify-between border-b border-[#1e1e1e] text-xs">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1.5 h-8 border-b-2 border-sky-400 text-white">
                  <Terminal className="w-3.5 h-3.5" />
                  Terminal
                </div>
              </div>
              <button
                onClick={() => {
                  setLogs([]);
                  setSqlTables([]);
                }}
                className="text-[11px] text-[#858585] hover:text-white"
              >
                Clear
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-auto font-mono text-xs select-text p-3">
              {
                <div className="space-y-1.5">
                  {logs.map((line, i) => (
                    <div
                      key={i}
                      className={
                        line.level === 'stderr'
                          ? 'text-rose-400 whitespace-pre-wrap'
                          : line.level === 'warn'
                          ? 'text-amber-300 whitespace-pre-wrap'
                          : line.level === 'system'
                          ? 'text-sky-400'
                          : 'text-[#e5e5e5] whitespace-pre-wrap'
                      }
                    >
                      {line.text}
                    </div>
                  ))}

                  {sqlTables.map((table, tIdx) => (
                    <div key={tIdx} className="mt-2 overflow-x-auto border border-[#333333] rounded">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-[#252526] text-sky-300">
                          <tr>
                            {table.columns.map((col, cIdx) => (
                              <th key={cIdx} className="px-2.5 py-1 border-b border-[#333333]">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {table.values.map((row, rIdx) => (
                            <tr key={rIdx} className="border-b border-[#2a2a2a]">
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} className="px-2.5 py-1 text-[#d4d4d4]">
                                  {String(cell)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {table.totalRows !== undefined && table.totalRows > table.values.length && (
                        <div className="px-2.5 py-1 text-amber-300 bg-[#252526]">
                          Showing first {table.values.length.toLocaleString()} of {table.totalRows.toLocaleString()} rows.
                        </div>
                      )}
                    </div>
                  ))}
                  <div ref={consoleEndRef} />
                </div>
              }
            </div>
            <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const line = termInput;
                  setTermInput('');
                  // While a program runs, Enter sends the line to its standard input.
                  if (programRunningRef.current) submitStdin(line);
                  else void runTerminalCommand(line);
                }}
                className="h-8 shrink-0 flex items-center gap-2 px-3 border-t border-[#2a2a2a] bg-[#1b1b1b] font-mono text-xs"
                onClick={() => termInputRef.current?.focus()}
              >
                {watchCommand && (
                  <span className="text-amber-300 select-none" title={`Re-runs on save: ${watchCommand}`}>
                    [watch]
                  </span>
                )}
                {programRunning ? (
                  <span
                    className={`select-none ${awaitingInput ? 'text-emerald-400 animate-pulse' : 'text-[#5a5a5a]'}`}
                    title="Standard input of the running program"
                  >
                    {awaitingInput ? 'input ›' : '›'}
                  </span>
                ) : (
                  <>
                    <span className="text-sky-400 select-none">{termCwd ? `~/${termCwd}` : '~'}</span>
                    <span className="text-emerald-400 select-none">$</span>
                  </>
                )}
                <input
                  ref={termInputRef}
                  value={termInput}
                  onChange={(e) => setTermInput(e.target.value)}
                  onPaste={(e) => {
                    // Multi-line paste into a running program = several input lines.
                    const text = e.clipboardData.getData('text');
                    if (!programRunningRef.current || !/\r?\n/.test(text)) return;
                    e.preventDefault();
                    const el = e.currentTarget;
                    const before = termInput.slice(0, el.selectionStart ?? termInput.length);
                    const after = termInput.slice(el.selectionEnd ?? termInput.length);
                    const parts = (before + text + after).split(/\r?\n/);
                    const rest = parts.pop() ?? '';
                    parts.forEach((l) => submitStdin(l));
                    setTermInput(rest);
                  }}
                  onKeyDown={(e) => {
                    const hist = termHistoryRef.current;
                    if (e.key === 'd' && e.ctrlKey && programRunningRef.current) {
                      // Ctrl+D: end of input (on a non-empty line it first sends that text).
                      e.preventDefault();
                      if (termInput) submitStdin(termInput);
                      submitStdin(null);
                      setTermInput('');
                      return;
                    }
                    if (programRunningRef.current && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) return;
                    if (e.key === 'ArrowUp' && hist.length) {
                      e.preventDefault();
                      const idx = termHistoryIdxRef.current < 0 ? hist.length - 1 : Math.max(0, termHistoryIdxRef.current - 1);
                      termHistoryIdxRef.current = idx;
                      setTermInput(hist[idx]);
                    } else if (e.key === 'ArrowDown' && termHistoryIdxRef.current >= 0) {
                      e.preventDefault();
                      const idx = termHistoryIdxRef.current + 1;
                      termHistoryIdxRef.current = idx >= hist.length ? -1 : idx;
                      setTermInput(idx >= hist.length ? '' : hist[idx]);
                    } else if (e.key === 'c' && e.ctrlKey && !window.getSelection()?.toString()) {
                      e.preventDefault();
                      if (isRunningRef.current || watchRef.current) handleStopWorkers();
                      else {
                        pushLog('system', `${termInput}^C`);
                        setTermInput('');
                      }
                    } else if (e.key === 'l' && e.ctrlKey) {
                      e.preventDefault();
                      setLogs([]);
                      setSqlTables([]);
                    }
                  }}
                  spellCheck={false}
                  autoComplete="off"
                  placeholder={
                    awaitingInput
                      ? 'The program is waiting for input: type a line and press Enter · Ctrl+D ends input · Ctrl+C stops'
                      : programRunning
                      ? 'Program running: typed lines go to its input · Ctrl+C stops'
                      : 'python app.py · node --watch app.js · g++ main.cpp -o app && ./app · pip install requests · help'
                  }
                  className="flex-1 bg-transparent outline-none text-[#e5e5e5] placeholder:text-[#5a5a5a]"
                  aria-label="Terminal command"
                />
            </form>
          </section>
        </main>
      </div>

      {/* VS Code-style Status Bar */}
      <footer className="h-6 bg-[#007acc] text-white px-3 flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1 font-medium">
            <CheckCircle2 className="w-3 h-3" />
            {rootHandle ? 'Local PC Disk Connected' : 'Browser Sandbox Workspace'}
          </span>
          {chordHint ? (
            <span className="font-medium">{chordHint}</span>
          ) : (
            <span className="opacity-85 truncate max-w-xl">
              Loaded Runtimes: {loadedRuntimes.join(' • ')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {activeCapability && (
            <button
              onClick={() => setActivityTab('limitations')}
              className="hover:underline flex items-center gap-1"
              title="Click to inspect language & browser limitations"
            >
              <span>{activeCapability.name}:</span>
              <span className="font-semibold">{activeCapability.tierLabel}</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
