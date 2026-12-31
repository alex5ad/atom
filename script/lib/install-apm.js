'use strict';

const childProcess = require('child_process');
const fs = require('fs');
const path = require('path');

const CONFIG = require('../config');

function patchBundledNodeGyp() {
  // node-gyp v5 (bundled in apm's npm) crashes on Node 20+ because
  // process.config is frozen. Clone before mutation.
  const candidates = [
    path.join(CONFIG.apmRootPath, 'node_modules', 'atom-package-manager', 'node_modules', 'npm', 'node_modules', 'node-gyp', 'lib', 'configure.js'),
    path.join(CONFIG.apmRootPath, 'node_modules', 'npm', 'node_modules', 'node-gyp', 'lib', 'configure.js')
  ];
  for (const p of candidates) {
    if (!fs.existsSync(p)) continue;
    let c = fs.readFileSync(p, 'utf8');
    if (c.includes('process.config)')) {
      // no-op marker check below
    }
    if (!c.includes('/* atom-patched */')) {
      c = c.replace(
        "function createConfigFile (version, dir, targetName, argv, runtime) {",
        "function createConfigFile (version, dir, targetName, argv, runtime) {\n  /* atom-patched */"
      );
      // common node-gyp v5 pattern
      c = c.replace(
        "  var config = process.config\n",
        "  var config = JSON.parse(JSON.stringify(process.config))\n"
      );
      c = c.replace(
        "  let config = process.config\n",
        "  let config = JSON.parse(JSON.stringify(process.config))\n"
      );
      // another pattern
      c = c.replace(
        "  var config = process.config;\n",
        "  var config = JSON.parse(JSON.stringify(process.config));\n"
      );
      fs.writeFileSync(p, c);
      console.log(`Patched bundled node-gyp: ${p}`);
    }
  }
}

module.exports = function(ci) {
  if (ci) {
    // Tell apm not to dedupe its own dependencies during its
    // postinstall script. (Deduping during `npm ci` runs is broken.)
    process.env.NO_APM_DEDUPE = 'true';
  }
  console.log('Installing apm');
  const npmBin = CONFIG.getLocalNpmBinPath();
  const common = { env: process.env, cwd: CONFIG.apmRootPath, stdio: 'inherit' };
  const installArgs = ['--global-style', '--loglevel=error', '--ignore-scripts', ci ? 'ci' : 'install'];
  childProcess.execFileSync(npmBin, installArgs, common);

  patchBundledNodeGyp();

  // Rebuild native deps (oniguruma etc.) with patched node-gyp.
  const rebuildArgs = ['--global-style', '--loglevel=error', 'rebuild'];
  childProcess.execFileSync(npmBin, rebuildArgs, common);

  // Run apm's own postinstall if present (but NO_APM_DEDUPE is set in CI).
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(CONFIG.apmRootPath, 'package.json'), 'utf8'));
    if (pkg.scripts && pkg.scripts.postinstall) {
      childProcess.execFileSync(npmBin, ['run', 'postinstall'], common);
    }
  } catch (e) {
    console.warn('apm postinstall skipped/failed:', e.message);
  }
};
