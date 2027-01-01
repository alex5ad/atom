'use strict';

// keytar@4.13.0 (pulled in by the `github` dependency) pins nan@2.14.0.
// nan 2.14's headers call V8 APIs removed in Electron 29
// (v8::ObjectTemplate::SetAccessor's AccessorSignature and
// ArrayBuffer::GetContents), so keytar cannot compile against Electron 29
// headers as-is. The root dependency tree already ships a modern nan
// (^2.30.0); swap it into every keytar copy before electron-rebuild.
const fs = require('fs');
const path = require('path');

const ROOT_NAN = path.resolve(__dirname, '..', '..', 'node_modules', 'nan');

function replaceNan(keytarDir) {
  const target = path.join(keytarDir, 'node_modules', 'nan');
  if (!fs.existsSync(target)) return false;
  if (!fs.existsSync(ROOT_NAN)) return false;
  fs.rmSync(target, { recursive: true, force: true });
  fs.cpSync(ROOT_NAN, target, { recursive: true });
  return true;
}

function findKeytarDirs(root) {
  const found = [];
  const rootAbs = path.resolve(root);
  const nm = path.join(rootAbs, 'node_modules');
  if (!fs.existsSync(nm)) return found;

  const visit = (dir, depth) => {
    if (depth > 6) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.name === 'keytar') {
        if (fs.existsSync(path.join(full, 'package.json'))) found.push(full);
        continue;
      }
      if (entry.name === 'node_modules') visit(full, depth + 1);
    }
  };

  // Scan node_modules and its nested scopes for keytar.
  visit(nm, 0);
  return found;
}

module.exports = function patchKeytar(root) {
  if (!fs.existsSync(ROOT_NAN)) {
    console.warn('patch-keytar: root nan not found at ' + ROOT_NAN);
    return 0;
  }
  const dirs = findKeytarDirs(root);
  let count = 0;
  for (const keytarDir of dirs) {
    if (replaceNan(keytarDir)) {
      count++;
      console.log('patch-keytar: swapped nan -> ' + path.basename(ROOT_NAN) +
        ' in ' + keytarDir);
    }
  }
  return count;
};