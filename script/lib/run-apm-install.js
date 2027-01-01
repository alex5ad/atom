'use strict';

const childProcess = require('child_process');
const fs = require('fs');
const path = require('path');

const CONFIG = require('../config');
const { withNativeBuildEnv } = require('./install-apm');

function getApmCommand() {
  const apmCliPath = path.join(
    CONFIG.apmRootPath,
    'node_modules',
    'atom-package-manager',
    'lib',
    'cli.js'
  );
  const useBundledWrapper = !fs.existsSync(apmCliPath);
  return {
    command: useBundledWrapper ? CONFIG.getApmBinPath() : process.execPath,
    prefixArgs: useBundledWrapper ? [] : [apmCliPath]
  };
}

function runApmCli(args, options) {
  const opts = Object.assign(
    {
      env: withNativeBuildEnv(Object.assign({}, process.env, {
        ATOM_RESOURCE_PATH: CONFIG.repositoryRootPath,
        // atom-package-manager prepends its bundled Node 12 bin to PATH, which
        // would make npm run native lifecycle scripts with ABI 72. Ask npm to
        // prepend the current Node (20) bin dir instead so native modules match
        // the toolchain that built this tree.
        npm_config_scripts_prepend_node_path: 'true'
      }), { electron: true }),
      cwd: CONFIG.repositoryRootPath,
      stdio: 'inherit'
    },
    options || {}
  );
  const {command, prefixArgs} = getApmCommand();
  return childProcess.execFileSync(command, prefixArgs.concat(args), opts);
}

module.exports = function(packagePath, ci, stdioOptions) {
  // Run the apm CLI with the same Node.js that built this tree's native
  // modules. The shipped bin/apm wrapper uses apm's bundled Node 12, whose
  // ABI does not match modules rebuilt by the current toolchain (e.g.
  // git-utils built for Node 20), causing NODE_MODULE_VERSION mismatches.
  // The CLI entrypoint is plain JS and works under any supported Node.
  return runApmCli([ci ? 'ci' : 'install'], {
    cwd: packagePath,
    stdio: stdioOptions || 'inherit'
  });
};

module.exports.runApmCli = runApmCli;
