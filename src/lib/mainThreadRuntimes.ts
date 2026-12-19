// Runtimes that must live on the main thread (CheerpJ needs the DOM).
// Everything else runs in Web Workers under public/workers/.

export type OutputLevel = 'stdout' | 'stderr' | 'warn' | 'system';

export interface RuntimeResult {
  ok: boolean;
  exitCode?: number;
  runtimeLabel: string;
  durationMs: number;
}

export interface ProjectFile {
  path: string;
  content: string;
}

let cheerpjInitPromise: Promise<void> | null = null;
const compiledJavaOutDirs = new Map<string, string>();
const MAX_COMPILED_CACHE = 20;

/** Where the JVM's stdin/stdout/stderr go for the current run (set per run). */
interface JavaConsole {
  write: (level: OutputLevel, text: string) => void;
  /** Next chunk of standard input, or null at end of input. */
  read: () => Promise<string | null>;
}
const silentConsole: JavaConsole = { write: () => {}, read: async () => null };
let javaConsole: JavaConsole = silentConsole;

type CheerpConsoleCb = (param: unknown, fileOffset: number, buf: Uint8Array, off: number, len: number, cb: (n: number) => void) => void;
interface CheerpWindow {
  cheerpjInit: (opts?: Record<string, unknown>) => Promise<void>;
  cheerpOSInitFds?: (fds: unknown[]) => void;
  cheerpjCreateConsole?: (param: unknown, inCallback: CheerpConsoleCb | null, outCallback: CheerpConsoleCb) => { refCount: number };
}

/**
 * CheerpJ gives every JVM one console for fds 0-2: output goes to #console or console.log, and
 * reads never complete. Replace it with separate stdout/stderr devices streamed to the terminal
 * and a stdin device that waits (asynchronously) for lines typed by the user.
 */
function installJavaConsole(win: CheerpWindow): void {
  if (!win.cheerpOSInitFds || !win.cheerpjCreateConsole) return;
  const create = win.cheerpjCreateConsole;
  const decoders = { stdout: new TextDecoder(), stderr: new TextDecoder() };
  const writer = (level: 'stdout' | 'stderr'): CheerpConsoleCb => (_p, _o, buf, off, len, cb) => {
    const text = decoders[level].decode(buf.subarray(off, off + len), { stream: true });
    if (text) javaConsole.write(level, text);
    return cb(len);
  };
  let pending = new Uint8Array(0);
  const encoder = new TextEncoder();
  const reader: CheerpConsoleCb = (_p, _o, buf, off, len, cb) => {
    const deliver = () => {
      const n = Math.min(len, pending.length);
      buf.set(pending.subarray(0, n), off);
      pending = pending.subarray(n);
      cb(n);
    };
    if (pending.length) return deliver();
    javaConsole.read().then(
      (chunk) => {
        if (chunk === null) return cb(0); // EOF
        pending = encoder.encode(chunk);
        deliver();
      },
      () => cb(0)
    );
  };
  win.cheerpOSInitFds = (fds: unknown[]) => {
    const devices = [create(null, reader, writer('stdout')), create(null, null, writer('stdout')), create(null, null, writer('stderr'))];
    devices.forEach((fileData, fd) => {
      fds[fd] = { fileData, offset: 0, flags: 0 };
      fileData.refCount += 1;
    });
  };
  // Each run starts with an empty stdin buffer.
  resetJavaStdin = () => {
    pending = new Uint8Array(0);
  };
}
let resetJavaStdin = () => {};

function hashString(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function ensurePreconnect(origin: string): void {
  if (typeof document === 'undefined') return;
  if (document.querySelector(`link[rel="preconnect"][href="${origin}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'preconnect';
  link.href = origin;
  link.crossOrigin = 'anonymous';
  document.head.appendChild(link);
}

function loadExternalScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load runtime script: ${src}`));
    document.head.appendChild(script);
  });
}

export function preloadJavaRuntime(onStatus?: (msg: string) => void): Promise<void> {
  if (!cheerpjInitPromise) {
    onStatus?.('Initializing CheerpJ 5.0 OpenJDK 21 Wasm JVM...');
    ensurePreconnect('https://cjrtnc.leaningtech.com');
    cheerpjInitPromise = (async () => {
      await loadExternalScript('https://cjrtnc.leaningtech.com/5.0/loader.js');
      const win = window as unknown as CheerpWindow;
      await win.cheerpjInit({ version: 21, status: 'none' });
      installJavaConsole(win);
    })().catch((err) => {
      cheerpjInitPromise = null;
      throw err;
    });
  }
  return cheerpjInitPromise;
}

function dirOf(path: string): string {
  const i = path.lastIndexOf('/');
  return i < 0 ? '' : path.slice(0, i);
}

const stripJavaNoise = (src: string) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/"""[\s\S]*?"""/g, '""')
    .replace(/"(?:\\.|[^"\\\n])*"/g, '""')
    .replace(/'(?:\\.|[^'\\\n])*'/g, "''");

interface JavaUnit {
  file: ProjectFile;
  pkg: string;
  types: string[];
  body: string;
}

/**
 * The sources javac needs for `entry`: the entry file plus every workspace class it uses,
 * directly or transitively (same package, imports, or fully-qualified names). Unrelated files
 * in other folders/packages are left out, so they neither slow the build down nor break it.
 */
export function selectJavaSources(entry: ProjectFile, candidates: ProjectFile[]): ProjectFile[] {
  const parse = (file: ProjectFile): JavaUnit => {
    const body = stripJavaNoise(file.content);
    const pkg = body.match(/^\s*package\s+([\w.]+)\s*;/m)?.[1] ?? '';
    const types = [...body.matchAll(/\b(?:class|interface|enum|record)\s+([A-Za-z_$][\w$]*)/g)].map((m) => m[1]);
    return { file, pkg, types, body };
  };
  const units = candidates.filter((f) => f.path !== entry.path).map(parse);
  const root = parse(entry);
  const chosen = new Set<JavaUnit>([root]);
  const queue = [root];
  while (queue.length) {
    const u = queue.shift()!;
    const idents = new Set(u.body.match(/[A-Za-z_$][\w$]*/g) ?? []);
    const imports = [...u.body.matchAll(/^\s*import\s+(?:static\s+)?([\w.]+?)(\.\*)?\s*;/gm)].map((m) => ({ name: m[1], wildcard: !!m[2] }));
    for (const other of units) {
      if (chosen.has(other)) continue;
      const used = other.types.some((t) => {
        if (!idents.has(t)) return false;
        if (other.pkg === u.pkg) return true;
        const qualified = other.pkg ? `${other.pkg}.${t}` : t;
        return (
          u.body.includes(qualified) ||
          imports.some((i) => i.name === qualified || (i.wildcard && (i.name === other.pkg || i.name === qualified)) || i.name.startsWith(`${qualified}.`))
        );
      });
      if (used) {
        chosen.add(other);
        queue.push(other);
      }
    }
  }
  return [...chosen].map((u) => u.file);
}

/**
 * Compile and run Java with OpenJDK 21 (CheerpJ). The entry file and the workspace classes it
 * uses (any folder under its source root) are compiled together.
 */
export async function runJavaWithCheerpJ(
  code: string,
  entryPath: string,
  projectFiles: ProjectFile[],
  onStatus: (msg: string) => void,
  onOutput: (level: OutputLevel, text: string) => void,
  opts: {
    jars?: Array<{ path: string; bytes: Uint8Array }>;
    args?: string[];
    /** `javac`: compile (and cache) without running. */
    compileOnly?: boolean;
    /** Piped/redirected standard input, read before `readStdin`. */
    stdin?: string;
    /** Interactive input: resolves with the next line typed by the user, or null at EOF. */
    readStdin?: () => Promise<string | null>;
  } = {}
): Promise<RuntimeResult> {
  const { jars = [], args = [], compileOnly = false, stdin = '', readStdin } = opts;
  const start = performance.now();
  await preloadJavaRuntime(onStatus);

  const fileName = entryPath.split('/').pop() || 'Main.java';
  const pkgMatch = code.match(/^\s*package\s+([\w.]+)\s*;/m);
  const pkg = pkgMatch ? pkgMatch[1] : '';
  const classMatch =
    code.match(/public\s+(?:final\s+|abstract\s+)*class\s+([A-Za-z0-9_$]+)/) ||
    code.match(/class\s+([A-Za-z0-9_$]+)[^{]*\{[\s\S]*?static\s+void\s+main\s*\(/);
  const simpleName = classMatch ? classMatch[1] : fileName.replace(/\.java$/i, '') || 'Main';
  const mainClass = pkg ? `${pkg}.${simpleName}` : simpleName;

  // Source root = entry dir minus the package path (e.g. src/com/acme -> src).
  let sourceRoot = dirOf(entryPath);
  const pkgPath = pkg.replace(/\./g, '/');
  if (pkg && (sourceRoot === pkgPath || sourceRoot.endsWith(`/${pkgPath}`))) {
    sourceRoot = sourceRoot.slice(0, sourceRoot.length - pkgPath.length).replace(/\/$/, '');
  } else if (pkg) {
    sourceRoot = dirOf(entryPath);
  }
  const inRoot = (p: string) =>
    pkg ? sourceRoot === '' || p.startsWith(`${sourceRoot}/`) : dirOf(p) === dirOf(entryPath);
  const candidates = projectFiles.filter((f) => f.path.endsWith('.java') && f.path !== entryPath && inRoot(f.path));
  const sources = selectJavaSources({ path: entryPath, content: code }, candidates);

  const win = window as unknown as {
    cheerpOSAddStringFile: (path: string, content: string | Uint8Array) => void;
    cheerpjRunMain: (className: string, classPath: string, ...args: string[]) => Promise<number>;
  };

  // Route this run's console: output to the terminal, stdin from the pipe and then the user.
  let piped: string | null = stdin || null;
  resetJavaStdin();
  javaConsole = {
    write: onOutput,
    read: async () => {
      if (piped !== null) {
        const chunk = piped;
        piped = null;
        return chunk;
      }
      return readStdin ? readStdin() : null;
    },
  };

  // Workspace .jar files (e.g. lib/*.jar) form the classpath, like a Maven/Gradle dependency folder.
  const jarPaths: string[] = [];
  for (const jar of jars) {
    const p = `/str/cp_${hashString(jar.path)}_${jar.path.split('/').pop()}`;
    win.cheerpOSAddStringFile(p, jar.bytes);
    jarPaths.push(p);
  }
  if (jarPaths.length) onStatus(`Classpath: ${jars.map((j) => j.path).join(', ')}`);
  const classPathJars = jarPaths.join(':');

  let ok = true;
  let exitCode = 0;
  try {
    const cacheKey = `${mainClass}\0${classPathJars}\0${jars.map((j) => j.bytes.length).join(',')}\0${sources.map((s) => `${s.path}\0${s.content}`).join('\0')}`;
    let outDir = compiledJavaOutDirs.get(cacheKey);
    let compileExitCode = 0;

    if (outDir) {
      onStatus(`Source unchanged — reusing compiled bytecode for ${mainClass}.`);
    } else {
      const tag = hashString(cacheKey);
      outDir = `/files/out_${tag}`;
      onStatus(
        `Compiling ${sources.length} source file${sources.length > 1 ? 's' : ''} with javac (OpenJDK 21 Wasm)...`
      );
      // CheerpJ's /str/ filesystem is flat, and javac needs File.java to be named after its
      // public class, so sources keep their base name inside a per-build prefix-free namespace.
      const seen = new Set<string>();
      const srcPaths: string[] = [];
      for (const s of sources) {
        const base = s.path.split('/').pop() || 'Main.java';
        if (seen.has(base)) {
          onOutput('warn', `Skipping ${s.path}: another ${base} is already part of this build.\n`);
          continue;
        }
        seen.add(base);
        const p = `/str/${base}`;
        win.cheerpOSAddStringFile(p, s.content);
        srcPaths.push(p);
      }
      compileExitCode = await win.cheerpjRunMain(
        'com.sun.tools.javac.Main',
        '',
        '-proc:none',
        '-g:none',
        '-encoding',
        'UTF-8',
        ...(classPathJars ? ['-cp', classPathJars] : []),
        '-d',
        outDir,
        ...srcPaths
      );
      if (compileExitCode === 0) {
        if (compiledJavaOutDirs.size >= MAX_COMPILED_CACHE) {
          const oldestKey = compiledJavaOutDirs.keys().next().value;
          if (oldestKey !== undefined) compiledJavaOutDirs.delete(oldestKey);
        }
        compiledJavaOutDirs.set(cacheKey, outDir);
      }
    }

    if (compileExitCode !== 0) {
      ok = false;
      exitCode = compileExitCode;
      onOutput('stderr', `javac failed with exit status ${compileExitCode}\n`);
    } else if (compileOnly) {
      onStatus(`Compiled ${sources.length} file${sources.length > 1 ? 's' : ''} (main class ${mainClass}).`);
    } else {
      onStatus(`Running ${mainClass}.main()...`);
      exitCode = await win.cheerpjRunMain(mainClass, classPathJars ? `${outDir}:${classPathJars}` : outDir, ...args);
      if (exitCode !== 0) ok = false;
    }
  } finally {
    javaConsole = silentConsole;
  }

  return {
    ok,
    exitCode,
    runtimeLabel: 'CheerpJ 5.0 OpenJDK 21 Wasm',
    durationMs: Math.round(performance.now() - start),
  };
}
