// C / C++ compiler worker: real LLVM/Clang 22 + wasm-ld compiled to WebAssembly (YoWASP).
// Compiles workspace sources to a WASI binary. Execution happens in wasi.worker.js so that
// "Stop" can kill a runaway program without throwing away the (large) compiler.
const CLANG_URL = 'https://cdn.jsdelivr.net/npm/@yowasp/clang@22.0.0-git20695-13/gen/bundle.js';

let clangPromise = null;
let stubObject = null; // precompiled C++ exception stubs (built once per session)
const binaryCache = new Map(); // key -> Uint8Array (LRU, small)
const MAX_CACHE = 8;

const SOURCE_EXT = /\.(c|cc|cpp|cxx|c\+\+)$/i;
const HEADER_EXT = /\.(h|hh|hpp|hxx|inl|ipp|tpp)$/i;
const HAS_MAIN = /\b(int|void|auto)\s+main\s*\(/;

// Competitive-programming style umbrella header (libc++ has no <bits/stdc++.h>).
const STDCXX_UMBRELLA = `#pragma once
#include <cassert>
#include <cctype>
#include <cerrno>
#include <cfloat>
#include <climits>
#include <cmath>
#include <cstdarg>
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include <algorithm>
#include <array>
#include <bitset>
#include <chrono>
#include <complex>
#include <deque>
#include <functional>
#include <iomanip>
#include <iostream>
#include <istream>
#include <iterator>
#include <limits>
#include <list>
#include <map>
#include <memory>
#include <numeric>
#include <optional>
#include <ostream>
#include <queue>
#include <random>
#include <ratio>
#include <set>
#include <sstream>
#include <stack>
#include <string>
#include <string_view>
#include <tuple>
#include <type_traits>
#include <unordered_map>
#include <unordered_set>
#include <utility>
#include <valarray>
#include <variant>
#include <vector>
#if __cplusplus >= 202002L
#include <bit>
#include <compare>
#include <concepts>
#include <numbers>
#include <ranges>
#include <span>
#endif
`;

// The bundled libc++abi is built without exception support. These weak stubs let code that
// merely *contains* throw/try link; an exception that is actually thrown aborts with a message.
const EH_STUBS = `#include <cstdio>
#include <cstdlib>
extern "C" {
__attribute__((weak)) void *__cxa_allocate_exception(unsigned long size) { return std::malloc(size ? size : 1); }
__attribute__((weak)) void __cxa_free_exception(void *p) { std::free(p); }
__attribute__((weak, noreturn)) void __cxa_throw(void *, void *, void (*)(void *)) {
  std::fflush(stdout);
  std::fputs("terminate called after throwing an exception\\n(C++ exceptions are not supported by the WebAssembly libc++ build; the program was aborted)\\n", stderr);
  std::abort();
}
__attribute__((weak, noreturn)) void __cxa_rethrow() { __cxa_throw(nullptr, nullptr, nullptr); }
__attribute__((weak)) void *__cxa_begin_catch(void *p) { return p; }
__attribute__((weak)) void __cxa_end_catch() {}
}
`;

const COMMON_FLAGS = [
  '-O2',
  '-D_WASI_EMULATED_SIGNAL',
  '-D_WASI_EMULATED_PROCESS_CLOCKS',
  '-D_WASI_EMULATED_GETPID',
  '-D_WASI_EMULATED_MMAN',
];
const LINK_FLAGS = [
  '-lwasi-emulated-signal',
  '-lwasi-emulated-process-clocks',
  '-lwasi-emulated-getpid',
  '-lwasi-emulated-mman',
  '-Wl,-z,stack-size=8388608', // 8 MB stack for deep recursion
];

function status(message) {
  self.postMessage({ type: 'status', message });
}

function fnv1a(parts) {
  let h = 0x811c9dc5;
  for (const s of parts) {
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    h ^= 0xff;
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function getClang() {
  if (!clangPromise) {
    clangPromise = import(CLANG_URL).catch((err) => {
      clangPromise = null;
      throw err;
    });
  }
  return clangPromise;
}

function dirOf(path) {
  const i = path.lastIndexOf('/');
  return i < 0 ? '' : path.slice(0, i);
}

// Build the nested virtual filesystem tree YoWASP expects.
function toTree(files) {
  const root = {};
  for (const [path, content] of files) {
    const parts = path.split('/').filter(Boolean);
    let node = root;
    for (let i = 0; i < parts.length - 1; i += 1) {
      node = node[parts[i]] = node[parts[i]] || {};
    }
    node[parts[parts.length - 1]] = content;
  }
  return root;
}

async function runClangCaptured(runClang, args, files, progress) {
  let diag = '';
  const dec = new TextDecoder();
  const sink = (bytes) => {
    if (bytes) diag += dec.decode(bytes, { stream: true });
  };
  try {
    const out = await runClang(args, files, {
      stdout: sink,
      stderr: sink,
      decodeASCII: false,
      fetchProgress: progress,
    });
    return { ok: true, files: out, diag };
  } catch (err) {
    if (err && typeof err.code === 'number') return { ok: false, diag, code: err.code };
    throw err;
  }
}

self.onmessage = async (event) => {
  const { entry, files = [], isCpp, units: explicitUnits, userFlags = [] } = event.data;
  const start = performance.now();
  const result = (extra) =>
    self.postMessage({
      type: 'result',
      runtimeLabel: 'Clang 22 → WebAssembly (WASI)',
      durationMs: Math.round(performance.now() - start),
      ...extra,
    });

  try {
    if (HEADER_EXT.test(entry)) {
      result({ ok: false, diagnostics: 'Header files cannot be run directly. Open the .c/.cpp file that defines main().\n' });
      return;
    }

    // Choose translation units: the active file + other sources in its directory without main().
    const entryDir = dirOf(entry);
    const sourceMap = new Map(files.map((f) => [f.path, f.content]));
    let units = [entry];
    if (Array.isArray(explicitUnits) && explicitUnits.length) {
      // `g++ a.cpp b.cpp -o app`: exactly the files given on the command line.
      units = explicitUnits;
    } else {
      for (const f of files) {
        if (f.path === entry || !SOURCE_EXT.test(f.path) || dirOf(f.path) !== entryDir) continue;
        if (HAS_MAIN.test(f.content)) continue;
        // Mixing C and C++ is fine (clang++ compiles .c as C++, clang compiles .cpp as C++ by extension).
        units.push(f.path);
      }
    }

    // User flags (-O0, -std=c++17, -DDEBUG, -Wall, ...) override the defaults.
    const safeUserFlags = userFlags.filter((f) => /^-(std=|O[0-3sz]?$|D|U|W|I|f|g\d?$|pedantic|march=|m)/.test(f));
    const hasStd = safeUserFlags.some((f) => f.startsWith('-std='));
    const hasOpt = safeUserFlags.some((f) => /^-O/.test(f));
    const flags = [
      ...(hasStd ? [] : [isCpp ? '-std=gnu++20' : '-std=gnu17']),
      ...COMMON_FLAGS.filter((f) => !(hasOpt && /^-O/.test(f))),
      ...safeUserFlags,
      '-isystem',
      '__localcode_include',
      ...(entryDir ? ['-I', entryDir] : []),
      // Header-only libraries dropped into the workspace (e.g. via `curl -o include/x.hpp ...`).
      ...['.', 'include', 'lib', 'vendor', 'third_party', 'external', 'deps']
        .filter((d) => d === '.' || files.some((f) => f.path.startsWith(`${d}/`)))
        .flatMap((d) => ['-I', d]),
    ];
    const key = fnv1a([isCpp ? 'c++' : 'c', ...flags, ...units.flatMap((u) => [u, sourceMap.get(u) || '']), ...files.filter((f) => HEADER_EXT.test(f.path)).flatMap((f) => [f.path, f.content])]);

    const cached = binaryCache.get(key);
    if (cached) {
      binaryCache.delete(key);
      binaryCache.set(key, cached);
      status('Source unchanged — reusing compiled WebAssembly binary.');
      result({ ok: true, wasm: cached, cached: true, diagnostics: '' });
      return;
    }

    let lastPct = -1;
    const progress = ({ totalLength, doneLength }) => {
      const pct = Math.floor((100 * doneLength) / (totalLength || 1) / 10) * 10;
      if (pct !== lastPct) {
        lastPct = pct;
        status(`Downloading Clang/LLVM toolchain (~25 MB, cached after first use): ${pct}%`);
      }
    };

    const loadStart = performance.now();
    const { runClang } = await getClang();
    if (!stubObject && isCpp) {
      status('Preparing C++ runtime support...');
    }

    const vfs = [...files.map((f) => [f.path, f.content]), ['__localcode_include/bits/stdc++.h', STDCXX_UMBRELLA]];

    if (isCpp && !stubObject) {
      const r = await runClangCaptured(
        runClang,
        ['clang++', '-O2', '-c', '__localcode_eh.cpp', '-o', '__localcode_eh.o'],
        { '__localcode_eh.cpp': EH_STUBS },
        progress
      );
      if (!r.ok) throw new Error(`Failed to build runtime stubs:\n${r.diag}`);
      stubObject = r.files['__localcode_eh.o'];
    }
    if (performance.now() - loadStart > 1500) status('Toolchain ready.');

    status(`Compiling ${units.length} translation unit${units.length > 1 ? 's' : ''} with Clang -O2...`);
    if (isCpp) vfs.push(['__localcode_eh.o', stubObject]);
    const args = [
      isCpp ? 'clang++' : 'clang',
      ...flags,
      ...units,
      ...(isCpp ? ['__localcode_eh.o'] : []),
      ...LINK_FLAGS,
      ...(isCpp ? [] : ['-lm']),
      '-o',
      '__localcode_a.out',
    ];
    const compiled = await runClangCaptured(runClang, args, toTree(vfs), progress);
    const diagnostics = compiled.diag.replace(/__localcode_include\//g, '');
    if (!compiled.ok) {
      result({ ok: false, diagnostics: diagnostics || `clang exited with status ${compiled.code}\n` });
      return;
    }
    const wasm = compiled.files['__localcode_a.out'];
    if (binaryCache.size >= MAX_CACHE) binaryCache.delete(binaryCache.keys().next().value);
    binaryCache.set(key, wasm);
    result({ ok: true, wasm, cached: false, diagnostics });
  } catch (err) {
    result({ ok: false, diagnostics: `${err instanceof Error ? err.message : String(err)}\n` });
  }
};
