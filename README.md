# Wasm Code Studio (Multi-Language Client-Side Web IDE)

A 100% client-side, zero-backend web IDE built with **Next.js (`output: 'export'`)**, **Monaco Editor (VS Code core)**, and **WebAssembly / JS Sandbox Runtimes**.

## Supported In-Browser Runtimes (15 Executable Languages + Live Previews)
- **JavaScript / TypeScript** (`.js`, `.ts`, `.tsx`, `.jsx`) — TypeScript 6 compiler + isolated Web Worker
- **Python 3.14** (`.py`) — CPython 3.14 WebAssembly via Pyodide
- **C / C++** (`.c`, `.cpp`, `.cc`, `.h`) — In-browser C++ interpreter via JSCPP
- **Java** (`.java`) — OpenJDK WebAssembly JVM via CheerpJ 3.0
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
