// Interactive standard input shared by the runtime workers (loaded with importScripts() in classic
// workers and import() in module workers; it only defines self.LocalCodeStdin).
//
// The page hands every worker a SharedArrayBuffer: Int32 [state, length] followed by line bytes.
// When a program reads past the input it already has, the worker posts {type:'stdin-request'} and
// blocks in Atomics.wait() until the user presses Enter in the terminal (state 1) or ends input
// with Ctrl+D / Stop (state 2 = EOF). Blocking a worker thread is fine: the page stays responsive.
self.LocalCodeStdin = (() => {
  const IDLE = 0;
  const DATA = 1;
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  /** Ask the page for one more line. Returns its bytes (with "\n") or null at end of input. */
  function requestLine(sab, beforeWait) {
    const ctl = new Int32Array(sab, 0, 2);
    const data = new Uint8Array(sab, 8);
    if (beforeWait) beforeWait();
    Atomics.store(ctl, 0, IDLE);
    self.postMessage({ type: 'stdin-request' });
    Atomics.wait(ctl, 0, IDLE);
    if (Atomics.load(ctl, 0) !== DATA) return null;
    return data.slice(0, ctl[1]);
  }

  /**
   * A reader over `initial` (piped/redirected input). With a SharedArrayBuffer it then asks the
   * user for more lines; without one, the end of `initial` is the end of input.
   */
  function createReader({ initial = '', sab = null, beforeWait = null } = {}) {
    let buf = enc.encode(initial || '');
    let pos = 0;
    let eof = false;
    const fill = () => {
      if (pos < buf.length) return true;
      if (eof || !sab) return false;
      const line = requestLine(sab, beforeWait);
      if (!line) {
        eof = true;
        return false;
      }
      buf = line;
      pos = 0;
      return true;
    };
    const join = (parts) => {
      if (parts.length === 1) return dec.decode(parts[0]);
      const total = parts.reduce((n, p) => n + p.length, 0);
      const all = new Uint8Array(total);
      let o = 0;
      for (const p of parts) {
        all.set(p, o);
        o += p.length;
      }
      return dec.decode(all);
    };
    return {
      interactive: !!sab,
      /** Up to `max` bytes, or null at end of input. */
      read(max) {
        if (!fill()) return null;
        const n = Math.min(max, buf.length - pos);
        const out = buf.subarray(pos, pos + n);
        pos += n;
        return out;
      },
      /** One byte (0-255), or null at end of input. */
      readByte() {
        if (!fill()) return null;
        return buf[pos++];
      },
      /** Next line without its newline, or null at end of input. */
      readLine() {
        const parts = [];
        while (fill()) {
          const nl = buf.indexOf(10, pos);
          if (nl >= 0) {
            parts.push(buf.subarray(pos, nl));
            pos = nl + 1;
            return join(parts).replace(/\r$/, '');
          }
          parts.push(buf.slice(pos));
          pos = buf.length;
        }
        return parts.length ? join(parts) : null;
      },
      /** Everything until end of input (the user ends interactive input with Ctrl+D). */
      readAll() {
        const parts = [];
        while (fill()) {
          parts.push(buf.slice(pos));
          pos = buf.length;
        }
        return parts.length ? join(parts) : '';
      },
    };
  }

  return { createReader };
})();
