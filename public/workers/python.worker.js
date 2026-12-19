// CPython 3.14 (Pyodide) worker.
// - Output is streamed in batches while the program runs.
// - Each run gets a fresh __main__ namespace; workspace .py files are importable.
// - "Stop" raises KeyboardInterrupt through a SharedArrayBuffer (when cross-origin isolated),
//   so the ~12 MB runtime does not have to be re-downloaded.
const PYODIDE_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v314.0.7/full/';
const WORKSPACE = '/home/pyodide/workspace';

let pyodidePromise = null;
let writtenFiles = new Set();
const installedSpecs = new Set(); // requirement strings already installed in this runtime

// Import name -> PyPI distribution name, for packages where they differ.
const IMPORT_TO_DIST = {
  PIL: 'pillow', sklearn: 'scikit-learn', skimage: 'scikit-image', yaml: 'pyyaml',
  bs4: 'beautifulsoup4', dateutil: 'python-dateutil', cv2: 'opencv-python', attr: 'attrs',
  Crypto: 'pycryptodome', jwt: 'PyJWT', dotenv: 'python-dotenv', docx: 'python-docx',
  pptx: 'python-pptx', fitz: 'pymupdf', serial: 'pyserial', git: 'gitpython',
  OpenSSL: 'pyopenssl', Levenshtein: 'python-Levenshtein', google: 'protobuf',
  multipart: 'python-multipart', magic: 'python-magic', slugify: 'python-slugify',
};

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
  let lastChar = '\n';
  const write = (level, text) => {
    if (cut || !text) return;
    lastChar = text[text.length - 1];
    if (total + text.length > maxChars) {
      text = `${text.slice(0, Math.max(0, maxChars - total))}\n[Output truncated after ${maxChars / 1e6}M characters]\n`;
      cut = true;
    }
    total += text.length;
    const tail = pending[pending.length - 1];
    if (tail && tail.level === level) tail.text += text;
    else pending.push({ level, text });
    if (performance.now() - last > 50) flush();
    else if (!timer) timer = setTimeout(flush, 50);
  };
  // Start a fresh line if earlier output (e.g. micropip's "Loaded ...") left one open.
  const line = (level, text) => write(level, lastChar === '\n' ? text : `\n${text}`);
  return { write, line, flush };
}

function getPyodide() {
  if (!pyodidePromise) {
    pyodidePromise = (async () => {
      self.postMessage({
        type: 'status',
        message: 'Downloading & compiling CPython 3.14 Wasm (~12 MB, cached after first use)...',
      });
      const { loadPyodide } = await import(`${PYODIDE_INDEX_URL}pyodide.mjs`);
      const py = await loadPyodide({ indexURL: PYODIDE_INDEX_URL });
      py.FS.mkdirTree(WORKSPACE);
      return py;
    })().catch((err) => {
      pyodidePromise = null;
      throw err;
    });
  }
  return pyodidePromise;
}

async function getMicropip(py, status) {
  if (!py.__micropip) {
    status('Loading micropip (pip for WebAssembly)...');
    await py.loadPackage('micropip', { messageCallback: () => {} });
    py.__micropip = py.pyimport('micropip');
  }
  return py.__micropip;
}

/** pip install: Pyodide-built wheels first, then pure-Python wheels from PyPI. */
async function pipInstall(py, specs, stream, status) {
  const todo = specs.map((x) => x.trim()).filter((x) => x && !installedSpecs.has(x));
  if (!todo.length) return true;
  const micropip = await getMicropip(py, status);
  status(`pip install ${todo.join(' ')}`);
  let ok = true;
  for (const spec of todo) {
    try {
      await micropip.install.callKwargs(spec, { keep_going: true });
      installedSpecs.add(spec);
      stream.line('stdout', `Successfully installed ${spec}\n`);
    } catch (err) {
      ok = false;
      const msg = (err instanceof Error ? err.message : String(err)).split('\n').filter(Boolean).slice(-2).join('\n');
      stream.write('stderr', `ERROR: could not install ${spec}: ${msg}\n` +
        '  (Only pure-Python wheels or packages built for Pyodide can run in the browser.)\n');
    }
  }
  return ok;
}

async function handleAction(data, stream, status) {
  const py = await getPyodide();
  const micropip = await getMicropip(py, status);
  if (data.action === 'install') {
    return pipInstall(py, data.packages || [], stream, status);
  }
  if (data.action === 'uninstall') {
    for (const name of data.packages || []) {
      try {
        micropip.uninstall(name);
        for (const s of [...installedSpecs]) if (s.split(/[<>=!~\[ ]/)[0].toLowerCase() === name.toLowerCase()) installedSpecs.delete(s);
        stream.write('stdout', `Successfully uninstalled ${name}\n`);
      } catch (err) {
        stream.write('stderr', `WARNING: ${name} is not installed\n`);
      }
    }
    return true;
  }
  if (data.action === 'list') {
    const rows = py.runPython(`
import importlib.metadata as md
sorted({(d.metadata['Name'] or '?', d.version) for d in md.distributions()}, key=lambda x: x[0].lower())
`).toJs();
    const width = Math.max(7, ...rows.map((r) => r[0].length));
    stream.write('stdout', `${'Package'.padEnd(width)}  Version\n${'-'.repeat(width)}  -------\n`);
    stream.write('stdout', rows.map((r) => `${r[0].padEnd(width)}  ${r[1]}`).join('\n') + '\n');
    return true;
  }
  throw new Error(`Unknown action ${data.action}`);
}

/** Install third-party imports that are neither stdlib, workspace modules nor installed. */
async function autoInstallImports(py, sources, stream, status) {
  py.globals.set('__lc_src', sources);
  const missing = py.runPython(`
import sys, importlib.util
from pyodide.code import find_imports
_missing = []
for _n in find_imports(__lc_src):
    _top = _n.split('.')[0]
    if not _top or _top in sys.builtin_module_names or _top in getattr(sys, 'stdlib_module_names', ()):
        continue
    try:
        if importlib.util.find_spec(_top) is None:
            _missing.append(_top)
    except Exception:
        pass
sorted(set(_missing))
`).toJs();
  py.globals.delete('__lc_src');
  if (!missing.length) return;
  const specs = missing.map((m) => IMPORT_TO_DIST[m] || m);
  status(`Auto-installing missing imports from PyPI: ${specs.join(', ')}`);
  await pipInstall(py, specs, stream, status);
}

function syncWorkspace(py, files) {
  const next = new Set();
  for (const f of files) {
    const full = `${WORKSPACE}/${f.path}`;
    const dir = full.slice(0, full.lastIndexOf('/'));
    py.FS.mkdirTree(dir);
    py.FS.writeFile(full, f.content);
    next.add(full);
  }
  for (const old of writtenFiles) {
    if (!next.has(old)) {
      try {
        py.FS.unlink(old);
      } catch {
        // already gone
      }
    }
  }
  writtenFiles = next;
}

self.onmessage = async (event) => {
  const { code, path = 'main.py', files = [], stdin = '', stdinSab = null, interruptBuffer, packages = [], autoInstall = true, args = [] } = event.data;
  let exitCode = 0;
  const start = performance.now();
  const stream = createStream();
  const status = (message) => self.postMessage({ type: 'status', message });
  let ok = true;
  let ns = null;

  if (event.data.action) {
    try {
      ok = await handleAction(event.data, stream, status);
    } catch (err) {
      ok = false;
      stream.write('stderr', `${err instanceof Error ? err.message : String(err)}\n`);
    }
    stream.flush();
    self.postMessage({ type: 'result', ok, runtimeLabel: 'Pyodide 3.14 Wasm', durationMs: Math.round(performance.now() - start) });
    return;
  }

  try {
    const py = await getPyodide();
    if (interruptBuffer) py.setInterruptBuffer(interruptBuffer);

    py.setStdout({ write: (buf) => (stream.write('stdout', new TextDecoder().decode(buf)), buf.length) });
    py.setStderr({ write: (buf) => (stream.write('stderr', new TextDecoder().decode(buf)), buf.length) });
    // Piped input first; then (interactive runs) input() waits for a line typed in the terminal.
    if (!self.LocalCodeStdin) await import('./stdin.js');
    const reader = self.LocalCodeStdin.createReader({ initial: stdin, sab: stdinSab, beforeWait: () => stream.flush() });
    py.setStdin({
      read: (buf) => {
        const chunk = reader.read(buf.length);
        if (!chunk) {
          // Stop pressed while input() waited: raise KeyboardInterrupt instead of EOFError.
          if (interruptBuffer) py.checkInterrupt();
          return 0;
        }
        buf.set(chunk);
        return chunk.length;
      },
      isatty: !!stdinSab,
    });

    syncWorkspace(py, files);
    const entryPath = `${WORKSPACE}/${path}`;
    const entryDir = entryPath.slice(0, entryPath.lastIndexOf('/'));

    // Packages (numpy, pandas, ...) referenced by the entry file or local modules.
    const importSources = [code, ...files.filter((f) => f.path.endsWith('.py')).map((f) => f.content)].join('\n');
    await py.loadPackagesFromImports(importSources, {
      messageCallback: (msg) => self.postMessage({ type: 'status', message: msg }),
      errorCallback: (msg) => stream.write('warn', `${msg}\n`),
    });

    if (packages.length) await pipInstall(py, packages, stream, status);

    py.globals.set('__lc_entry_dir', entryDir);
    py.globals.set('__lc_argv', py.toPy([path.split('/').pop(), ...args.map(String)]));
    py.globals.set('__lc_workspace', WORKSPACE);
    py.runPython(`
import os, sys
# Drop previously imported workspace modules so edits are picked up on every run.
for _name, _mod in list(sys.modules.items()):
    _file = getattr(_mod, '__file__', None) or ''
    if _file.startswith(__lc_workspace):
        del sys.modules[_name]
sys.path[:] = [p for p in sys.path if not str(p).startswith(__lc_workspace)]
sys.path.insert(0, __lc_entry_dir)
os.chdir(__lc_entry_dir)
sys.argv = list(__lc_argv)
import importlib; importlib.invalidate_caches()
`);
    if (autoInstall) await autoInstallImports(py, importSources, stream, status);

    ns = py.globals.get('dict')();
    ns.set('__name__', '__main__');
    ns.set('__file__', entryPath);
    // SystemExit / KeyboardInterrupt are BaseExceptions: asyncio would re-raise them out of the
    // event loop (an unhandled error), so they are caught inside Python and reported back as data.
    const runner = py.runPython(`
async def __lc_exec(code, ns, filename):
    from pyodide.code import eval_code_async
    import json
    try:
        await eval_code_async(code, ns, filename=filename, return_mode="none")
    except SystemExit as e:
        c = e.code
        return json.dumps(c if c is None or isinstance(c, int) else str(c))
    except KeyboardInterrupt:
        raise RuntimeError("KeyboardInterrupt") from None
    return ""
__lc_exec
`);
    let exitInfo;
    try {
      exitInfo = await runner(code, ns, entryPath);
    } finally {
      runner.destroy();
    }
    py.runPython('import sys; sys.stdout.flush(); sys.stderr.flush()');
    if (exitInfo) {
      const val = JSON.parse(exitInfo);
      if (val === null || val === 0) {
        // success
      } else if (typeof val === 'number') {
        ok = false;
        exitCode = val;
      } else {
        ok = false;
        exitCode = 1;
        stream.write('stderr', `${val}\n`);
      }
    }
  } catch (err) {
    ok = false;
    const msg = err instanceof Error ? err.message : String(err);
    exitCode = 1;
    // Trim Pyodide's internal frames from the traceback; keep the user's.
    // Hide the runner's own frames (Pyodide internals, __lc_exec): the traceback starts at the user's code.
    const lines = msg.split('\n');
    const firstUser = lines.findIndex((l) => /^\s*File "/.test(l) && !/File "(<exec>|\/lib\/python)/.test(l));
    const cleaned = lines[0].startsWith('Traceback') && firstUser > 0 ? [lines[0], ...lines.slice(firstUser)].join('\n') : msg;
    stream.write('stderr', cleaned.includes('KeyboardInterrupt') ? '\nKeyboardInterrupt: execution stopped by user\n' : `${cleaned}\n`);
  } finally {
    if (ns) ns.destroy();
    if (interruptBuffer) Atomics.store(interruptBuffer, 0, 0);
  }

  stream.flush();
  self.postMessage({
    type: 'result',
    ok,
    exitCode: ok ? 0 : exitCode || 1,
    runtimeLabel: 'Pyodide 3.14 Wasm',
    durationMs: Math.round(performance.now() - start),
  });
};
