// Proof-of-concept loader for atom-text-scan WASM.
// Not wired into the editor runtime yet; use behind a feature flag after benchmarking.

const fs = require('fs');
const path = require('path');

let wasm = null;

async function load() {
  if (wasm) return wasm;
  const wasmPath = path.join(__dirname, 'target', 'wasm32-unknown-unknown', 'release', 'atom_text_scan.wasm');
  const bytes = fs.readFileSync(wasmPath);
  const mod = await WebAssembly.instantiate(bytes, {});
  wasm = mod.instance.exports;
  return wasm;
}

function countLineFeedsJS(text) {
  let count = 0;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) count++;
  return count;
}

module.exports = { load, countLineFeedsJS };
