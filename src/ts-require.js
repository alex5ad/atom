'use strict';

// Source checkouts and spec runs load .ts files directly. Packaged builds
// include transpiled .js siblings, so this hook is normally unused there.
const fs = require('fs');

let compileTypeScript = null;

function install() {
  if (require.extensions['.ts']) return;
  require.extensions['.ts'] = function(tsModule, filename) {
    if (compileTypeScript == null) {
      compileTypeScript = require('./typescript').compile;
    }
    const source = fs.readFileSync(filename, 'utf8');
    tsModule._compile(compileTypeScript(source, filename), filename);
  };
}

install();

module.exports = { install };