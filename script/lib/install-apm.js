'use strict';

const childProcess = require('child_process');
const fs = require('fs');
const path = require('path');

const CONFIG = require('../config');
const { patchOnigurumaTree } = require('./patch-oniguruma');
const { patchZlibFdopen } = require('./patch-zlib-fdopen');

// Electron 29 headers are no longer published on the retired atom.io mirror,
// and node-gyp 5's default URL for that mirror is dead. @electron/rebuild uses
// this official headers mirror, which serves the exact node-gyp 5 URL shape
// (<dist-url>/v<version>/node-v<version>-headers.tar.gz) plus SHASUMS256.txt.
const ELECTRON_HEADERS_DISTURL = 'https://www.electronjs.org/headers';

// npm 6's lifecycle honors npm_config_node_gyp (it only defaults it when
// unset). Point it at a modern node-gyp so Electron's config.gypi
// (USING_ELECTRON_CONFIG_GYPI, ABI 121) is handled correctly; node-gyp 5
// builds against the wrong config and fails at compile time.
function resolveNodeGypCli() {
  const candidates = [
    // Node-bundled npm 10 ships node-gyp 10.
    path.join(path.dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'node_modules', 'node-gyp', 'bin', 'node-gyp.js'),
    path.join(CONFIG.repositoryRootPath, 'node_modules', 'node-gyp', 'bin', 'node-gyp.js'),
    path.join(CONFIG.repositoryRootPath, 'script', 'node_modules', 'node-gyp', 'bin', 'node-gyp.js'),
  ];
  for (const p of candidates) {
    if (!fs.existsSync(p)) continue;
    // Refuse old node-gyp 5 copies: they build against the host Node config
    // and fail on Electron headers.
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(path.dirname(path.dirname(p)), 'package.json'), 'utf8'));
      if (Number.parseInt(pkg.version, 10) >= 9) return p;
    } catch (e) {
      // Fall through and try the next candidate.
    }
  }
  return null;
}

function withNativeBuildEnv(env, opts) {
  opts = opts || {};
  const nodeGyp = resolveNodeGypCli();
  if (nodeGyp) env.npm_config_node_gyp = nodeGyp;
  // Only Electron-targeted native modules use the Electron headers mirror;
  // the apm tree itself is built against the host Node 20 headers (node-gyp's
  // default dist-url). Pointing it at the Electron mirror makes node-gyp
  // download a non-existent Node-headers tarball.
  if (opts.electron) {
    env.ATOM_ELECTRON_URL = ELECTRON_HEADERS_DISTURL;
    env.npm_config_disturl = ELECTRON_HEADERS_DISTURL;
  }
  return env;
}

const NPM_CLI_CANDIDATES = [
  // Prefer the Node-bundled modern npm (npm 10 / node-gyp 10) so we avoid the
  // old npm 6 + node-gyp 5.1.0 stack that is incompatible with Python 3.11
  // and (on Windows) older node-gyp that can't use VS 2022.
  // POSIX layout: <node>/../lib/node_modules/npm/bin/npm-cli.js
  path.join(path.dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  // Windows layout: <node>/node_modules/npm/bin/npm-cli.js
  path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  path.join(CONFIG.repositoryRootPath, 'script', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  path.join(CONFIG.apmRootPath, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  path.join(CONFIG.apmRootPath, 'node_modules', 'atom-package-manager', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
];

const CLONE = '(JSON.parse(JSON.stringify(process.config)))';

function parses(code) {
  try { new Function(code); return true; } catch (e) { return false; }
}

function patchNodeGypConfigure(file) {
  if (!fs.existsSync(file)) return false;
  const original = fs.readFileSync(file, 'utf8');
  if (original.indexOf('JSON.parse(JSON.stringify(process.config))') !== -1) return false;

  // Split off an optional shebang so validation/writing keeps it intact.
  let shebang = '';
  let body = original;
  const sb = body.match(/^#!.*\n/);
  if (sb) { shebang = sb[0]; body = body.slice(sb[0].length); }

  const transforms = [
    // Rewrite the `config = process.config` assignment into a deep clone,
    // preserving any `|| default` tail (and avoiding the earlier `||` syntax
    // break by capturing/reattaching it).
    (s) => s.replace(
      /(var|let|const)\s+config\s*=\s*process\.config(\s*\|\|[^\n;]*)?/g,
      '$1 config = ' + CLONE + '$2'
    ),
    // Fallback: replace the token itself (preserves any trailing `|| ...`).
    (s) => s.split('process.config').join(CLONE),
  ];

  let out = null;
  for (const t of transforms) {
    const candidate = t(body);
    if (candidate !== body && parses(candidate)) { out = candidate; break; }
  }

  if (!out) {
    console.warn('Skipping node-gyp patch (could not patch safely):', file);
    return false;
  }
  fs.writeFileSync(file, shebang + out);
  return true;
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

function patchGypInputPy() {
  // node-gyp 5.1.0's bundled gyp uses Python 2-era 'rU' mode, removed in
  // Python 3.11. Patch those copies to 'r' so the rebuild works on 3.11.
  const candidates = [
    path.join(CONFIG.repositoryRootPath, 'script', 'node_modules', 'npm', 'node_modules', 'node-gyp', 'gyp', 'pylib', 'gyp', 'input.py'),
    path.join(CONFIG.repositoryRootPath, 'script', 'node_modules', 'node-gyp', 'gyp', 'pylib', 'gyp', 'input.py'),
    path.join(CONFIG.apmRootPath, 'node_modules', 'npm', 'node_modules', 'node-gyp', 'gyp', 'pylib', 'gyp', 'input.py'),
    path.join(CONFIG.apmRootPath, 'node_modules', 'atom-package-manager', 'node_modules', 'npm', 'node_modules', 'node-gyp', 'gyp', 'pylib', 'gyp', 'input.py'),
    path.join(CONFIG.apmRootPath, 'node_modules', 'node-gyp', 'gyp', 'pylib', 'gyp', 'input.py'),
  ];
  let count = 0;
  for (const f of candidates) {
    if (!fs.existsSync(f)) continue;
    let c = fs.readFileSync(f, 'utf8');
    if (c.includes("'rU'")) {
      c = c.replace(/['"]rU['"]/g, "'r'");
      fs.writeFileSync(f, c);
      count++;
      console.log('Patched gyp input.py:', f);
    }
  }
  console.log('gyp input.py patches:', count);
}

function upgradeNanTree(base, cli) {
  const nm = path.join(base, 'node_modules');
  if (!fs.existsSync(nm)) return 0;

  const readVersion = (p) => {
    try { return JSON.parse(fs.readFileSync(path.join(p, 'package.json'), 'utf8')).version; }
    catch (e) { return ''; }
  };
  const isModern = (v) => /^2\.(2[1-9]|[3-9]\d)/.test(v || '');

  // Prefer an existing modern top-level nan; otherwise fetch one into a temp
  // dir so we never mutate apm's dependency tree during the install.
  const existing = path.join(nm, 'nan');
  let source = null;
  if (fs.existsSync(path.join(existing, 'package.json')) && isModern(readVersion(existing))) {
    source = existing;
  }

  let tmp = null;
  if (!source) {
    tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'atom-nan-'));
    try {
      runNpm(cli, ['install', 'nan@2.30.0', '--ignore-scripts', '--no-audit', '--no-fund', '--prefix', tmp], { cwd: base });
      const cand = path.join(tmp, 'node_modules', 'nan');
      if (fs.existsSync(path.join(cand, 'package.json')) && isModern(readVersion(cand))) source = cand;
    } catch (e) {
      console.warn('nan upgrade failed:', e.message);
    }
  }

  if (!source) {
    console.warn('Skipping nested nan upgrade: no modern nan available');
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
    return 0;
  }

  // apm (atom-package-manager) ships old nested nan copies that use the
  // removed v8::AccessorSignature API; replace them with the modern nan
  // (nan has no runtime deps, so a plain copy is safe).
  let count = 0;
  (function walk(dir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      return;
    }
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      const p = path.join(dir, ent.name);
      if (ent.name === 'node_modules') { walk(p); continue; }
      if (ent.name === 'nan' && p !== source && fs.existsSync(path.join(p, 'package.json'))) {
        try {
          fs.rmSync(p, { recursive: true, force: true });
          fs.cpSync(source, p, { recursive: true });
          count++;
          console.log('upgraded nested nan:', p);
        } catch (e) {
          console.warn('nan copy failed:', p, e.message);
        }
      }
      walk(p);
    }
  })(nm);

  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  return count;
}

function resolveNpmCli() {
  for (const p of NPM_CLI_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function buildEnv() {
  const env = Object.assign({}, process.env);
  // Ensure child toolchains (npm/node-gyp) use the same Node.js that is
  // running this script, regardless of PATH. A different Node on PATH can
  // rebuild native modules with a mismatched ABI.
  const nodeDir = path.dirname(process.execPath);
  env.PATH = nodeDir + path.delimiter + (env.PATH || '');
  // GCC 14+ on newer Ubuntu treats -Wincompatible-pointer-types as an error by
  // default, which breaks oniguruma 7.2.1's st.h ANYARGS callbacks. Demote it.
  if (process.platform === 'linux') {
    env.CFLAGS = (env.CFLAGS || '') + ' -Wno-error=incompatible-pointer-types';
    env.CXXFLAGS = (env.CXXFLAGS || '') + ' -Wno-error=incompatible-pointer-types';
  }
  // Node 20 headers use C++17 features (std::optional, std::remove_cv_t,
  // std::enable_if_t, ...). AppleClang/MSVC default to C++14, so pass the
  // standard explicitly when rebuilding apm's bundled natives on those
  // toolchains. CXXFLAGS only; C compilers reject C++-only std flags.
  if (process.platform === 'darwin') {
    env.CXXFLAGS = (env.CXXFLAGS || '') + ' -std=c++17';
  } else if (process.platform === 'win32') {
    env.CXXFLAGS = (env.CXXFLAGS || '') + ' /std:c++17';
  }
  return withNativeBuildEnv(env);
}

function runNpm(cli, args, opts) {
  const common = Object.assign(
    { env: buildEnv(), cwd: CONFIG.apmRootPath, stdio: 'inherit' },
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
  patchGypInputPy();

  const cli = resolveNpmCli();
  if (!cli) {
    throw new Error('Could not locate npm-cli.js for apm install');
  }

  // Install apm's own dependencies without running their install scripts
  // (prebuild-install for the wrong ABI is a common failure), then rebuild
  // native deps from source with the patched node-gyp.
  runNpm(cli, ['--global-style', '--loglevel=error', '--ignore-scripts', ci ? 'ci' : 'install']);
  // apm ships nested oniguruma 7.2.1 (unprototyped callbacks) and old nan
  // copies that fail to compile against Node 20/Electron 29 headers. Patch
  // them before the rebuild; patch-native-modules.sh handles the root tree.
  patchOnigurumaTree(CONFIG.apmRootPath);
  upgradeNanTree(CONFIG.apmRootPath, cli);
  // Run apm's own postinstall if present. It downloads apm's bundled Node
  // (currently Node 12) and rebuilds the tree with that older Node, so the
  // rebuild below must run last to leave every native module matching the
  // Node used to run the apm CLI.
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(CONFIG.apmRootPath, 'package.json'), 'utf8'));
    if (pkg.scripts && pkg.scripts.postinstall) {
      runNpm(cli, ['run', 'postinstall']);
    }
  } catch (e) {
    console.warn('apm postinstall skipped/failed:', e.message);
  }

  // libgit2's bundled zlib has an fdopen macro that conflicts with modern
  // macOS SDKs; patch the apm tree before the final host-Node rebuild.
  patchZlibFdopen(CONFIG.apmRootPath);

  // Final rebuild with the current toolchain (the same Node used to run the
  // apm CLI), normalizing any ABI from the postinstall's bundled Node.
  runNpm(cli, ['--global-style', '--loglevel=error', 'rebuild']);
};

module.exports.upgradeNanTree = upgradeNanTree;
module.exports.patchOnigurumaTree = patchOnigurumaTree;
module.exports.withNativeBuildEnv = withNativeBuildEnv;
module.exports.ELECTRON_HEADERS_DISTURL = ELECTRON_HEADERS_DISTURL;