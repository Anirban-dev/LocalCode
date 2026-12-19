// Browser-side package management helpers for the built-in terminal.
// pip -> micropip (PyPI + Pyodide wheels), npm -> esm.sh (pinned through package.json),
// R -> repo.r-wasm.org. Registries without browser CORS access (Maven, RubyGems, Packagist,
// LuaRocks) cannot be reached from a static page, so those languages use workspace files instead.

export interface PackageState {
  pip: string[];
  r: string[];
}

const STORAGE_KEY = 'localcode.packages.v1';

export function loadPackageState(): PackageState {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PackageState>;
      return { pip: parsed.pip ?? [], r: parsed.r ?? [] };
    }
  } catch {
    // corrupted storage: start fresh
  }
  return { pip: [], r: [] };
}

export function savePackageState(state: PackageState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage full / disabled: packages still work for this session
  }
}

/** Minimal shell-style tokenizer (quotes + backslash escapes). */
export function tokenize(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote: string | null = null;
  let has = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === '\\' && quote === '"' && i + 1 < line.length) cur += line[++i];
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      has = true;
    } else if (ch === '\\' && i + 1 < line.length) {
      cur += line[++i];
      has = true;
    } else if (/\s/.test(ch)) {
      if (has || cur) out.push(cur);
      cur = '';
      has = false;
    } else {
      cur += ch;
      has = true;
    }
  }
  if (has || cur) out.push(cur);
  return out;
}

/** Requirement specs from a requirements.txt (comments, options and blank lines dropped). */
export function parseRequirements(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+#.*$/, '').replace(/^#.*$/, '').trim())
    .filter((l) => l && !l.startsWith('-'));
}

/** Pip spec -> bare distribution name ("requests[socks]>=2" -> "requests"). */
export function pipName(spec: string): string {
  return spec.split(/[<>=!~\[;@ ]/)[0].trim().toLowerCase();
}

export function parsePackageJsonDeps(text: string): Record<string, string> {
  try {
    const pkg = JSON.parse(text) as Record<string, Record<string, string> | undefined>;
    return { ...(pkg.devDependencies || {}), ...(pkg.dependencies || {}) };
  } catch {
    return {};
  }
}

export function splitNpmSpec(spec: string): { name: string; range: string } {
  const m = spec.match(/^(@[^/@]+\/[^@]+|[^@]+)(?:@(.+))?$/);
  return m ? { name: m[1], range: m[2] || '' } : { name: spec, range: '' };
}

/** Resolve `name[@range]` to a range for package.json and warm the esm.sh build cache. */
export async function resolveNpmSpec(spec: string): Promise<{ name: string; range: string; version: string }> {
  const { name, range } = splitNpmSpec(spec);
  if (!/^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/i.test(name)) {
    throw new Error(`Invalid package name "${name}"`);
  }
  const regName = name.replace('/', '%2f');
  let version = '';
  let savedRange = range;
  // Exact versions and dist-tags resolve through the registry; semver ranges are passed to esm.sh.
  if (!range || /^[\w.-]+$/.test(range)) {
    const resp = await fetch(`https://registry.npmjs.org/${regName}/${range || 'latest'}`);
    if (resp.ok) {
      version = ((await resp.json()) as { version: string }).version;
      if (!range || !/^\d/.test(range)) savedRange = `^${version}`;
    } else if (resp.status === 404) {
      throw new Error(`404 Not Found - ${name}${range ? `@${range}` : ''} is not in the npm registry`);
    }
  }
  const probe = await fetch(`https://esm.sh/${name}@${version || savedRange}`);
  if (!probe.ok) throw new Error(`esm.sh could not build ${name}@${version || savedRange} (${probe.status})`);
  return { name, range: savedRange, version: version || savedRange };
}

/** Package names from `install.packages("x")` / `install.packages(c("a","b"))` text. */
export function parseRInstall(text: string): string[] | null {
  const m = text.match(/install\.packages\s*\(([\s\S]*)\)/);
  if (!m) return null;
  return [...m[1].matchAll(/["']([A-Za-z][A-Za-z0-9.]*)["']/g)].map((x) => x[1]);
}

/** Commands for ecosystems the browser cannot reach, with the workaround to show. */
export const UNREACHABLE_ECOSYSTEMS: Record<string, string> = {
  gem: 'RubyGems blocks browser downloads (no CORS). Put pure-Ruby library files in your workspace (e.g. lib/my_gem.rb) and `require` them — lib/ is on $LOAD_PATH.',
  bundle: 'RubyGems blocks browser downloads (no CORS). Put pure-Ruby library files in lib/ and `require` them.',
  composer: 'Packagist blocks browser downloads (no CORS). Put PHP library files in your workspace and include them.',
  luarocks: 'LuaRocks blocks browser downloads (no CORS). Download single-file modules with `curl -o lib/name.lua <url>` (e.g. from cdn.jsdelivr.net/gh/...) and `require("name")`.',
  mvn: 'Maven Central blocks browser downloads (no CORS). Download the .jar files on your PC and put them in a lib/ folder of the opened workspace — every workspace .jar is added to the classpath.',
  gradle: 'Maven Central blocks browser downloads (no CORS). Put dependency .jar files in lib/ — they are added to the classpath automatically.',
  cargo: 'Rust cannot be compiled inside a browser tab (toolchain too large); edit here and build on your PC.',
  go: 'Go cannot be compiled inside a browser tab; edit here and build on your PC.',
  apt: 'There is no operating system inside the browser sandbox, so system packages cannot be installed.',
  'apt-get': 'There is no operating system inside the browser sandbox, so system packages cannot be installed.',
  brew: 'There is no operating system inside the browser sandbox, so system packages cannot be installed.',
  sudo: 'There is no operating system inside the browser sandbox.',
};

export const TERMINAL_HELP = `LocalCode terminal — a small POSIX-style shell running in your browser.

Run programs (arguments, stdin and exit codes work like a real shell)
  python app.py a b       python -c "print(1)"     python -m mymodule     python -m pytest
  node app.js             node -e "..."            node -p "1+1"          node --watch app.js
  tsx/ts-node/deno run/bun run file.ts             ruby -e / php -r / lua -e / Rscript -e / bash -c
  gcc main.c -o app && ./app        g++ -O2 -std=c++17 a.cpp b.cpp -o app && ./app < input.txt
  javac Main.java && java Main arg1               java Main.java                tsc app.ts
  sqlite3 app.db "SELECT ..."       sqlite3 app.db < schema.sql   (database file is saved)
  run [file] [--watch]    nodemon app.js    watch <cmd>    → re-run on every save (Ctrl+S)

Program input
  While a program runs, type its input here: Enter sends a line, Ctrl+D ends input (EOF),
  Ctrl+C stops it. Pasting several lines sends them all. Works for input()/cin/scanf/gets/
  Scanner/prompt()/readline/io.read/fgets(STDIN)/readline() (Bash collects input before running).
  Or feed a file:  python app.py < input.txt      echo "3 4" | ./app

Shell features
  a && b    a || b    a ; b    a | b    cmd < in.txt    cmd > out.txt    cmd >> log.txt    2> err.txt   2>&1
  cd  ls [-l]  pwd  mkdir -p  touch  rm [-r]  mv  cp  cat  echo  head  tail  wc  grep  sort  uniq  which  history
  mv old.py new.ts renames (open tabs follow) · in the Explorer: F2 or the pencil button renames
  Ctrl+C stop · Ctrl+L clear · ↑/↓ history

Packages
  pip install x | -r requirements.txt | uninstall | list        (python -m pip ... also works)
  npm i x[@ver] | uninstall | ls | init -y | run <script> | start | test     (also yarn / pnpm)
  install.packages("x")   curl -o include/x.hpp <url>   wget -O lib/x.lua <url>
  Automatic: Python imports → PyPI · JS imports → esm.sh (package.json versions) · R library(x)
             C/C++ include/ lib/ vendor/ on the include path · Java lib/*.jar on the classpath

Not possible in a browser tab
  Web servers (uvicorn --reload, flask run, manage.py runserver, vite, next dev, express listen):
  a tab cannot open network ports. gem/composer/luarocks/mvn: those registries block browser
  downloads — put the library files in your workspace instead. cargo/go: toolchains too large.`;
