// @ts-check
// Optional WASM-accelerated text scan helpers.
// Uses WASM for Buffer/Uint8Array byte input when available; falls back to JS.

let wasmExports = null;
let loadAttempted = false;

function tryLoad() {
  if (loadAttempted) return wasmExports;
  loadAttempted = true;
  try {
    const fs = require('fs');
    const path = require('path');
    const wasmPath = path.join(
      __dirname,
      '..',
      'native',
      'wasm',
      'text-scan',
      'target',
      'wasm32-unknown-unknown',
      'release',
      'atom_text_scan.wasm'
    );
    if (!fs.existsSync(wasmPath)) return null;
    const bytes = fs.readFileSync(wasmPath);
    const mod = new WebAssembly.Module(bytes);
    const instance = new WebAssembly.Instance(mod, {});
    wasmExports = /** @type {any} */ (instance.exports);
  } catch (_) {
    wasmExports = null;
  }
  return wasmExports;
}

function countLineFeedsJS(text) {
  let count = 0;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) count++;
  }
  return count;
}

function nextLineBreakJS(text, start = 0) {
  for (let i = start; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 10 || c === 13) return i;
  }
  return -1;
}

function countLineFeeds(text) {
  if (typeof text === 'string') return countLineFeedsJS(text);
  const buf = asByteArray(text);
  const w = tryLoad();
  if (buf && w && typeof w.count_line_feeds === 'function' && w.memory) {
    return countLineFeedsWasm(w, buf);
  }
  if (buf) return countLineFeedsJS(Buffer.from(buf).toString('utf8'));
  return 0;
}

function nextLineBreak(text, start = 0) {
  if (typeof text === 'string') return nextLineBreakJS(text, start);
  const buf = asByteArray(text);
  const w = tryLoad();
  if (buf && w && typeof w.next_line_break === 'function' && w.memory) {
    return nextLineBreakWasm(w, buf, start);
  }
  if (buf) return nextLineBreakJS(Buffer.from(buf).toString('utf8'), start);
  return -1;
}

function asByteArray(value) {
  if (!value) return null;
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  return null;
}

function countLineFeedsWasm(w, buf) {
  const ptr = ensureMemory(w, buf.length);
  const mem = new Uint8Array(w.memory.buffer);
  mem.set(buf, ptr);
  return w.count_line_feeds(ptr, buf.length) >>> 0;
}

function nextLineBreakWasm(w, buf, start) {
  const ptr = ensureMemory(w, buf.length);
  const mem = new Uint8Array(w.memory.buffer);
  mem.set(buf, ptr);
  return w.next_line_break(ptr, buf.length, start) | 0;
}

// Bump allocator: simple, safe for single-threaded sync calls.
let heapOffset = 1024;
function ensureMemory(w, size) {
  const needed = heapOffset + size;
  const pageSize = 65536;
  const current = w.memory.buffer.byteLength;
  if (needed > current) {
    const pages = Math.ceil((needed - current) / pageSize);
    w.memory.grow(pages);
  }
  const ptr = heapOffset;
  heapOffset += size;
  // reset occasionally to avoid unbounded growth in long sessions
  if (heapOffset > 1024 * 1024) heapOffset = 1024;
  return ptr;
}

module.exports = {
  countLineFeeds,
  nextLineBreak,
  countLineFeedsJS,
  nextLineBreakJS,
  _tryLoad: tryLoad
};
