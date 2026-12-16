const cache = {};

function formatValue(val) {
  if (typeof val === 'string') return val;
  try {
    return JSON.stringify(val, null, 2);
  } catch {
    return String(val);
  }
}

self.onmessage = async (event) => {
  const { langId, code } = event.data;
  const logs = [];
  const start = performance.now();
  let runtimeLabel = langId;

  const out = (text) => logs.push({ level: 'stdout', text: String(text) });
  const errOut = (text) => logs.push({ level: 'stderr', text: String(text) });
  const status = (message) => self.postMessage({ type: 'status', message });

  try {
    // 1. JAVASCRIPT & TYPESCRIPT
    if (langId === 'javascript' || langId === 'typescript') {
      runtimeLabel = langId === 'typescript' ? 'TypeScript 5.8 + JS Worker' : 'JS Worker (Built-in)';
      let runnable = code;
      if (langId === 'typescript') {
        if (!cache.ts) {
          status('Loading TypeScript compiler from CDN...');
          importScripts('https://cdn.jsdelivr.net/npm/typescript@5.8.3/lib/typescript.js');
          cache.ts = self.ts;
        }
        runnable = cache.ts.transpileModule(code, {
          compilerOptions: {
            target: cache.ts.ScriptTarget.ES2022,
            module: cache.ts.ModuleKind.ESNext,
          },
        }).outputText;
      }

      const sandboxConsole = {
        log: (...a) => out(a.map(formatValue).join(' ')),
        info: (...a) => out(a.map(formatValue).join(' ')),
        warn: (...a) => logs.push({ level: 'warn', text: a.map(formatValue).join(' ') }),
        error: (...a) => errOut(a.map(formatValue).join(' ')),
      };

      const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
      const fn = new AsyncFunction('console', runnable);
      const res = await fn(sandboxConsole);
      if (res !== undefined) out(`→ ${formatValue(res)}`);
    }

    // 2. C / C++ (JSCPP In-Browser C++ Interpreter)
    else if (langId === 'cpp') {
      runtimeLabel = 'C/C++ (JSCPP)';
      if (!cache.jscpp) {
        status('Loading C/C++ interpreter (JSCPP)...');
        importScripts('https://cdn.jsdelivr.net/npm/JSCPP@2.0.6/dist/JSCPP.es5.min.js');
        cache.jscpp = self.JSCPP;
      }
      let stdoutBuf = '';
      const exitCode = cache.jscpp.run(code, '', {
        stdio: {
          write: (s) => {
            stdoutBuf += s;
          },
        },
        maxTimeout: 8000,
      });
      if (stdoutBuf) out(stdoutBuf.trimEnd());
      out(`\n[Program exited with code ${exitCode}]`);
    }

    // 3. LUA 5.4 (Wasmoon WebAssembly VM)
    else if (langId === 'lua') {
      runtimeLabel = 'Lua 5.4 Wasm (Wasmoon)';
      if (!cache.wasmoon) {
        status('Loading Lua 5.4 WebAssembly VM (Wasmoon)...');
        const { LuaFactory } = await import('https://cdn.jsdelivr.net/npm/wasmoon/+esm');
        cache.wasmoon = new LuaFactory();
      }
      const lua = await cache.wasmoon.createEngine();
      try {
        lua.global.set('print', (...args) => out(args.map(String).join('\t')));
        const res = await lua.doString(code);
        if (res !== undefined && res !== null) out(`→ ${formatValue(res)}`);
      } finally {
        lua.global.close();
      }
    }

    // 4. PHP 8.4 (php-wasm)
    else if (langId === 'php') {
      runtimeLabel = 'PHP 8.4 Wasm';
      if (!cache.PhpWorker) {
        status('Loading PHP 8.4 WebAssembly runtime (~6 MB)...');
        const { PhpWorker } = await import('https://cdn.jsdelivr.net/npm/php-wasm/PhpWorker.mjs');
        cache.PhpWorker = PhpWorker;
      }
      const php = new cache.PhpWorker();
      php.addEventListener('output', (e) => {
        if (e.detail) out(Array.isArray(e.detail) ? e.detail.join('') : String(e.detail));
      });
      php.addEventListener('error', (e) => {
        if (e.detail) errOut(Array.isArray(e.detail) ? e.detail.join('') : String(e.detail));
      });
      await php.run(code);
    }

    // 5. R STATISTICAL COMPUTING (WebR)
    else if (langId === 'r') {
      runtimeLabel = 'R Wasm (WebR)';
      if (!cache.webR) {
        status('Downloading R WebAssembly runtime (WebR)...');
        const { WebR } = await import('https://webr.r-wasm.org/latest/webr.mjs');
        const webR = new WebR();
        await webR.init();
        cache.webR = webR;
      }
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

    // 6. WEBASSEMBLY TEXT FORMAT (.wat via WABT)
    else if (langId === 'wat') {
      runtimeLabel = 'WABT + Native Wasm VM';
      if (!cache.wabt) {
        status('Loading WebAssembly Binary Toolkit (WABT)...');
        const wabtMod = await import('https://cdn.jsdelivr.net/npm/wabt/+esm');
        const initWabt = wabtMod.default || wabtMod;
        cache.wabt = await initWabt();
      }
      const parsed = cache.wabt.parseWat('module.wat', code);
      parsed.validate();
      const { buffer } = parsed.toBinary({ log: false });
      parsed.destroy();

      const imports = {
        env: {
          print: (val) => out(`env.print: ${val}`),
          print_i32: (val) => out(`env.print_i32: ${val}`),
        },
      };
      const { instance } = await WebAssembly.instantiate(buffer, imports);
      const entry = instance.exports.main || instance.exports._start || instance.exports.run;
      if (typeof entry === 'function') {
        const ret = entry();
        out(`Exported function returned: ${ret !== undefined ? ret : 'void'}`);
      } else {
        out(`Compiled valid Wasm binary (${buffer.byteLength} bytes). Exports: ${Object.keys(instance.exports).join(', ') || 'none'}`);
      }
    }

    // 7. CLOJURE / CLOJURESCRIPT (Scittle SCI)
    else if (langId === 'clojure') {
      runtimeLabel = 'ClojureScript (Scittle)';
      if (!cache.scittle) {
        status('Loading ClojureScript interpreter (Scittle)...');
        self.window = self;
        self.document = {
          querySelectorAll: () => [],
          addEventListener: () => {},
          readyState: 'complete',
        };
        importScripts('https://cdn.jsdelivr.net/npm/scittle@0.8.33/dist/scittle.js');
        cache.scittle = self.scittle;
      }
      const wrapped = `(with-out-str ${code})`;
      const output = cache.scittle.core.eval_string(wrapped);
      const val = cache.scittle.core.eval_string(code);
      if (output) out(output.trimEnd());
      if (val !== undefined && val !== null) out(`→ ${String(val)}`);
    }

    // 8. SCHEME / LISP (BiwaScheme)
    else if (langId === 'scheme') {
      runtimeLabel = 'R7RS Scheme (BiwaScheme)';
      if (!cache.BiwaScheme) {
        status('Loading R7RS Scheme interpreter (BiwaScheme)...');
        self.window = self;
        const hadDocument = 'document' in self;
        if (!hadDocument) {
          self.document = {
            querySelector: () => null,
            querySelectorAll: () => [],
            getElementById: () => null,
          };
        }
        try {
          const mod = await import('https://cdn.jsdelivr.net/npm/biwascheme@0.8.3/release/biwascheme.mjs');
          cache.BiwaScheme = mod.default || self.BiwaScheme;
        } finally {
          if (!hadDocument) {
            delete self.document;
          }
        }
      }
      const interp = new cache.BiwaScheme.Interpreter((e) => errOut(e.message || String(e)));
      cache.BiwaScheme.Port.current_output = new cache.BiwaScheme.Port.CustomOutput((str) => out(str));
      const res = await new Promise((resolve) => interp.evaluate(code, resolve));
      if (res !== undefined && res !== cache.BiwaScheme.undef) out(`→ ${String(res)}`);
    }

    // 9. PROLOG (Tau Prolog)
    else if (langId === 'prolog') {
      runtimeLabel = 'ISO Prolog (Tau Prolog)';
      if (!cache.pl) {
        status('Loading ISO Prolog interpreter (Tau Prolog)...');
        importScripts('https://cdn.jsdelivr.net/npm/tau-prolog@0.3.4/modules/core.js');
        cache.pl = self.pl;
      }
      const session = cache.pl.create(10000);
      const lines = code.split('\n');
      const queryLines = lines.filter((l) => l.trim().startsWith('?-'));
      const program = lines.filter((l) => !l.trim().startsWith('?-')).join('\n');

      await new Promise((resolve, reject) => {
        session.consult(program, {
          script: false,
          html: false,
          file: false,
          url: false,
          success: resolve,
          error: (e) => reject(new Error(String(e))),
        });
      });

      if (queryLines.length === 0) {
        out('Prolog knowledge base consulted successfully. Add a line starting with `?- your_query(X).` to run queries.');
      } else {
        for (const qLine of queryLines) {
          const goal = qLine.trim().replace(/^\?\-\s*/, '');
          out(`Query: ?- ${goal}`);
          await new Promise((resolve, reject) => {
            session.query(goal, {
              success: () => {
                const nextAns = () => {
                  session.answer({
                    success: (ans) => {
                      out(`  ${session.format_answer(ans)}`);
                      nextAns();
                    },
                    fail: resolve,
                    error: (e) => reject(new Error(String(e))),
                    limit: () => {
                      out('  [Resolution step limit reached]');
                      resolve();
                    },
                  });
                };
                nextAns();
              },
              error: (e) => reject(new Error(String(e))),
            });
          });
        }
      }
    }

    // 10. BASH / POSIX SHELL (just-bash virtual shell)
    else if (langId === 'bash') {
      runtimeLabel = 'POSIX Bash (just-bash)';
      if (!cache.Bash) {
        status('Loading virtual POSIX Bash shell (just-bash)...');
        const { Bash } = await import('https://cdn.jsdelivr.net/npm/just-bash@3.6.4/dist/bundle/browser.js');
        cache.Bash = Bash;
      }
      const bash = new cache.Bash();
      const res = await bash.exec(code);
      if (res.stdout) out(res.stdout.trimEnd());
      if (res.stderr) errOut(res.stderr.trimEnd());
      out(`\n[Exit code ${res.exitCode}]`);
    }

    self.postMessage({
      type: 'result',
      ok: true,
      runtimeLabel,
      logs,
      durationMs: Math.round(performance.now() - start),
    });
  } catch (err) {
    errOut(err instanceof Error ? err.stack || err.message : String(err));
    self.postMessage({
      type: 'result',
      ok: false,
      runtimeLabel,
      logs,
      durationMs: Math.round(performance.now() - start),
    });
  }
};
