'use strict';

// The apm-installed tree can contain nan 2.14.0 copies (keytar@4.13.0 pins
// one, and other deps may hoist it). nan 2.14's headers call V8 APIs removed
// in Electron 29 (AccessorSignature, ArrayBuffer::GetContents), so those
// modules cannot compile. Swap every nested nan copy with the repo's modern
// nan 2.30.0 before electron-rebuild.
const fs = require('fs');
const path = require('path');

const ROOT_NAN = path.resolve(__dirname, '..', '..', 'node_modules', 'nan');

module.exports = function upgradeNanTree(root) {
  if (!fs.existsSync(ROOT_NAN)) return 0;
  const nm = path.join(path.resolve(root), 'node_modules');
  if (!fs.existsSync(nm)) return 0;
  let count = 0;
  const walk = (dir, depth) => {
    if (depth > 8) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
    catch (e) { return; }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.name === 'node_modules') { walk(full, depth + 1); continue; }
      if (entry.name === 'nan') {
        if (path.resolve(full) !== path.resolve(ROOT_NAN)) {
          fs.rmSync(full, { recursive: true, force: true });
          fs.cpSync(ROOT_NAN, full, { recursive: true });
          count++;
          console.log('patch-nan: upgraded', full);
        }
        continue;
      }
      walk(full, depth + 1);
    }
  };
  walk(nm, 0);
  return count;
};
