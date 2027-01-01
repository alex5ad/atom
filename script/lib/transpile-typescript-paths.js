'use strict';

// The intermediate app keeps .ts sources and the snapshot generator uses
// plain Node resolution (.js/.json only), so give every .ts file without an
// existing .js sibling a transpiled .js counterpart. The app runtime can keep
// using its sucrase-based .ts pipeline; these copies just make static
// resolution (snapshot generation, electron-link) work.
const fs = require('fs');
const glob = require('glob');
const path = require('path');

const CONFIG = require('../config');
const typescript = require('../../src/typescript');

module.exports = function() {
  console.log(`Transpiling TypeScript paths in ${CONFIG.intermediateAppPath}`);
  const files = glob.sync(path.join(CONFIG.intermediateAppPath, '**', '*.{ts,tsx}'), {
    nodir: true
  });
  let count = 0;
  for (const file of files) {
    if (file.endsWith('.d.ts')) continue;
    if (/[\\/]spec[\\/]/.test(file) || /\.(test|spec)\.tsx?$/.test(file)) continue;
    const jsPath = file.replace(/\.tsx?$/, '.js');
    if (fs.existsSync(jsPath)) continue;
    let source;
    try {
      source = fs.readFileSync(file, 'utf8');
      fs.writeFileSync(jsPath, typescript.compile(source, file));
      count++;
    } catch (e) {
      console.warn('Failed to transpile TypeScript file', file, e.message);
    }
  }
  console.log(`Transpiled ${count} TypeScript files`);
};
