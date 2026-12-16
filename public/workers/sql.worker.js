let sqlModule = null;

async function getSql() {
  if (sqlModule) return sqlModule;
  self.postMessage({ type: 'status', message: 'Loading SQLite WebAssembly engine (~1.5 MB)...' });
  importScripts('https://cdn.jsdelivr.net/npm/sql.js@1.17.0/dist/sql-wasm.js');
  sqlModule = await self.initSqlJs({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/sql.js@1.17.0/dist/${file}`,
  });
  return sqlModule;
}

self.onmessage = async (event) => {
  const { code } = event.data;
  const start = performance.now();

  try {
    const SQL = await getSql();
    const db = new SQL.Database();
    const results = db.exec(code);
    db.close();

    self.postMessage({
      type: 'result',
      ok: true,
      runtimeLabel: 'SQLite 3 Wasm',
      tables: results,
      logs: [
        {
          level: 'stdout',
          text:
            results.length > 0
              ? `Executed successfully (${results.length} result set${results.length > 1 ? 's' : ''}).`
              : 'SQL statements executed successfully (0 rows returned).',
        },
      ],
      durationMs: Math.round(performance.now() - start),
    });
  } catch (err) {
    self.postMessage({
      type: 'result',
      ok: false,
      runtimeLabel: 'SQLite 3 Wasm',
      tables: [],
      logs: [{ level: 'stderr', text: err instanceof Error ? err.message : String(err) }],
      durationMs: Math.round(performance.now() - start),
    });
  }
};
