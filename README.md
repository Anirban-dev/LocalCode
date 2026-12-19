# Wasm Code Studio (Multi-Language Client-Side Web IDE)

A 100% client-side, zero-backend web IDE built with **Next.js (`output: 'export'`)**, **Monaco Editor (VS Code core)**, and **WebAssembly / JS Sandbox Runtimes**.

## Supported In-Browser Runtimes (15 Executable Languages + Live Previews)
- **JavaScript / TypeScript** (`.js`, `.mjs`, `.ts`, `.tsx`, `.jsx`) — TypeScript 6 compiler + isolated Web Worker, npm imports via esm.sh
- **Python 3.14** (`.py`) — CPython 3.14 WebAssembly via Pyodide
- **C / C++** (`.c`, `.cpp`, `.cc`, `.h`) — Real LLVM/Clang 22 compiler in WebAssembly (YoWASP), `-O2`, full STL, runs as native Wasm
- **Java** (`.java`) — OpenJDK 21 WebAssembly JVM via CheerpJ 5.0
- **Ruby 4.0** (`.rb`) — CRuby 4.0 WASI (`@ruby/4.0-wasm-wasi`)
- **PHP 8.4** (`.php`) — PHP WebAssembly (`php-wasm`)
- **R** (`.r`, `.R`) — Statistical R WebAssembly (`webr`)
- **Lua 5.4** (`.lua`) — Lua VM in WebAssembly (`wasmoon`)
- **SQL / SQLite 3** (`.sql`) — SQLite WebAssembly (`sql.js`) with tabular output
- **WebAssembly Text** (`.wat`) — WABT assembler + native `WebAssembly.instantiate`
- **Clojure / ClojureScript** (`.clj`, `.cljs`) — Scittle SCI interpreter
- **Scheme / Lisp** (`.scm`, `.ss`, `.lisp`) — BiwaScheme R7RS interpreter
- **Prolog** (`.pl`, `.pro`) — Tau Prolog ISO solver
- **Bash / POSIX Shell** (`.sh`, `.bash`) — `just-bash` virtual shell + in-memory filesystem
- **HTML / SVG / Markdown** — Live sandboxed iframe & document preview

## Keyboard Shortcuts (VS Code style)

| Shortcut | Action |
| --- | --- |
| `Ctrl+K Ctrl+O` (or `Ctrl+K O`) | Open folder |
| `Ctrl+O` | Open file |
| `Ctrl+S` | Save |
| `F5` / `Ctrl+Enter` | Run active file |
| `Shift+F5` | Stop |
| `F2` (Explorer) | Rename file or folder (also the pencil button; changing the extension changes the language) |
| `Delete` (Explorer) | Delete file or folder |

**Program input** is typed straight into the terminal while the program runs, just like a local terminal: `input()`, `cin`/`scanf`, `gets`, `Scanner`, `prompt()`/`readline`, `io.read`, `fgets(STDIN)` and R's `readline()` all wait for you. Enter sends a line, Ctrl+D ends the input (EOF), Ctrl+C stops the program, and pasting several lines sends them all. Bash scripts collect their input first, then run. You can also feed a file: `python app.py < input.txt`.

## Libraries & the Built-in Terminal

The **Terminal** tab has a command prompt (type `help`). Nothing is installed on your PC — packages are fetched into the browser and cached.

| Language | Install command | Automatic (no command) |
| --- | --- | --- |
| Python | `pip install requests`, `pip install -r requirements.txt`, `pip list`, `pip uninstall x` | Missing imports install from PyPI; `requirements.txt` is installed before each run |
| JS / TS | `npm i lodash@4` (also `yarn add`, `pnpm add`) — writes `package.json` | Bare imports and `require()` load from esm.sh, pinned to `package.json`; `./local` imports work |
| R | `install.packages("dplyr")` | `library(x)`, `require(x)`, `x::` install missing packages |
| C / C++ | `curl -o include/nlohmann/json.hpp <url>` | `include/`, `lib/`, `vendor/`, `third_party/` are on the include path |
| Lua | `wget -O lib/json.lua <url>` | `require("a.b")` loads `a/b.lua` from the workspace |
| Ruby | — (RubyGems blocks browser downloads) | `require` / `require_relative` load workspace files; `lib/` is on `$LOAD_PATH` |
| Java | — (Maven Central blocks browser downloads) | Every `.jar` in the workspace is on the classpath |

Only pure-Python wheels / Pyodide builds, esm.sh-compatible npm packages and WebAssembly R builds can run. Downloads need a CORS-enabled host — GitHub files work via `https://cdn.jsdelivr.net/gh/<user>/<repo>@<tag>/<path>`.

### Shell commands

The terminal is a small POSIX-style shell: arguments, stdin, exit codes, `&&` `||` `;`, pipes `|` and redirects `<` `>` `>>` `2>` `2>&1` all work, and `cd` keeps a working directory.

| Language | Commands |
| --- | --- |
| Python | `python app.py a b` (`sys.argv`, `sys.exit(n)`), `python -c "..."`, `python -m module`, `python -m pytest` / `pytest`, `echo 1 2 \| python app.py` |
| JS / TS | `node app.js` (`process.argv`, `process.exit`), `node -e` / `-p`, `tsx` / `ts-node` / `deno run` / `bun run file.ts`, `tsc app.ts [--outDir d]`, `npm init -y`, `npm run <script>` / `npm start` / `npm test` (with pre/post scripts) |
| C / C++ | `g++ -O2 -std=c++17 a.cpp b.cpp -o app && ./app < input.txt` (also `gcc`, `clang`, `clang++`, `make` for a single program) |
| Java | `javac Main.java && java Main args`, `java Main.java` |
| Others | `ruby -e`, `php -r`, `lua -e`, `Rscript -e`, `bash -c`, `sqlite3 app.db "SELECT ..."` (the database file is saved) |
| Files | `ls`, `cd`, `pwd`, `mkdir -p`, `touch`, `rm`, `cp`, `mv`, `cat`, `echo`, `head`, `tail`, `wc`, `grep`, `sort`, `uniq`, `curl` / `wget` |

**Watch / reload:** `node --watch app.js`, `python app.py --reload`, `nodemon app.js` and `watch <cmd>` run the command again each time you save (Ctrl+S). Stop with Ctrl+C or Shift+F5.

**Not possible in a browser tab:** web servers (`uvicorn`, `flask run`, `manage.py runserver`, `vite`, `next dev`), because a tab cannot open a port. The terminal explains this and suggests using the framework's test client or the Live Preview tab. Also not possible: `gem`, `composer`, `luarocks`, `mvn` (those registries block browser downloads) and `cargo`/`go` (their toolchains are too large to run in the browser).

## Quick Start

Always serve over `http://localhost` (not `file://`) so Web Workers and the File System Access API work properly:

```bash
npm install
npm run dev
```

Open **http://localhost:3000** in **Chrome or Edge** (or drag and drop any folder from your PC straight onto the IDE window).

## Build Static Bundle (`./out`)

```bash
npm run build
```
