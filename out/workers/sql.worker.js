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
  const { code, dbBytes, exportDb } = event.data;
  const start = performance.now();

  try {
    const SQL = await getSql();
    // `sqlite3 app.db "..."`: open the workspace database file and hand back the modified bytes.
    const db = dbBytes ? new SQL.Database(new Uint8Array(dbBytes)) : new SQL.Database();
    let raw;
    let exported = null;
    try {
      raw = db.exec(code);
      if (exportDb) exported = db.export();
    } finally {
      db.close();
    }
    // Cap rows sent to the UI so huge result sets don't freeze rendering.
    const MAX_ROWS = 2000;
    const results = raw.map((t) => ({
      columns: t.columns,
      values: t.values.length > MAX_ROWS ? t.values.slice(0, MAX_ROWS) : t.values,
      totalRows: t.values.length,
    }));

    self.postMessage({
      type: 'result',
      ok: true,
      runtimeLabel: 'SQLite 3 Wasm',
      tables: results,
      dbBytes: exported,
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
