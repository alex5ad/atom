'use strict';

// libgit2 bundles an old zlib whose zutil.h defines fdopen() to NULL when it
// doesn't detect it. Modern macOS SDKs provide fdopen, so the macro breaks
// the SDK's own stdio.h declaration. Replace the macro with a comment.
const fs = require('fs');
const path = require('path');

const MARKER = '#        define fdopen(fd,mode) NULL /* No fdopen() */';

module.exports = function patchZlibFdopen(root) {
  const modules = path.join(path.resolve(root), 'node_modules');
  if (!fs.existsSync(modules)) return 0;
  let count = 0;
  const walk = dir => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
    catch (e) { return; }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name === 'zutil.h') {
        let c;
        try { c = fs.readFileSync(full, 'utf8'); } catch (e) { continue; }
        if (c.includes(MARKER)) {
          fs.writeFileSync(full, c.replace(MARKER, '/* fdopen provided by modern SDK */'));
          count++;
          console.log('patched zlib fdopen:', full);
        }
      }
    }
  };
  walk(modules);
  return count;
};
