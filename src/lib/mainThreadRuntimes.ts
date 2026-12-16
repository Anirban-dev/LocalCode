export interface RuntimeOutput {
  runtimeLabel: string;
  logs: Array<{ level: 'stdout' | 'stderr' | 'system'; text: string }>;
  durationMs: number;
}

let rubyVmPromise: Promise<unknown> | null = null;
let cheerpjInitPromise: Promise<void> | null = null;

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

export async function runRubyInBrowser(
  code: string,
  onStatus: (msg: string) => void
): Promise<RuntimeOutput> {
  const start = performance.now();
  const logs: RuntimeOutput['logs'] = [];

  if (!rubyVmPromise) {
    onStatus('Downloading CRuby 4.0 WASI runtime (~18 MB)...');
    rubyVmPromise = (async () => {
      await loadExternalScript(
        'https://cdn.jsdelivr.net/npm/@ruby/wasm-wasi@2.10.1/dist/browser.umd.js'
      );
      const rubyGlobal = (window as unknown as Record<string, unknown>)['ruby-wasm-wasi'] as
        | {
            DefaultRubyVM: (
              mod: WebAssembly.Module
            ) => Promise<{ vm: { eval: (s: string) => unknown } }>;
          }
        | undefined;
      if (!rubyGlobal?.DefaultRubyVM) {
        throw new Error('Failed to initialize Ruby WASI UMD runtime (DefaultRubyVM not found).');
      }
      const resp = await fetch(
        'https://cdn.jsdelivr.net/npm/@ruby/4.0-wasm-wasi@2.10.1/dist/ruby+stdlib.wasm'
      );
      const mod = await WebAssembly.compileStreaming(resp);
      const { vm } = await rubyGlobal.DefaultRubyVM(mod);
      return vm;
    })().catch((err) => {
      rubyVmPromise = null;
      throw err;
    });
  }

  const vm = (await rubyVmPromise) as { eval: (s: string) => { toString: () => string } };
  const wrappedRuby = `
require 'stringio'
$stdout = StringIO.new
$stderr = StringIO.new
begin
  __res = eval(${JSON.stringify(code)})
  out = $stdout.string
  err = $stderr.string
  parts = []
  parts << out.rstrip unless out.empty?
  parts << "STDERR: #{err.rstrip}" unless err.empty?
  parts << "=> #{__res.inspect}"
  parts.join("\\n")
rescue Exception => e
  "ERROR: #{e.full_message(highlight: false)}"
end
`;
  const raw = vm.eval(wrappedRuby).toString();
  logs.push({
    level: raw.startsWith('ERROR:') ? 'stderr' : 'stdout',
    text: raw,
  });

  return {
    runtimeLabel: 'Ruby 4.0 WASI',
    logs,
    durationMs: Math.round(performance.now() - start),
  };
}

export async function runJavaWithCheerpJ(
  code: string,
  fileName: string,
  onStatus: (msg: string) => void
): Promise<RuntimeOutput> {
  const start = performance.now();
  const logs: RuntimeOutput['logs'] = [];

  if (!cheerpjInitPromise) {
    onStatus('Initializing CheerpJ 5.0 OpenJDK 21 Wasm JVM...');
    cheerpjInitPromise = (async () => {
      await loadExternalScript('https://cjrtnc.leaningtech.com/5.0/loader.js');
      const win = window as unknown as {
        cheerpjInit: (opts?: Record<string, unknown>) => Promise<void>;
      };
      await win.cheerpjInit({ version: 21 });
    })();
  }

  await cheerpjInitPromise;

  const classMatch = code.match(/public\s+class\s+([A-Za-z0-9_]+)/);
  const className = classMatch ? classMatch[1] : fileName.replace(/\.java$/i, '') || 'Main';

  const win = window as unknown as {
    cheerpOSAddStringFile: (path: string, content: string) => void;
    cheerpjRunMain: (
      className: string,
      classPath: string,
      ...args: string[]
    ) => Promise<number>;
  };

  const origLog = console.log;
  const origErr = console.error;
  console.log = (...args: unknown[]) => {
    logs.push({ level: 'stdout', text: args.map(String).join(' ') });
    origLog(...args);
  };
  console.error = (...args: unknown[]) => {
    logs.push({ level: 'stderr', text: args.map(String).join(' ') });
    origErr(...args);
  };

  try {
    onStatus(`Compiling & executing ${className}.java inside OpenJDK 21 Wasm...`);
    win.cheerpOSAddStringFile(`/str/${className}.java`, code);
    const compileExitCode = await win.cheerpjRunMain(
      'com.sun.tools.javac.Main',
      '',
      '-d',
      '/files/out',
      `/str/${className}.java`
    );
    if (compileExitCode !== 0) {
      logs.push({
        level: 'stderr',
        text: `javac compilation failed with exit status ${compileExitCode}`,
      });
    } else {
      const exitCode = await win.cheerpjRunMain(className, '/files/out');
      logs.push({ level: 'system', text: `JVM exited with status ${exitCode}` });
    }
  } finally {
    console.log = origLog;
    console.error = origErr;
  }

  return {
    runtimeLabel: 'CheerpJ 5.0 OpenJDK 21 Wasm',
    logs,
    durationMs: Math.round(performance.now() - start),
  };
}
