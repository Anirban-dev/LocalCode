// Minimal, fast WASI preview1 runner for binaries produced by cpp.worker.js.
// Streams stdout/stderr in batches, reads stdin (piped, then typed in the terminal), and can be
// terminated by the UI.
importScripts('./stdin.js');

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
  const write = (level, text) => {
    if (cut || !text) return;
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
  return { write, flush };
}

class ProcExit {
  constructor(code) {
    this.code = code;
  }
}

const ERRNO = { SUCCESS: 0, BADF: 8, INVAL: 28, NOSYS: 52, SPIPE: 70 };

self.onmessage = async (event) => {
  const { wasm, stdin = '', stdinSab = null, args = ['main'] } = event.data;
  const start = performance.now();
  const stream = createStream();
  const enc = new TextEncoder();
  const decoders = { 1: new TextDecoder(), 2: new TextDecoder() };
  const reader = self.LocalCodeStdin.createReader({ initial: stdin, sab: stdinSab, beforeWait: () => stream.flush() });
  let memory;
  const view = () => new DataView(memory.buffer);
  const argBytes = args.map((a) => enc.encode(`${a}\0`));
  const envBytes = ['HOME=/', 'PWD=/', 'LANG=C.UTF-8'].map((e) => enc.encode(`${e}\0`));

  const writeStrings = (list, ptrs, buf) => {
    const v = view();
    const mem = new Uint8Array(memory.buffer);
    let offset = buf;
    list.forEach((bytes, i) => {
      v.setUint32(ptrs + i * 4, offset, true);
      mem.set(bytes, offset);
      offset += bytes.length;
    });
    return ERRNO.SUCCESS;
  };

  const wasi = {
    args_sizes_get(countPtr, sizePtr) {
      const v = view();
      v.setUint32(countPtr, argBytes.length, true);
      v.setUint32(sizePtr, argBytes.reduce((n, b) => n + b.length, 0), true);
      return ERRNO.SUCCESS;
    },
    args_get: (ptrs, buf) => writeStrings(argBytes, ptrs, buf),
    environ_sizes_get(countPtr, sizePtr) {
      const v = view();
      v.setUint32(countPtr, envBytes.length, true);
      v.setUint32(sizePtr, envBytes.reduce((n, b) => n + b.length, 0), true);
      return ERRNO.SUCCESS;
    },
    environ_get: (ptrs, buf) => writeStrings(envBytes, ptrs, buf),
    clock_res_get(_id, resPtr) {
      view().setBigUint64(resPtr, 1000n, true);
      return ERRNO.SUCCESS;
    },
    clock_time_get(id, _precision, timePtr) {
      const ns =
        id === 0
          ? BigInt(Date.now()) * 1000000n
          : BigInt(Math.round((performance.now() - start) * 1e6));
      view().setBigUint64(timePtr, ns, true);
      return ERRNO.SUCCESS;
    },
    fd_write(fd, iovs, iovsLen, nwrittenPtr) {
      if (fd !== 1 && fd !== 2) return ERRNO.BADF;
      const v = view();
      let written = 0;
      let text = '';
      for (let i = 0; i < iovsLen; i += 1) {
        const ptr = v.getUint32(iovs + i * 8, true);
        const len = v.getUint32(iovs + i * 8 + 4, true);
        // Copy: TextDecoder cannot read from a view over a growable/shared buffer in all browsers.
        text += decoders[fd].decode(new Uint8Array(memory.buffer, ptr, len).slice(), { stream: true });
        written += len;
      }
      stream.write(fd === 1 ? 'stdout' : 'stderr', text);
      v.setUint32(nwrittenPtr, written, true);
      return ERRNO.SUCCESS;
    },
    fd_read(fd, iovs, iovsLen, nreadPtr) {
      if (fd !== 0) return ERRNO.BADF;
      const v = view();
      let read = 0;
      // Fill the first iovec only: a read returns what is available (one typed line) like a tty.
      for (let i = 0; i < iovsLen; i += 1) {
        const ptr = v.getUint32(iovs + i * 8, true);
        const len = v.getUint32(iovs + i * 8 + 4, true);
        if (!len) continue;
        const chunk = reader.read(len);
        if (chunk) {
          new Uint8Array(memory.buffer).set(chunk, ptr);
          read += chunk.length;
        }
        break;
      }
      v.setUint32(nreadPtr, read, true);
      return ERRNO.SUCCESS;
    },
    fd_fdstat_get(fd, statPtr) {
      if (fd > 2) return ERRNO.BADF;
      const v = view();
      v.setUint8(statPtr, 2); // character device
      v.setUint16(statPtr + 2, 0, true);
      v.setBigUint64(statPtr + 8, 0xffffffffn, true);
      v.setBigUint64(statPtr + 16, 0xffffffffn, true);
      return ERRNO.SUCCESS;
    },
    fd_fdstat_set_flags: () => ERRNO.SUCCESS,
    fd_filestat_get: (fd) => (fd > 2 ? ERRNO.BADF : ERRNO.NOSYS),
    fd_prestat_get: () => ERRNO.BADF,
    fd_prestat_dir_name: () => ERRNO.BADF,
    fd_close: () => ERRNO.SUCCESS,
    fd_sync: () => ERRNO.SUCCESS,
    fd_seek: (fd) => (fd <= 2 ? ERRNO.SPIPE : ERRNO.BADF),
    path_open: () => ERRNO.NOSYS,
    random_get(ptr, len) {
      const target = new Uint8Array(memory.buffer, ptr, len);
      for (let off = 0; off < len; off += 65536) {
        crypto.getRandomValues(target.subarray(off, Math.min(len, off + 65536)));
      }
      return ERRNO.SUCCESS;
    },
    sched_yield: () => ERRNO.SUCCESS,
    proc_exit(code) {
      throw new ProcExit(code);
    },
    proc_raise(sig) {
      throw new ProcExit(128 + sig);
    },
  };

  let exitCode = 0;
  let ok = true;
  try {
    const module = wasm instanceof WebAssembly.Module ? wasm : await WebAssembly.compile(wasm);
    const imports = { wasi_snapshot_preview1: {} };
    for (const imp of WebAssembly.Module.imports(module)) {
      if (imp.kind !== 'function') continue;
      if (imp.module === 'wasi_snapshot_preview1') {
        imports.wasi_snapshot_preview1[imp.name] = wasi[imp.name] || (() => ERRNO.NOSYS);
      } else {
        imports[imp.module] = imports[imp.module] || {};
        imports[imp.module][imp.name] = () => {
          throw new Error(`Unresolved import ${imp.module}.${imp.name}`);
        };
      }
    }
    const instance = await WebAssembly.instantiate(module, imports);
    memory = instance.exports.memory;
    try {
      instance.exports._start();
    } catch (err) {
      if (err instanceof ProcExit) exitCode = err.code;
      else throw err;
    }
  } catch (err) {
    ok = false;
    exitCode = 134;
    const msg = err instanceof Error ? err.message : String(err);
    const hint = /call stack|stack overflow/i.test(msg)
      ? ' (stack overflow — recursion too deep)'
      : /unreachable/i.test(msg)
      ? ' (program aborted)'
      : /out of bounds/i.test(msg)
      ? ' (invalid memory access / segmentation fault)'
      : '';
    stream.write('stderr', `\nRuntime error: ${msg}${hint}\n`);
  }
  for (const fd of [1, 2]) {
    const rest = decoders[fd].decode();
    if (rest) stream.write(fd === 1 ? 'stdout' : 'stderr', rest);
  }
  stream.flush();
  self.postMessage({
    type: 'result',
    ok: ok && exitCode === 0,
    exitCode,
    runtimeLabel: 'Native WebAssembly (WASI)',
    durationMs: Math.round(performance.now() - start),
  });
};
