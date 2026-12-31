// @ts-check
// Optional WASM-accelerated text scan helpers.
// Falls back to JS when the WASM binary is not built/available.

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
    // sync instantiation is fine for a tiny module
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
  if (typeof text !== 'string') return 0;
  const w = tryLoad();
  if (!w || typeof w.count_line_feeds !== 'function' || typeof w.memory === 'undefined') {
    return countLineFeedsJS(text);
  }
  // Fallback to JS for now: UTF-16 JS strings need encoding for the byte-oriented WASM ABI.
  // The WASM path is ready for Buffer/Uint8Array inputs in the next integration step.
  return countLineFeedsJS(text);
}

function nextLineBreak(text, start = 0) {
  return nextLineBreakJS(text, start);
}

module.exports = {
  countLineFeeds,
  nextLineBreak,
  countLineFeedsJS,
  nextLineBreakJS,
  _tryLoad: tryLoad
};
