'use strict';

const CompileCache = require('../../src/compile-cache');
const childProcess = require('child_process');
const fs = require('fs-extra');
const glob = require('glob');
const path = require('path');

const CONFIG = require('../config');
const backupNodeModules = require('./backup-node-modules');
const patchSuperstring = require('./patch-superstring');
const { upgradeNanTree } = require('./patch-keytar');
const runApmInstall = require('./run-apm-install');

require('colors');

module.exports = function() {
  console.log(
    `Transpiling packages with custom transpiler configurations in ${
      CONFIG.intermediateAppPath
    }`
  );
  for (let packageName of Object.keys(CONFIG.appMetadata.packageDependencies)) {
    const rootPackagePath = path.join(
      CONFIG.repositoryRootPath,
      'node_modules',
      packageName
    );
    const intermediatePackagePath = path.join(
      CONFIG.intermediateAppPath,
      'node_modules',
      packageName
    );

    const metadataPath = path.join(intermediatePackagePath, 'package.json');
    const metadata = require(metadataPath);

    if (metadata.atomTranspilers) {
      console.log(' transpiling for package '.cyan + packageName.cyan);
      const rootPackageBackup = backupNodeModules(rootPackagePath);
      const intermediatePackageBackup = backupNodeModules(
        intermediatePackagePath
      );

      // Run `apm install` in the *root* package's path, so we get devDeps w/o apm's weird caching.
      // Ignore lifecycle scripts: apm's bundled node-gyp 5 cannot build Electron 29 native
      // modules (missing USING_ELECTRON_CONFIG_GYPI / ABI 121). We patch and rebuild them
      // with @electron/rebuild below instead.
      const previousIgnoreScripts = process.env.npm_config_ignore_scripts;
      process.env.npm_config_ignore_scripts = 'true';
      try {
        runApmInstall(rootPackagePath);
        // Patch Electron 29 / V8 compatibility into any nested superstring copies and rebuild
        // all native modules in this tree with a modern node-gyp (Electron 29 headers).
        patchSuperstring(rootPackagePath);
        // keytar 4.13.0 ships nan@2.14.0, which cannot compile against
        // Electron 29; upgrade every nested nan copy (keytar, git-utils, ...)
        // to the repo's nan@2.30.0 before rebuilding.
        upgradeNanTree(rootPackagePath);
        childProcess.execFileSync(
          process.execPath,
          [
            path.join(
              CONFIG.repositoryRootPath,
              'node_modules',
              'electron-rebuild',
              'lib',
              'src',
              'cli.js'
            ),
            '-v',
            CONFIG.appMetadata.electronVersion,
            '-m',
            rootPackagePath,
            '-f'
          ],
          { stdio: 'inherit', cwd: rootPackagePath }
        );
      } catch (e) {
        throw new Error(
          `Failed to install/build native modules for ${rootPackagePath}: ${e.message}`
        );
      } finally {
        if (previousIgnoreScripts === undefined) {
          delete process.env.npm_config_ignore_scripts;
        } else {
          process.env.npm_config_ignore_scripts = previousIgnoreScripts;
        }
      }
      if (fs.existsSync(intermediatePackageBackup.nodeModulesPath)) {
        fs.removeSync(intermediatePackageBackup.nodeModulesPath);
      }
      fs.copySync(
        rootPackageBackup.nodeModulesPath,
        intermediatePackageBackup.nodeModulesPath
      );

      CompileCache.addTranspilerConfigForPath(
        intermediatePackagePath,
        metadata.name,
        metadata,
        metadata.atomTranspilers
      );
      for (let config of metadata.atomTranspilers) {
        const pathsToCompile = glob.sync(
          path.join(intermediatePackagePath, config.glob),
          { nodir: true }
        );
        pathsToCompile.forEach(transpilePath);
      }

      // Now that we've transpiled everything in-place, we no longer want Atom to try to transpile
      // the same files when they're being required.
      delete metadata.atomTranspilers;
      fs.writeFileSync(
        metadataPath,
        JSON.stringify(metadata, null, '  '),
        'utf8'
      );

      CompileCache.removeTranspilerConfigForPath(intermediatePackagePath);
      rootPackageBackup.restore();
      intermediatePackageBackup.restore();
    }
  }
};

function transpilePath(path) {
  fs.writeFileSync(
    path,
    CompileCache.addPathToCache(path, CONFIG.atomHomeDirPath)
  );
}
