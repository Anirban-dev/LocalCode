let pyodideInstance = null;
let loadingPromise = null;

const PYODIDE_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v314.0.7/full/';

async function getPyodide() {
  if (pyodideInstance) return pyodideInstance;
  if (!loadingPromise) {
    loadingPromise = (async () => {
      self.postMessage({ type: 'status', message: 'Downloading & compiling CPython 3.14 Wasm (~12 MB)...' });
      const { loadPyodide } = await import(`${PYODIDE_INDEX_URL}pyodide.mjs`);
      pyodideInstance = await loadPyodide({ indexURL: PYODIDE_INDEX_URL });
      return pyodideInstance;
    })();
  }
  return loadingPromise;
}

self.onmessage = async (event) => {
  const { code } = event.data;
  const logs = [];
  const start = performance.now();

  try {
    const pyodide = await getPyodide();
    pyodide.setStdout({
      batched: (text) => logs.push({ level: 'stdout', text }),
    });
    pyodide.setStderr({
      batched: (text) => logs.push({ level: 'stderr', text }),
    });

    await pyodide.loadPackagesFromImports(code);
    const result = await pyodide.runPythonAsync(code);
    if (result !== undefined && result !== null) {
      logs.push({ level: 'stdout', text: `→ ${String(result)}` });
    }

    self.postMessage({
      type: 'result',
      ok: true,
      runtimeLabel: 'Pyodide 3.14 Wasm',
      logs,
      durationMs: Math.round(performance.now() - start),
    });
  } catch (err) {
    logs.push({ level: 'stderr', text: err instanceof Error ? err.message : String(err) });
    self.postMessage({
      type: 'result',
      ok: false,
      runtimeLabel: 'Pyodide 3.14 Wasm',
      logs,
      durationMs: Math.round(performance.now() - start),
    });
  }
};
