'use strict';

const childProcess = require('child_process');
const fs = require('fs');
const path = require('path');

const CONFIG = require('../config');

const NPM_CLI_CANDIDATES = [
  path.join(CONFIG.repositoryRootPath, 'script', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  path.join(CONFIG.apmRootPath, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  path.join(CONFIG.apmRootPath, 'node_modules', 'atom-package-manager', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
];

function patchNodeGypConfigure(file) {
  if (!fs.existsSync(file)) return false;
  let c = fs.readFileSync(file, 'utf8');
  if (c.includes('/* atom-patched-config-clone */')) return false;
  const before = c;

  // node-gyp v5 crashes on Node 20+ because process.config is frozen and it
  // tries to assign properties like `cflags`. Deep-clone before mutation.
  c = c.replace(
    /(var|let|const)\s+config\s*=\s*process\.config\s*;?/g,
    '$1 config = JSON.parse(JSON.stringify(process.config)); /* atom-patched-config-clone */'
  );

  if (c === before) {
    // Fallback: inject a clone right after createConfigFile's opening brace and
    // rebind any direct `config = process.config` assignments.
    c = c.replace(
      /function\s+createConfigFile\s*\([^)]*\)\s*\{/,
      'function createConfigFile (version, dir, targetName, argv, runtime) {\n  /* atom-patched */ var __atom_config = JSON.parse(JSON.stringify(process.config));'
    );
    c = c.replace(/\bconfig\s*=\s*process\.config\b/g, 'config = __atom_config');
  }

  if (c !== before) {
    fs.writeFileSync(file, c);
    return true;
  }
  return false;
}

function patchAllNodeGyp() {
  const candidates = [
    path.join(CONFIG.repositoryRootPath, 'script', 'node_modules', 'npm', 'node_modules', 'node-gyp', 'lib', 'configure.js'),
    path.join(CONFIG.repositoryRootPath, 'script', 'node_modules', 'node-gyp', 'lib', 'configure.js'),
    path.join(CONFIG.repositoryRootPath, 'node_modules', 'npm', 'node_modules', 'node-gyp', 'lib', 'configure.js'),
    path.join(CONFIG.apmRootPath, 'node_modules', 'npm', 'node_modules', 'node-gyp', 'lib', 'configure.js'),
    path.join(CONFIG.apmRootPath, 'node_modules', 'atom-package-manager', 'node_modules', 'npm', 'node_modules', 'node-gyp', 'lib', 'configure.js'),
    path.join(CONFIG.apmRootPath, 'node_modules', 'node-gyp', 'lib', 'configure.js'),
  ];
  for (const f of candidates) {
    if (patchNodeGypConfigure(f)) console.log('Patched node-gyp:', f);
  }
}

function resolveNpmCli() {
  for (const p of NPM_CLI_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function runNpm(cli, args, opts) {
  const common = Object.assign(
    { env: process.env, cwd: CONFIG.apmRootPath, stdio: 'inherit' },
    opts || {}
  );
  if (cli) {
    // Run npm's JS entrypoint via node so we never spawn a Windows .cmd shim
    // (execFileSync fails with EINVAL on .cmd without shell:true).
    return childProcess.execFileSync(process.execPath, [cli, ...args], common);
  }
  const bin = CONFIG.getLocalNpmBinPath();
  return childProcess.execFileSync(bin, args, Object.assign({}, common, {
    shell: process.platform === 'win32',
  }));
}

module.exports = function(ci) {
  if (ci) {
    process.env.NO_APM_DEDUPE = 'true';
  }
  console.log('Installing apm');
  patchAllNodeGyp();

  const cli = resolveNpmCli();
  if (!cli) {
    throw new Error('Could not locate npm-cli.js for apm install');
  }

  // Install apm's own dependencies without running their install scripts
  // (prebuild-install for the wrong ABI is a common failure), then rebuild
  // native deps from source with the patched node-gyp.
  runNpm(cli, ['--global-style', '--loglevel=error', '--ignore-scripts', ci ? 'ci' : 'install']);
  runNpm(cli, ['--global-style', '--loglevel=error', 'rebuild']);

  // Run apm's own postinstall if present (NO_APM_DEDUPE is set in CI).
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(CONFIG.apmRootPath, 'package.json'), 'utf8'));
    if (pkg.scripts && pkg.scripts.postinstall) {
      runNpm(cli, ['run', 'postinstall']);
    }
  } catch (e) {
    console.warn('apm postinstall skipped/failed:', e.message);
  }
};