// Universal sandbox worker: JS/TS, Lua, PHP, R, WAT, Clojure, Scheme, Prolog, Bash.
// Runtimes are lazy-loaded on first use and cached for the lifetime of the worker.
const cache = {};
importScripts('./stdin.js');

// Standard input of the current run: piped text, then (interactive runs) lines typed in the terminal.
let stdinReader = self.LocalCodeStdin.createReader();

const TS_URL = 'https://cdn.jsdelivr.net/npm/typescript@6.0.3/lib/typescript.js';
const WASMOON = 'https://cdn.jsdelivr.net/npm/wasmoon@1.16.0';
const ESM_CDN = 'https://esm.sh/';

// ---------- batched output streaming ----------
let stream = null;
function createStream(maxChars = 4000000) {
  let pending = [];
  let last = 0;
  let total = 0;
  let cut = false;
  let timer = 0;
  const flush = () => {
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
    if (pending.length) {
      self.postMessage({ type: 'stream', chunks: pending });
      pending = [];
    }
    last = performance.now();
  };
  const write = (level, text) => {
    if (cut || text === undefined || text === null) return;
    text = String(text);
    if (!text) return;
    if (total + text.length > maxChars) {
      text = `${text.slice(0, Math.max(0, maxChars - total))}\n[Output truncated after ${maxChars / 1e6}M characters]\n`;
      cut = true;
    }
    total += text.length;
    const tail = pending[pending.length - 1];
    if (tail && tail.level === level) tail.text += text;
    else pending.push({ level, text });
    // Flush on a time budget so synchronous, long-running code still streams.
    if (performance.now() - last > 50) flush();
    else if (!timer) timer = setTimeout(flush, 50);
  };
  return { write, flush };
}
const raw = (text) => stream.write('stdout', text);
const out = (text) => stream.write('stdout', `${text}\n`);
const errOut = (text) => stream.write('stderr', `${text}\n`);
const warnOut = (text) => stream.write('warn', `${text}\n`);
const status = (message) => self.postMessage({ type: 'status', message });

function formatValue(val, depth = 0, seen = new WeakSet()) {
  if (typeof val === 'string') return depth === 0 ? val : JSON.stringify(val);
  if (val === undefined) return 'undefined';
  if (val === null || typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (typeof val === 'bigint') return `${val}n`;
  if (typeof val === 'symbol') return val.toString();
  if (typeof val === 'function') return `[Function: ${val.name || 'anonymous'}]`;
  if (val instanceof Error) return val.stack || `${val.name}: ${val.message}`;
  if (seen.has(val)) return '[Circular]';
  if (depth > 4) return Array.isArray(val) ? '[Array]' : '[Object]';
  seen.add(val);
  try {
    if (Array.isArray(val)) {
      const items = val.slice(0, 100).map((v) => formatValue(v, depth + 1, seen));
      if (val.length > 100) items.push(`... ${val.length - 100} more items`);
      return `[ ${items.join(', ')} ]`;
    }
    if (val instanceof Map) {
      return `Map(${val.size}) { ${[...val].slice(0, 100).map(([k, v]) => `${formatValue(k, depth + 1, seen)} => ${formatValue(v, depth + 1, seen)}`).join(', ')} }`;
    }
    if (val instanceof Set) {
      return `Set(${val.size}) { ${[...val].slice(0, 100).map((v) => formatValue(v, depth + 1, seen)).join(', ')} }`;
    }
    if (ArrayBuffer.isView(val)) return `${val.constructor.name}(${val.length}) [ ${Array.from(val.slice(0, 100)).join(', ')} ]`;
    if (val instanceof Date) return val.toISOString();
    if (val instanceof RegExp) return String(val);
    const keys = Object.keys(val);
    const body = keys
      .slice(0, 100)
      .map((k) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${formatValue(val[k], depth + 1, seen)}`);
    const name = val.constructor && val.constructor !== Object ? `${val.constructor.name} ` : '';
    return body.length ? `${name}{ ${body.join(', ')} }` : `${name}{}`;
  } finally {
    seen.delete(val);
  }
}
const fmtArgs = (args) => args.map((a) => formatValue(a)).join(' ');

// ---------- JavaScript / TypeScript ----------
const HAS_MODULE_SYNTAX = /^\s*(import\s*[\w{*'"]|export\s)/m;

const NODE_BUILTINS = /^(node:)?(fs|path|os|crypto|util|events|stream|buffer|url|querystring|assert|zlib|http|https|child_process|net|tty|readline)(\/.*)?$/;

function rewriteBareImports(code, versions = {}) {
  // `import x from 'lodash'` -> esm.sh CDN so npm packages work without a bundler.
  // Versions come from package.json / `npm install` so imports are pinned like a lockfile.
  const fix = (spec) => {
    if (/^(https?:|data:|blob:|\.{0,2}\/)/.test(spec)) return spec;
    const shim = shimUrl(spec);
    if (shim) return shim;
    if (NODE_BUILTINS.test(spec)) return `${ESM_CDN}node/${spec.replace(/^node:/, '')}.mjs`;
    const m = spec.match(/^(@[^/]+\/[^/@]+|[^/@]+)(@[^/]+)?(\/.*)?$/);
    if (!m) return `${ESM_CDN}${spec}`;
    const [, name, ver, sub = ''] = m;
    const pinned = ver || (versions[name] ? `@${versions[name]}` : '');
    return `${ESM_CDN}${name}${pinned}${sub}`;
  };
  return code
    .replace(/(\bfrom\s*)(['"])([^'"]+)\2/g, (_m, a, q, s) => `${a}${q}${fix(s)}${q}`)
    .replace(/(\bimport\s*)(['"])([^'"]+)\2/g, (_m, a, q, s) => `${a}${q}${fix(s)}${q}`)
    .replace(/(\bimport\s*\(\s*)(['"])([^'"]+)\2/g, (_m, a, q, s) => `${a}${q}${fix(s)}${q}`);
}

function loadTypeScript() {
  if (!cache.ts) {
    status('Loading TypeScript 6 compiler (~3 MB, cached after first use)...');
    importScripts(TS_URL);
    cache.ts = self.ts;
  }
  return cache.ts;
}

function transpileTs(source, fileName) {
  const ts = loadTypeScript();
  return ts.transpileModule(source, {
    fileName,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
}

const posixDir = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
function joinPath(base, rel) {
  const parts = (base ? base.split('/') : []).concat(rel.split('/'));
  const out = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

const IMPORT_SPEC_RE = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)(['"])([^'"]+)\2/g;

/**
 * Rewrites a module's imports: relative ones -> blob: URLs of workspace modules (recursively),
 * bare ones -> esm.sh. This is a tiny in-browser bundler for multi-file JS/TS projects.
 */
async function linkModule(source, fromPath, ctx) {
  const specs = new Set();
  for (const m of source.matchAll(IMPORT_SPEC_RE)) specs.add(m[3]);
  const urls = new Map();
  for (const spec of specs) {
    if (!/^\.{1,2}\//.test(spec)) continue;
    const base = joinPath(posixDir(fromPath), spec);
    const candidates = [base, ...['.ts', '.tsx', '.js', '.jsx', '.mjs', '.json'].map((e) => base + e),
      ...['/index.ts', '/index.tsx', '/index.js', '/index.mjs'].map((e) => base + e)];
    const resolved = candidates.find((c) => ctx.files.has(c));
    if (!resolved) throw new Error(`Cannot find module '${spec}' imported from ${fromPath}`);
    urls.set(spec, await moduleUrl(resolved, ctx));
  }
  const withLocal = source.replace(IMPORT_SPEC_RE, (m, a, q, spec) => (urls.has(spec) ? `${a}${q}${urls.get(spec)}${q}` : m));
  return rewriteBareImports(withLocal, ctx.versions);
}

async function moduleUrl(path, ctx) {
  if (ctx.urls.has(path)) return ctx.urls.get(path);
  if (ctx.stack.includes(path)) throw new Error(`Circular import is not supported: ${[...ctx.stack, path].join(' -> ')}`);
  ctx.stack.push(path);
  let src = ctx.files.get(path);
  if (/\.json$/i.test(path)) src = `export default ${src};`;
  else if (/\.(tsx?|jsx)$/i.test(path)) src = transpileTs(src, path);
  const linked = await linkModule(src, path, ctx);
  ctx.stack.pop();
  const url = URL.createObjectURL(new Blob([linked], { type: 'text/javascript' }));
  ctx.urls.set(path, url);
  return url;
}

class ProcessExit extends Error {
  constructor(code) {
    super(`process.exit(${code})`);
    this.exitCode = code;
  }
}
let jsExitCode = 0;

// ---------- Node-style standard input (process.stdin, readline, fs.readFileSync(0)) ----------
// Reads block the worker until the user types a line, so handlers run in order like in Node.
// Read loops start from the sandboxed setTimeout, which keeps the run alive until input ends.
function makeEmitter(target, onListen) {
  const listeners = {};
  target.on = (ev, fn) => {
    (listeners[ev] = listeners[ev] || []).push(fn);
    if (onListen) onListen(ev);
    return target;
  };
  target.addListener = target.on;
  target.once = (ev, fn) => {
    const w = (...a) => {
      target.off(ev, w);
      fn(...a);
    };
    return target.on(ev, w);
  };
  target.off = (ev, fn) => {
    listeners[ev] = (listeners[ev] || []).filter((f) => f !== fn);
    return target;
  };
  target.removeListener = target.off;
  target.removeAllListeners = (ev) => {
    if (ev) delete listeners[ev];
    else for (const k of Object.keys(listeners)) delete listeners[k];
    return target;
  };
  target.listenerCount = (ev) => (listeners[ev] || []).length;
  target.emit = (ev, ...a) => {
    const fns = (listeners[ev] || []).slice();
    fns.forEach((f) => f(...a));
    return fns.length > 0;
  };
  return target;
}

function makeStdinStream() {
  let started = false;
  let ended = false;
  let readableChunk = null;
  const s = {
    fd: 0,
    get isTTY() {
      return stdinReader.interactive;
    },
    setEncoding: () => s,
    setRawMode: () => s,
    resume: () => (start(), s),
    pause: () => s,
    unref: () => s,
    ref: () => s,
    /** 'readable' pattern: the whole input as one chunk, then null. */
    read: () => {
      const c = readableChunk;
      readableChunk = null;
      return c;
    },
    [Symbol.asyncIterator]() {
      return {
        next: async () => {
          const line = ended ? null : stdinReader.readLine();
          if (line === null) {
            ended = true;
            return { done: true, value: undefined };
          }
          return { done: false, value: `${line}\n` };
        },
        return: async () => ({ done: true, value: undefined }),
      };
    },
  };
  const start = () => {
    if (started) return;
    started = true;
    self.setTimeout(() => {
      if (s.listenerCount('readable')) {
        readableChunk = stdinReader.readAll() || null;
        s.emit('readable');
        readableChunk = null;
      } else {
        let line;
        while (!ended && (line = stdinReader.readLine()) !== null) s.emit('data', `${line}\n`);
      }
      ended = true;
      s.emit('end');
      s.emit('close');
    }, 0);
  };
  return makeEmitter(s, (ev) => {
    if (ev === 'data' || ev === 'end' || ev === 'readable') start();
  });
}

function makeReadlineModule() {
  const createInterface = (opts = {}) => {
    const output = (text) => raw(String(text));
    let closed = false;
    let started = false;
    let promptText = opts && typeof opts.prompt === 'string' ? opts.prompt : '> ';
    const rl = makeEmitter({ terminal: false, line: '' }, (ev) => {
      if (ev === 'line') start();
    });
    const close = () => {
      if (closed) return;
      closed = true;
      rl.emit('close');
    };
    const start = () => {
      if (started) return;
      started = true;
      self.setTimeout(() => {
        let line;
        while (!closed && (line = stdinReader.readLine()) !== null) rl.emit('line', line);
        close();
      }, 0);
    };
    return Object.assign(rl, {
      question(query, optsOrCb, cb) {
        const done = typeof optsOrCb === 'function' ? optsOrCb : cb;
        output(query);
        self.setTimeout(() => {
          const line = closed ? null : stdinReader.readLine();
          if (line === null) close();
          else if (done) done(line);
        }, 0);
      },
      setPrompt: (p) => {
        promptText = String(p);
      },
      getPrompt: () => promptText,
      prompt: () => {
        output(promptText);
        start();
      },
      write: (d) => {
        if (d !== undefined && d !== null) output(d);
      },
      close,
      pause: () => rl,
      resume: () => rl,
      getCursorPos: () => ({ rows: 0, cols: 0 }),
      [Symbol.asyncIterator]() {
        started = true;
        return {
          next: async () => {
            const line = closed ? null : stdinReader.readLine();
            if (line === null) {
              close();
              return { done: true, value: undefined };
            }
            return { done: false, value: line };
          },
          return: async () => {
            close();
            return { done: true, value: undefined };
          },
          [Symbol.asyncIterator]() {
            return this;
          },
        };
      },
    });
  };
  const noop = () => true;
  const promises = {
    createInterface(opts) {
      const rl = createInterface(opts);
      const ask = rl.question;
      rl.question = (query) => new Promise((resolve) => ask(query, resolve));
      return rl;
    },
  };
  const mod = { createInterface, promises, emitKeypressEvents: noop, clearLine: noop, clearScreenDown: noop, cursorTo: noop, moveCursor: noop };
  mod.default = mod;
  promises.default = promises;
  return mod;
}

const isStdinPath = (p) => p === 0 || p === '/dev/stdin';
/** fs.readFileSync(0) / ('/dev/stdin'): the whole input (interactive: until Ctrl+D). */
self.__lcFsRead = (p, o, real) => (isStdinPath(p) ? stdinReader.readAll() : real(p, o));
self.__lcReadline = makeReadlineModule();

// Built-in modules provided by the sandbox itself (blob: URLs for ES module imports).
const SHIM_SOURCES = {
  readline:
    'const m = self.__lcReadline; export const { createInterface, promises, emitKeypressEvents, clearLine, clearScreenDown, cursorTo, moveCursor } = m; export default m;',
  'readline/promises': 'const m = self.__lcReadline.promises; export const { createInterface } = m; export default m;',
  fs: `import * as real from '${ESM_CDN}node/fs.mjs'; export * from '${ESM_CDN}node/fs.mjs'; const base = real.default || real; export const readFileSync = (p, o) => self.__lcFsRead(p, o, base.readFileSync); export default { ...base, readFileSync };`,
};
const shimUrls = {};
function shimUrl(spec) {
  const name = spec.replace(/^node:/, '');
  if (!SHIM_SOURCES[name]) return null;
  if (!shimUrls[name]) shimUrls[name] = URL.createObjectURL(new Blob([SHIM_SOURCES[name]], { type: 'text/javascript' }));
  return shimUrls[name];
}

function makeProcess(entryPath, args) {
  const listeners = {};
  return {
    argv: ['node', `/${entryPath}`, ...args],
    argv0: 'node',
    env: { NODE_ENV: 'development', HOME: '/', PWD: '/' },
    platform: 'browser',
    version: 'v22.0.0-browser',
    versions: { node: '22.0.0-browser' },
    pid: 1,
    exitCode: undefined,
    cwd: () => '/',
    exit(code = 0) {
      throw new ProcessExit(Number(code) || 0);
    },
    stdin: makeStdinStream(),
    stdout: { write: (s) => (raw(String(s)), true), isTTY: false, columns: 120 },
    stderr: { write: (s) => (stream.write('stderr', String(s)), true), isTTY: false },
    nextTick: (fn, ...a) => queueMicrotask(() => fn(...a)),
    hrtime: Object.assign(
      (prev) => {
        const ns = BigInt(Math.round(performance.now() * 1e6));
        const t = [Number(ns / 1000000000n), Number(ns % 1000000000n)];
        return prev ? [t[0] - prev[0], t[1] - prev[1]] : t;
      },
      { bigint: () => BigInt(Math.round(performance.now() * 1e6)) }
    ),
    memoryUsage: () => ({ heapUsed: 0, heapTotal: 0, rss: 0 }),
    uptime: () => performance.now() / 1000,
    on: (ev, fn) => ((listeners[ev] = listeners[ev] || []).push(fn), undefined),
    once: (ev, fn) => ((listeners[ev] = listeners[ev] || []).push(fn), undefined),
    off: () => {},
    emit: (ev, ...a) => (listeners[ev] || []).forEach((f) => f(...a)),
  };
}

async function runJavaScript(code, langId, fileName, stdin, npmVersions, files = [], entryPath = fileName, args = []) {
  jsExitCode = 0;
  let runnable = code;
  if (langId === 'typescript') {
    const ts = loadTypeScript();
    const res = ts.transpileModule(code, {
      fileName: fileName || 'main.ts',
      reportDiagnostics: true,
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    });
    for (const d of res.diagnostics || []) {
      warnOut(`TS${d.code}: ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`);
    }
    runnable = res.outputText;
  }

  // Track timers so async programs (setTimeout/setInterval/promises) finish before we report.
  const timers = new Set();
  const realSetTimeout = self.setTimeout.bind(self);
  const realClearTimeout = self.clearTimeout.bind(self);
  const realSetInterval = self.setInterval.bind(self);
  const realClearInterval = self.clearInterval.bind(self);
  let wake = null;
  const settle = () => {
    if (timers.size === 0 && wake) wake();
  };
  const sandboxTimers = {
    setTimeout(fn, ms, ...a) {
      const id = realSetTimeout(() => {
        timers.delete(id);
        try {
          if (typeof fn === 'function') fn(...a);
        } catch (err) {
          if (err instanceof ProcessExit) {
            jsExitCode = err.exitCode;
            for (const t of timers) {
              realClearTimeout(t);
              realClearInterval(t);
            }
            timers.clear();
          } else {
            errOut(`Uncaught ${formatValue(err)}`);
          }
        } finally {
          settle();
        }
      }, ms);
      timers.add(id);
      return id;
    },
    clearTimeout(id) {
      realClearTimeout(id);
      timers.delete(id);
      settle();
    },
    setInterval(fn, ms, ...a) {
      const id = realSetInterval(fn, ms, ...a);
      timers.add(id);
      return id;
    },
    clearInterval(id) {
      realClearInterval(id);
      timers.delete(id);
      settle();
    },
  };

  const sandboxConsole = {
    log: (...a) => out(fmtArgs(a)),
    info: (...a) => out(fmtArgs(a)),
    debug: (...a) => out(fmtArgs(a)),
    table: (data) => out(formatValue(data)),
    dir: (v) => out(formatValue(v)),
    warn: (...a) => warnOut(fmtArgs(a)),
    error: (...a) => errOut(fmtArgs(a)),
    trace: (...a) => errOut(`Trace: ${fmtArgs(a)}\n${new Error().stack.split('\n').slice(2).join('\n')}`),
    assert: (cond, ...a) => {
      if (!cond) errOut(`Assertion failed${a.length ? `: ${fmtArgs(a)}` : ''}`);
    },
    time: () => {},
    timeEnd: () => {},
    clear: () => {},
  };
  // Like Deno's prompt(): print the message, then wait for a line typed in the terminal.
  const prompt = (message = '', defaultValue = null) => {
    if (message !== '') raw(`${message} `);
    const line = stdinReader.readLine();
    return line === null || (line === '' && defaultValue !== null) ? defaultValue : line;
  };

  const saved = {};
  const globalsToPatch = { console: sandboxConsole, prompt, process: makeProcess(entryPath || 'main.js', args), ...sandboxTimers };
  for (const k of Object.keys(globalsToPatch)) {
    saved[k] = self[k];
    self[k] = globalsToPatch[k];
  }
  const onUnhandled = (e) => {
    e.preventDefault();
    errOut(`Uncaught (in promise) ${formatValue(e.reason)}`);
  };
  self.addEventListener('unhandledrejection', onUnhandled);

  try {
    if (!HAS_MODULE_SYNTAX.test(runnable) && /\brequire\s*\(\s*['"]/.test(runnable)) {
      // CommonJS: turn `require('pkg')` into awaited esm.sh imports so npm packages work too.
      const specs = [...new Set([...runnable.matchAll(/\brequire\s*\(\s*(['"])([^'"]+)\1\s*\)/g)].map((m) => m[2]))];
      const mods = {};
      for (const spec of specs) {
        const name = spec.replace(/^node:/, '');
        if (name === 'readline') mods[spec] = self.__lcReadline;
        else if (name === 'readline/promises') mods[spec] = self.__lcReadline.promises;
        else {
          const mod = await import(rewriteBareImports(`import '${spec}'`, npmVersions).match(/'([^']+)'/)[1]);
          const value = 'default' in mod ? mod.default : mod;
          // fs.readFileSync(0) / ('/dev/stdin') reads standard input, as in Node.
          mods[spec] = name === 'fs' && value && value.readFileSync
            ? { ...value, readFileSync: (p, o) => self.__lcFsRead(p, o, value.readFileSync) }
            : value;
        }
      }
      self.require = (spec) => {
        if (spec in mods) return mods[spec];
        throw new Error(`Cannot find module '${spec}'`);
      };
    }
    if (HAS_MODULE_SYNTAX.test(runnable)) {
      const ctx = {
        files: new Map(files.map((f) => [f.path, f.content])),
        urls: new Map(),
        stack: [entryPath],
        versions: npmVersions || {},
      };
      const url = URL.createObjectURL(new Blob([await linkModule(runnable, entryPath, ctx)], { type: 'text/javascript' }));
      ctx.urls.set('\0entry', url);
      try {
        await import(url);
      } catch (err) {
        if (/Failed to fetch dynamically imported module|error loading dynamically imported module/i.test(String(err && err.message))) {
          const specs = [...runnable.matchAll(/\bfrom\s*['"]([^'"]+)['"]|\bimport\s*['"]([^'"]+)['"]/g)].map((m) => m[1] || m[2]);
          throw new Error(`Could not load one of the imported modules: ${specs.join(', ')}.\n` +
            'npm packages load from esm.sh (check the name/version); Node built-ins (fs, net, child_process) only work as limited browser polyfills.');
        }
        throw err;
      } finally {
        for (const u of ctx.urls.values()) URL.revokeObjectURL(u);
      }
    } else {
      const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
      const fn = new AsyncFunction(runnable);
      const res = await fn();
      if (res !== undefined) out(`→ ${formatValue(res)}`);
    }
    if (timers.size > 0) {
      await new Promise((resolve) => {
        wake = resolve;
        settle();
      });
    }
  } catch (err) {
    if (err instanceof ProcessExit) {
      jsExitCode = err.exitCode;
      for (const id of timers) {
        realClearTimeout(id);
        realClearInterval(id);
      }
    } else {
      throw err;
    }
  } finally {
    self.removeEventListener('unhandledrejection', onUnhandled);
    for (const k of Object.keys(saved)) self[k] = saved[k];
    delete self.require;
  }
}

// PHP/Clojure need fake `window`/`document` globals, but Emscripten runtimes (Lua) misdetect a
// browser page when they exist and fail with "Invalid URL". Hide the shims while loading those.
async function withoutDomShims(fn) {
  const saved = {};
  for (const k of ['window', 'document']) {
    if (Object.prototype.hasOwnProperty.call(self, k)) {
      saved[k] = self[k];
      delete self[k];
    }
  }
  try {
    return await fn();
  } finally {
    Object.assign(self, saved);
  }
}

// ---------- Lua ----------
async function runLua(code, stdin, files = [], entryPath = 'main.lua', args = []) {
  if (!cache.luaFactory) {
    status('Loading Lua 5.4 WebAssembly VM (Wasmoon)...');
    const { LuaFactory } = await withoutDomShims(() => import(`${WASMOON}/+esm`));
    cache.luaFactory = new LuaFactory(`${WASMOON}/dist/glue.wasm`);
  }
  const lua = await withoutDomShims(() =>
    cache.luaFactory.createEngine({ injectObjects: false, enableProxy: false })
  );
  try {
    lua.global.set('__lc_write', (s) => raw(s));
    lua.global.set('__lc_args', [entryPath, ...args.map(String)]);
    lua.global.set('__lc_readline', () => stdinReader.readLine() ?? undefined);
    await lua.doString(`
      local __w, __rl = __lc_write, __lc_readline
      __lc_write, __lc_readline = nil, nil
      arg = {}
      for i, v in ipairs(__lc_args) do arg[i - 1] = v end
      __lc_args = nil
      os.exit = function(code)
        local c = (code == true or code == nil) and 0 or (code == false and 1 or tonumber(code) or 1)
        error("__lc_exit:" .. c, 0)
      end
      local function tostr_all(...)
        local n = select('#', ...)
        local t = {}
        for i = 1, n do t[i] = tostring((select(i, ...))) end
        return t, n
      end
      print = function(...) local t = tostr_all(...) __w(table.concat(t, '\\t') .. '\\n') end
      io.write = function(...) local t = tostr_all(...) __w(table.concat(t)) return io end
      -- Standard input, one buffered line at a time (typed in the terminal or piped).
      local buf, eof = '', false
      local function fill()
        if buf ~= '' then return true end
        if eof then return false end
        local l = __rl()
        if l == nil then eof = true return false end
        buf = l .. '\\n'
        return true
      end
      local function read1(fmt)
        if type(fmt) == 'number' then
          if fmt == 0 then return fill() and '' or nil end
          local parts, need = {}, fmt
          while need > 0 and fill() do
            local take = buf:sub(1, need)
            buf = buf:sub(#take + 1)
            parts[#parts + 1] = take
            need = need - #take
          end
          local s = table.concat(parts)
          return #s > 0 and s or nil
        end
        local c = (tostring(fmt):gsub('^%*', '')):sub(1, 1)
        if c == 'a' then
          local parts = {}
          while fill() do parts[#parts + 1] = buf buf = '' end
          return table.concat(parts)
        end
        if c == 'n' then
          while true do
            if not fill() then return nil end
            buf = buf:gsub('^%s+', '')
            if buf ~= '' then break end
          end
          local num = buf:match('^[+-]?0[xX]%x+') or buf:match('^[+-]?%d*%.?%d+[eE][+-]?%d+')
            or buf:match('^[+-]?%d+%.?%d*') or buf:match('^[+-]?%.%d+')
          if not num then return nil end
          buf = buf:sub(#num + 1)
          return tonumber(num)
        end
        if not fill() then return nil end
        local nl = buf:find('\\n', 1, true)
        local line = buf:sub(1, nl)
        buf = buf:sub(nl + 1)
        if c == 'L' then return line end
        return (line:gsub('\\n$', ''))
      end
      io.read = function(...)
        local n = select('#', ...)
        if n == 0 then return read1('l') end
        local res = {}
        for i = 1, n do
          local v = read1((select(i, ...)))
          res[i] = v
          if v == nil then return table.unpack(res, 1, i) end
        end
        return table.unpack(res, 1, n)
      end
      local file_lines = io.lines
      io.lines = function(name, ...)
        if name then return file_lines(name, ...) end
        return function() return read1('l') end
      end
      io.stdin = setmetatable({
        read = function(_, ...) return io.read(...) end,
        lines = function() return io.lines() end,
        close = function() return true end,
        setvbuf = function() return true end,
      }, { __tostring = function() return 'file (stdin)' end })
      if io.stdout then
        local mt = getmetatable(io.stdout)
        if mt and mt.__index then mt.__index.write = function(self, ...) local t = tostr_all(...) __w(table.concat(t)) return self end end
      end
    `);
    // `require("foo.bar")` resolves workspace files foo/bar.lua or foo/bar/init.lua,
    // relative to the entry file's folder and the workspace root.
    const entryDir = entryPath.includes('/') ? entryPath.slice(0, entryPath.lastIndexOf('/')) : '';
    const luaFiles = new Map(files.filter((f) => f.path.endsWith('.lua')).map((f) => [f.path, f.content]));
    lua.global.set('__lc_find', (name) => {
      const rel = String(name).replace(/\./g, '/');
      for (const base of [entryDir, '', 'lib', 'src']) {
        for (const cand of [`${rel}.lua`, `${rel}/init.lua`]) {
          const p = base ? `${base}/${cand}` : cand;
          if (luaFiles.has(p)) return [p, luaFiles.get(p)];
        }
      }
      return undefined;
    });
    await lua.doString(`
      local __find = __lc_find
      __lc_find = nil
      table.insert(package.searchers or package.loaders, 2, function(name)
        local hit = __find(name)
        if not hit then return "\\n\\tno workspace file for '" .. name .. "'" end
        local path, src = hit[1], hit[2]
        local chunk, err = load(src, "@" .. path)
        if not chunk then error(err, 0) end
        return chunk, path
      end)
    `);
    let res;
    try {
      res = await lua.doString(code);
    } catch (err) {
      const m = String(err && err.message).match(/__lc_exit:(-?\d+)/);
      if (m) {
        jsExitCode = Number(m[1]);
        return;
      }
      throw err;
    }
    if (res !== undefined && res !== null) out(`→ ${formatValue(res)}`);
  } finally {
    lua.global.close();
  }
}

// ---------- PHP ----------
async function runPhp(code, args = [], fileName = 'main.php') {
  if (args.length || fileName) {
    const argv = [fileName, ...args.map(String)];
    code = `<?php $argv = ${JSON.stringify(argv)}; $argc = ${argv.length}; $_SERVER['argv'] = $argv; $_SERVER['argc'] = $argc;` +
      // php-wasm's embed SAPI may not define STDIN.
      ` if (!defined('STDIN')) define('STDIN', fopen('php://stdin', 'r'));` +
      // php-wasm's built-in readline() blocks forever; calls are routed to a STDIN-based version.
      ` function __lc_readline($prompt = null) { if ($prompt !== null && $prompt !== '') echo $prompt; $l = fgets(STDIN); return $l === false ? false : rtrim($l, "\r\n"); } ?>` +
      code.replace(/(^|[^\w$>:])readline\s*\(/g, '$1__lc_readline(');
  }
  if (!('window' in self)) self.window = self;
  if (!('document' in self)) {
    self.document = {
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
      removeEventListener: () => {},
      body: { style: {} },
      documentElement: { style: {} },
    };
  }
  if (!cache.PhpWeb) {
    status('Loading PHP 8.4 WebAssembly runtime (~6 MB, cached after first use)...');
    const { PhpWeb } = await import('https://cdn.jsdelivr.net/npm/php-wasm@0.2.0/PhpWeb.mjs');
    cache.PhpWeb = PhpWeb;
  }
  const php = new cache.PhpWeb();
  const pick = (e) => (Array.isArray(e.detail) ? e.detail.join('') : e.detail);
  php.addEventListener('output', (e) => raw(pick(e)));
  php.addEventListener('error', (e) => stream.write('stderr', pick(e)));
  // php-wasm pulls STDIN one byte at a time; serve it from the terminal (fgets(STDIN), fscanf...).
  // Pending output (an `echo "Name: "` without newline) is flushed before waiting for the user.
  // Emscripten's TTY keeps pulling bytes until it gets null, so a null after each newline ends
  // the read at the line (instead of waiting for the next one).
  let lineEnd = false;
  php.buffers.stdin.shift = () => {
    if (lineEnd) {
      lineEnd = false;
      return null;
    }
    php.buffers.stdout.flush();
    const byte = stdinReader.readByte();
    if (byte === 10) lineEnd = true;
    return byte;
  };
  await php.run(code);
}

// ---------- R ----------
const R_BASE = new Set(['base', 'stats', 'utils', 'methods', 'graphics', 'grDevices', 'datasets', 'tools', 'parallel', 'grid', 'splines', 'stats4', 'tcltk', 'compiler', 'webr']);

async function getWebR() {
  if (!cache.webR) {
    status('Downloading R WebAssembly runtime (WebR, cached after first use)...');
    const { WebR } = await import('https://webr.r-wasm.org/latest/webr.mjs');
    const webR = new WebR();
    await webR.init();
    cache.webR = webR;
  }
  return cache.webR;
}

/** install.packages() equivalent: binary Wasm packages from repo.r-wasm.org (with dependencies). */
async function installRPackages(pkgs, onlyMissing) {
  const webR = await getWebR();
  let ok = true;
  for (const pkg of pkgs) {
    if (!/^[A-Za-z][A-Za-z0-9.]*$/.test(pkg)) {
      errOut(`Invalid R package name: ${pkg}`);
      ok = false;
      continue;
    }
    if (onlyMissing && (R_BASE.has(pkg) || (await webR.evalRBoolean(`requireNamespace("${pkg}", quietly = TRUE)`)))) continue;
    status(`Installing R package '${pkg}' (WebAssembly build) and its dependencies...`);
    try {
      await webR.installPackages([pkg], { quiet: true });
      if (await webR.evalRBoolean(`requireNamespace("${pkg}", quietly = TRUE)`)) out(`* installed '${pkg}'`);
      else {
        ok = false;
        errOut(`package '${pkg}' is not available as a WebAssembly build (repo.r-wasm.org)`);
      }
    } catch (err) {
      ok = false;
      errOut(`Failed to install '${pkg}': ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return ok;
}

function detectRPackages(code) {
  const found = new Set();
  const re = /\b(?:library|require|requireNamespace)\s*\(\s*["']?([A-Za-z][A-Za-z0-9.]*)["']?/g;
  for (const m of code.matchAll(re)) found.add(m[1]);
  for (const m of code.matchAll(/\b([A-Za-z][A-Za-z0-9.]*):::?[A-Za-z.]/g)) found.add(m[1]);
  return [...found].filter((p) => !R_BASE.has(p));
}

const R_READS_INPUT = /\breadline\s*\(|\breadLines\s*\(\s*(con\s*=\s*)?(["']stdin["']|stdin\s*\(|file\s*\(\s*["']stdin)|\bscan\s*\(|\bfile\s*\(\s*["']stdin["']/;
const R_DONE = '__LC_R_DONE__';
// Runs /tmp/__lc_main.R in its own environment with stdin-aware readline/readLines/scan.
// readline() first prints "\x02\n": it pushes out a pending partial line (cat("Name: ")), which
// webR only delivers per line, and marks it as having no real newline.
const R_CONSOLE_RUNNER = String.raw`local({
  .lc <- new.env(parent = globalenv())
  is_stdin <- function(con) {
    if (is.character(con)) return(identical(con, "stdin"))
    if (inherits(con, "connection")) return(identical(summary(con)$description, "stdin"))
    FALSE
  }
  .lc$readline <- function(prompt = "") {
    cat("\x02\n")
    l <- base::readline(prompt)
    if (identical(l, "\x04")) "" else l
  }
  .lc$readLines <- function(con = stdin(), n = -1L, ...) {
    if (!is_stdin(con)) return(base::readLines(con, n, ...))
    cat("\x02\n")
    out <- character()
    while (n < 0L || length(out) < n) {
      l <- base::readline("")
      if (identical(l, "\x04")) break
      out <- c(out, l)
    }
    out
  }
  .lc$scan <- function(file = "", ...) {
    if (is_stdin(file)) return(base::scan(text = .lc$readLines("stdin"), ...))
    if (!identical(file, "")) return(base::scan(file, ...))
    # Console scan(): lines until an empty line (or Ctrl+D), like interactive R.
    cat("\x02\n")
    lines <- character()
    repeat {
      l <- base::readline("")
      if (identical(l, "\x04") || identical(l, "")) break
      lines <- c(lines, l)
    }
    base::scan(text = lines, ...)
  }
  failed <- FALSE
  withCallingHandlers(
    tryCatch(
      source("/tmp/__lc_main.R", local = .lc, echo = FALSE, print.eval = TRUE),
      error = function(e) {
        cl <- conditionCall(e)
        cat(if (is.null(cl)) "Error: " else paste0("Error in ", deparse(cl)[1], " : "), conditionMessage(e), "\n", sep = "", file = stderr())
        failed <<- TRUE
      }
    ),
    warning = function(w) {
      cat("Warning message:\n", conditionMessage(w), "\n", sep = "", file = stderr())
      invokeRestart("muffleWarning")
    }
  )
  cat("__LC_R_DONE__", if (failed) 1L else 0L, "\n")
})
`;

async function runRConsole(webR, code) {
  await webR.flush(); // drop the console's startup banner / previous prompt
  await webR.FS.writeFile('/tmp/__lc_main.R', new TextEncoder().encode(code));
  await webR.FS.writeFile('/tmp/__lc_run.R', new TextEncoder().encode(R_CONSOLE_RUNNER));
  webR.writeConsole('source("/tmp/__lc_run.R")');
  for (;;) {
    const m = await webR.read();
    if (m.type === 'stdout') {
      const d = String(m.data);
      const k = d.indexOf(R_DONE);
      if (k >= 0) {
        if (k > 0) raw(d.slice(0, k));
        if (/__LC_R_DONE__ 1/.test(d)) jsExitCode = 1;
        break;
      }
      if (d.endsWith('\x02')) raw(d.slice(0, -1));
      else raw(`${d}\n`);
    } else if (m.type === 'stderr') {
      stream.write('stderr', `${m.data}\n`);
    } else if (m.type === 'prompt') {
      if (m.data) raw(m.data);
      const line = stdinReader.readLine();
      webR.writeConsole(line === null ? '\x04' : line);
    } else if (m.type === 'closed') {
      cache.webR = null;
      throw new Error('The R session closed.');
    }
  }
  // Consume the top-level "> " prompt so the next run starts clean.
  for (;;) {
    const m = await webR.read();
    if (m.type === 'prompt' || m.type === 'closed') break;
  }
}

async function runR(code, packages = [], args = []) {
  if (args.length) {
    const vec = `c(${args.map((a) => JSON.stringify(String(a))).join(', ')})`;
    code = `commandArgs <- function(trailingOnly = FALSE) if (trailingOnly) ${vec} else c("R", "--args", ${vec})\n${code}`;
  }
  // Packages from `install.packages` (terminal) + library()/pkg:: usages are installed on demand.
  const wanted = [...new Set([...packages, ...detectRPackages(code)])];
  if (wanted.length) await installRPackages(wanted, true);
  if (!cache.webR) {
    status('Downloading R WebAssembly runtime (WebR, cached after first use)...');
    const { WebR } = await import('https://webr.r-wasm.org/latest/webr.mjs');
    const webR = new WebR();
    await webR.init();
    cache.webR = webR;
  }
  // Scripts that read input run through R's console so readline()/readLines("stdin") can wait for
  // lines typed in the terminal; everything else uses the faster captureR path.
  if (R_READS_INPUT.test(code)) return runRConsole(cache.webR, code);
  const shelter = await new cache.webR.Shelter();
  try {
    const result = await shelter.captureR(code, {
      withAutoprint: true,
      captureStreams: true,
      captureConditions: false,
    });
    for (const item of result.output) {
      if (item.type === 'stdout') out(item.data);
      else if (item.type === 'stderr') errOut(item.data);
    }
  } finally {
    shelter.purge();
  }
}

// ---------- WAT ----------
async function runWat(code) {
  if (!cache.wabt) {
    status('Loading WebAssembly Binary Toolkit (WABT)...');
    const wabtMod = await import('https://cdn.jsdelivr.net/npm/wabt@1.0.37/+esm');
    const initWabt = wabtMod.default || wabtMod;
    cache.wabt = await initWabt();
  }
  const parsed = cache.wabt.parseWat('module.wat', code, {
    simd: true,
    bulk_memory: true,
    sign_extension: true,
    mutable_globals: true,
    multi_value: true,
    reference_types: true,
  });
  let buffer;
  try {
    parsed.resolveNames();
    parsed.validate();
    buffer = parsed.toBinary({ log: false }).buffer;
  } finally {
    parsed.destroy();
  }
  let memory = null;
  const readStr = (ptr, len) =>
    memory ? new TextDecoder().decode(new Uint8Array(memory.buffer, ptr, len)) : '';
  const imports = {
    env: {
      print: (val) => out(String(val)),
      print_i32: (val) => out(String(val)),
      print_i64: (val) => out(String(val)),
      print_f64: (val) => out(String(val)),
      print_str: (ptr, len) => out(readStr(ptr, len)),
      log: (val) => out(String(val)),
    },
    console: { log: (val) => out(String(val)) },
  };
  const { instance } = await WebAssembly.instantiate(buffer, imports);
  memory = instance.exports.memory || null;
  const entry = instance.exports.main || instance.exports._start || instance.exports.run;
  if (typeof entry === 'function') {
    const ret = entry();
    out(`Exported function returned: ${ret !== undefined ? ret : 'void'}`);
  } else {
    out(
      `Compiled valid Wasm binary (${buffer.byteLength} bytes). Exports: ${Object.keys(instance.exports).join(', ') || 'none'}`
    );
  }
}

// ---------- Clojure ----------
async function runClojure(code) {
  if (!cache.scittle) {
    status('Loading ClojureScript interpreter (Scittle)...');
    self.window = self.window || self;
    if (!self.document) {
      self.document = {
        querySelectorAll: () => [],
        querySelector: () => null,
        getElementById: () => null,
        addEventListener: () => {},
        readyState: 'complete',
      };
    }
    importScripts('https://cdn.jsdelivr.net/npm/scittle@0.8.33/dist/scittle.js');
    cache.scittle = self.scittle;
  }
  // Scittle prints via console.log; route it into our stream and evaluate the program ONCE.
  const savedLog = console.log;
  const savedErr = console.error;
  const savedWarn = console.warn;
  console.log = (...a) => out(a.join(' '));
  console.error = (...a) => errOut(a.join(' '));
  console.warn = (...a) => warnOut(a.join(' '));
  try {
    const val = cache.scittle.core.eval_string(code);
    if (val !== undefined && val !== null) {
      let shown;
      try {
        shown = cache.scittle.core.eval_string('pr-str')(val);
      } catch {
        shown = String(val);
      }
      out(`→ ${shown}`);
    }
  } finally {
    console.log = savedLog;
    console.error = savedErr;
    console.warn = savedWarn;
  }
}

// ---------- Scheme ----------
async function runScheme(code) {
  if (!cache.BiwaScheme) {
    status('Loading R7RS Scheme interpreter (BiwaScheme)...');
    const resp = await fetch('https://cdn.jsdelivr.net/npm/biwascheme@0.8.3/release/biwascheme.mjs');
    if (!resp.ok) throw new Error(`Failed to fetch BiwaScheme runtime (${resp.status}).`);
    const src = (await resp.text()).replace(
      /export\s+default\s+BiwaScheme\$1\s*;?\s*$/,
      'return BiwaScheme$1;'
    );
    const win = Object.create(self);
    win.addEventListener = () => {};
    const doc = { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null };
    cache.BiwaScheme = new Function('window', 'document', src)(win, doc);
  }
  const B = cache.BiwaScheme;
  let failed = null;
  const interp = new B.Interpreter((e) => {
    failed = e;
  });
  B.Port.current_output = new B.Port.CustomOutput((str) => raw(str));
  const res = await new Promise((resolve) => interp.evaluate(code, resolve));
  if (failed) throw failed instanceof Error ? failed : new Error(failed.message || String(failed));
  if (res !== undefined && res !== B.undef) out(`\n→ ${B.to_write ? B.to_write(res) : String(res)}`);
}

// ---------- Prolog ----------
async function runProlog(code) {
  if (!cache.pl) {
    status('Loading ISO Prolog interpreter (Tau Prolog)...');
    importScripts('https://cdn.jsdelivr.net/npm/tau-prolog@0.3.4/modules/core.js');
    importScripts('https://cdn.jsdelivr.net/npm/tau-prolog@0.3.4/modules/lists.js');
    cache.pl = self.pl;
  }
  // Generous step limit so larger programs run; the UI Stop button handles runaway queries.
  const session = cache.pl.create(50000000);
  session.standard_output.stream = { put: (text) => (raw(text), true), flush: () => true };
  session.standard_error.stream = { put: (text) => (stream.write('stderr', text), true), flush: () => true };
  const fmtErr = (e) => {
    try {
      return session.format_answer(e);
    } catch {
      return String(e);
    }
  };
  const lines = code.split('\n');
  const isQuery = (l) => l.trim().startsWith('?-');
  const queryLines = lines.filter(isQuery);
  const program = lines.map((l) => (isQuery(l) ? '' : l)).join('\n');

  await new Promise((resolve, reject) => {
    session.consult(program, {
      success: resolve,
      error: (e) => reject(new Error(fmtErr(e))),
    });
  });

  if (queryLines.length === 0) {
    out('Knowledge base consulted. Add a line like `?- my_goal(X).` to run queries.');
    return;
  }
  for (const qLine of queryLines) {
    const goal = qLine.trim().replace(/^\?-\s*/, '');
    out(`?- ${goal}`);
    await new Promise((resolve, reject) => {
      session.query(goal, {
        success: () => {
          let count = 0;
          const next = () =>
            session.answer({
              success: (ans) => {
                count += 1;
                out(`  ${session.format_answer(ans)}`);
                next();
              },
              fail: () => {
                if (count === 0) out('  false.');
                resolve();
              },
              error: (e) => reject(new Error(fmtErr(e))),
              limit: () => {
                out('  [Resolution step limit reached]');
                resolve();
              },
            });
          next();
        },
        error: (e) => reject(new Error(fmtErr(e))),
      });
    });
  }
}

// ---------- Bash ----------
async function runBash(code, stdin, args = []) {
  if (args.length) {
    const quoted = args.map((a) => `'${String(a).replace(/'/g, `'\\''`)}'`).join(' ');
    code = `set -- ${quoted}\n${code}`;
  }
  if (!cache.Bash) {
    status('Loading virtual POSIX Bash shell (just-bash)...');
    // esm.sh resolves the bundle's npm dependencies (sprintf-js, diff, ...) for the browser.
    const { Bash } = await import('https://esm.sh/just-bash@3.6.5/dist/bundle/browser.js');
    cache.Bash = Bash;
  }
  const bash = new cache.Bash();
  const res = await bash.exec(code, stdin ? { stdin } : undefined);
  if (res.stdout) raw(res.stdout);
  if (res.stderr) stream.write('stderr', res.stderr);
  if (res.exitCode !== 0) jsExitCode = res.exitCode;
}

const LABELS = {
  javascript: 'JS Worker (Built-in)',
  typescript: 'TypeScript 6 + JS Worker',
  lua: 'Lua 5.4 Wasm (Wasmoon)',
  php: 'PHP 8.4 Wasm',
  r: 'R Wasm (WebR)',
  wat: 'WABT + Native Wasm VM',
  clojure: 'ClojureScript (Scittle)',
  scheme: 'R7RS Scheme (BiwaScheme)',
  prolog: 'ISO Prolog (Tau Prolog)',
  bash: 'POSIX Bash (just-bash)',
};

self.onmessage = async (event) => {
  const { langId, code, fileName, stdin, stdinSab = null, files, path, npmVersions, packages, action, args = [] } = event.data;
  const start = performance.now();
  stream = createStream();
  stdinReader = self.LocalCodeStdin.createReader({ initial: stdin || '', sab: stdinSab, beforeWait: () => stream.flush() });
  let ok = true;
  jsExitCode = 0;
  try {
    if (action === 'ts-transpile') {
      const text = transpileTs(code, fileName || 'main.ts');
      stream.flush();
      self.postMessage({ type: 'result', ok: true, text, runtimeLabel: LABELS.typescript, durationMs: Math.round(performance.now() - start) });
      return;
    }
    if (action === 'r-install') {
      ok = await installRPackages(packages || [], false);
      stream.flush();
      self.postMessage({ type: 'result', ok, runtimeLabel: LABELS.r, durationMs: Math.round(performance.now() - start) });
      return;
    }
    switch (langId) {
      case 'javascript':
      case 'typescript':
        await runJavaScript(code, langId, fileName, stdin, npmVersions, files, path, args);
        break;
      case 'lua':
        await runLua(code, stdin, files, path, args);
        break;
      case 'php':
        await runPhp(code, args, fileName);
        break;
      case 'r':
        await runR(code, packages, args);
        break;
      case 'wat':
        await runWat(code);
        break;
      case 'clojure':
        await runClojure(code);
        break;
      case 'scheme':
        await runScheme(code);
        break;
      case 'prolog':
        await runProlog(code);
        break;
      case 'bash':
        await runBash(code, stdin, args);
        break;
      default:
        throw new Error(`No runtime registered for "${langId}".`);
    }
  } catch (err) {
    ok = false;
    errOut(err instanceof Error ? err.stack || err.message : formatValue(err));
  }
  stream.flush();
  if (ok && jsExitCode !== 0) ok = false;
  self.postMessage({
    type: 'result',
    ok,
    exitCode: ok ? 0 : jsExitCode || 1,
    runtimeLabel: LABELS[langId] || langId,
    durationMs: Math.round(performance.now() - start),
  });
};
