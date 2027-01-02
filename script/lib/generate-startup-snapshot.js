const childProcess = require('child_process');
const fs = require('fs');
const path = require('path');
const { patchElectronLink, hasUnsupportedSyntax } = require('./patch-electron-link');
patchElectronLink();
const electronLink = require('electron-link');
const terser = require('terser');
const CONFIG = require('../config');

module.exports = function(packagedAppPath) {
  const snapshotScriptPath = path.join(CONFIG.buildOutputPath, 'startup.js');
  const coreModules = new Set([
    'electron',
    'atom',
    'shell',
    'WNdb',
    'lapack',
    'remote'
  ]);
  const baseDirPath = path.join(CONFIG.intermediateAppPath, 'static');
  const appRootPath = path.join(baseDirPath, '..');
  // electron-link resolves `require('electron')` to the npm package, but the
  // packaged app must use the Electron runtime's built-in module. Exclude the
  // npm package so the runtime require (after setGlobals) provides the
  // built-in instead of a stale copy bundled into the snapshot.
  const electronModulePath = (() => {
    try {
      return require.resolve('electron', { paths: [appRootPath] });
    } catch (err) {
      return path.join(appRootPath, 'node_modules', 'electron', 'index.js');
    }
  })();
  let processedFiles = 0;

  return electronLink({
    baseDirPath,
    mainPath: path.resolve(
      baseDirPath,
      '..',
      'src',
      'initialize-application-window.js'
    ),
    cachePath: path.join(CONFIG.atomHomeDirPath, 'snapshot-cache'),
    auxiliaryData: CONFIG.snapshotAuxiliaryData,
    shouldExcludeModule: ({ requiringModulePath, requiredModulePath }) => {
      if (processedFiles > 0) {
        process.stdout.write('\r');
      }
      process.stdout.write(
        `Generating snapshot script at "${snapshotScriptPath}" (${++processedFiles})`
      );

      // Unresolved relative/optional modules (for example superstring's
      // browser-only ./browser, which is behind an env guard) are not part of
      // the bundle; the runtime require handles them. Excluding them keeps the
      // snapshot walker from trying to read a file that does not exist.
      if (!path.isAbsolute(requiredModulePath) || !fs.existsSync(requiredModulePath)) {
        return true;
      }

      const requiringModuleRelativePath = path.relative(
        baseDirPath,
        requiringModulePath
      );
      const requiredModuleRelativePath = path.relative(
        baseDirPath,
        requiredModulePath
      );
      return (
        requiredModulePath.endsWith('.node') ||
        requiredModulePath === electronModulePath ||
        coreModules.has(requiredModulePath) ||
        requiringModuleRelativePath.endsWith(
          path.join('node_modules/xregexp/xregexp-all.js')
        ) ||
        (requiredModuleRelativePath.startsWith(path.join('..', 'src')) &&
          requiredModuleRelativePath.endsWith('-element.js')) ||
        requiredModuleRelativePath.startsWith(
          path.join('..', 'node_modules', 'dugite')
        ) ||
        requiredModuleRelativePath.startsWith(
          path.join(
            '..',
            'node_modules',
            'markdown-preview',
            'node_modules',
            'yaml-front-matter'
          )
        ) ||
        requiredModuleRelativePath.startsWith(
          path.join(
            '..',
            'node_modules',
            'markdown-preview',
            'node_modules',
            'cheerio'
          )
        ) ||
        requiredModuleRelativePath.startsWith(
          path.join(
            '..',
            'node_modules',
            'markdown-preview',
            'node_modules',
            'marked'
          )
        ) ||
        requiredModuleRelativePath.startsWith(
          path.join('..', 'node_modules', 'typescript-simple')
        ) ||
        requiredModuleRelativePath.endsWith(
          path.join(
            'node_modules',
            'coffee-script',
            'lib',
            'coffee-script',
            'register.js'
          )
        ) ||
        requiredModuleRelativePath.endsWith(
          path.join('node_modules', 'fs-extra', 'lib', 'index.js')
        ) ||
        requiredModuleRelativePath.endsWith(
          path.join('node_modules', 'graceful-fs', 'graceful-fs.js')
        ) ||
        requiredModuleRelativePath.endsWith(
          path.join('node_modules', 'htmlparser2', 'lib', 'index.js')
        ) ||
        requiredModuleRelativePath.endsWith(
          path.join('node_modules', 'minimatch', 'minimatch.js')
        ) ||
        requiredModuleRelativePath.endsWith(
          path.join('node_modules', 'request', 'index.js')
        ) ||
        requiredModuleRelativePath.endsWith(
          path.join('node_modules', 'request', 'request.js')
        ) ||
        requiredModuleRelativePath.endsWith(
          path.join('node_modules', 'superstring', 'index.js')
        ) ||
        requiredModuleRelativePath.endsWith(
          path.join('node_modules', '@pulsar-edit', 'superstring', 'index.js')
        ) ||
        requiredModuleRelativePath.endsWith(
          path.join('node_modules', 'temp', 'lib', 'temp.js')
        ) ||
        requiredModuleRelativePath.endsWith(
          path.join('node_modules', 'parse5', 'lib', 'index.js')
        ) ||
        requiredModuleRelativePath === path.join('..', 'exports', 'atom.js') ||
        requiredModuleRelativePath ===
          path.join('..', 'src', 'electron-shims.js') ||
        requiredModuleRelativePath ===
          path.join(
            '..',
            'node_modules',
            'atom-keymap',
            'lib',
            'command-event.js'
          ) ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'babel-core', 'index.js') ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'debug', 'node.js') ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'git-utils', 'src', 'git.js') ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'glob', 'glob.js') ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'iconv-lite', 'lib', 'index.js') ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'less', 'index.js') ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'less', 'lib', 'less', 'fs.js') ||
        requiredModuleRelativePath ===
          path.join(
            '..',
            'node_modules',
            'less',
            'lib',
            'less-node',
            'index.js'
          ) ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'lodash.isequal', 'index.js') ||
        requiredModuleRelativePath ===
          path.join(
            '..',
            'node_modules',
            'node-fetch',
            'lib',
            'fetch-error.js'
          ) ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'oniguruma', 'src', 'oniguruma.js') ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'resolve', 'index.js') ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'resolve', 'lib', 'core.js') ||
        requiredModuleRelativePath ===
          path.join(
            '..',
            'node_modules',
            'settings-view',
            'node_modules',
            'glob',
            'glob.js'
          ) ||
        requiredModuleRelativePath ===
          path.join(
            '..',
            'node_modules',
            'spell-check',
            'lib',
            'locale-checker.js'
          ) ||
        requiredModuleRelativePath ===
          path.join(
            '..',
            'node_modules',
            'spell-check',
            'lib',
            'system-checker.js'
          ) ||
        requiredModuleRelativePath ===
          path.join(
            '..',
            'node_modules',
            'spellchecker',
            'lib',
            'spellchecker.js'
          ) ||
        requiredModuleRelativePath ===
          path.join(
            '..',
            'node_modules',
            'spelling-manager',
            'node_modules',
            'natural',
            'lib',
            'natural',
            'index.js'
          ) ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'tar', 'tar.js') ||
        requiredModuleRelativePath ===
          path.join(
            '..',
            'node_modules',
            'ls-archive',
            'node_modules',
            'tar',
            'tar.js'
          ) ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'tmp', 'lib', 'tmp.js') ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'tree-sitter', 'index.js') ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'yauzl', 'index.js') ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'util-deprecate', 'node.js') ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'winreg', 'lib', 'registry.js') ||
        requiredModuleRelativePath ===
          path.join('..', 'node_modules', 'scandal', 'lib', 'scandal.js') ||
        requiredModuleRelativePath ===
          path.join(
            '..',
            'node_modules',
            '@atom',
            'fuzzy-native',
            'lib',
            'main.js'
          ) ||
        requiredModuleRelativePath ===
          path.join(
            '..',
            'node_modules',
            'vscode-ripgrep',
            'lib',
            'index.js'
          ) ||
        // The startup-time script is used by both the renderer and the main process and having it in the
        // snapshot causes issues.
        requiredModuleRelativePath === path.join('..', 'src', 'startup-time.js') ||
        // Exclude modules the snapshot pipeline cannot handle. The transform uses
        // acorn 2020 but the resulting startup script is minified by terser 3.x,
        // which only accepts ES2019 or earlier (it rejects ?./??/BigInt/numeric
        // separators/logical assignment/class fields/static blocks). Excluding
        // anything failing acorn 2019 covers both, so such modules are required
        // at runtime instead of aborting the build.
        hasUnsupportedSyntax(requiredModulePath)
      );
    }
  }).then(({ snapshotScript }) => {
    process.stdout.write('\n');

    process.stdout.write('Minifying startup script');
    const minification = terser.minify_sync(snapshotScript, {
      keep_fnames: true,
      keep_classnames: true,
      compress: { keep_fargs: true, keep_infinity: true }
    });
    if (minification.error) throw minification.error;
    process.stdout.write('\n');

    // electron-link appends a pre-load of the main module inside the
    // generateSnapshot function. Executing it under mksnapshot crashes
    // Electron 29's V8 snapshot serializer (SIGTRAP). Terser inlines the
    // main module path, so remove the pre-load from the minified script but
    // keep snapshotResult: every module remains available lazily through
    // customRequire.definitions.
    const mainModulePreload =
      /customRequire\(\s*"[^"]+"\s*\)\s*,\s*\{customRequire:customRequire,setGlobals:/;
    if (!mainModulePreload.test(minification.code)) {
      throw new Error(
        'Could not locate electron-link main-module pre-load in the snapshot script; refusing to build a snapshot that crashes mksnapshot'
      );
    }
    minification.code = minification.code.replace(
      mainModulePreload,
      'void 0,{customRequire:customRequire,setGlobals:'
    );
    console.log(
      'Skipping electron-link main-module pre-load in the snapshot script (mksnapshot serializer incompatibility)'
    );

    // electron-link rewrites `require('electron')` to the resolved npm path.
    // The npm package is excluded from the snapshot (see above), so redirect
    // those specifiers back to the built-in `electron` module, where the
    // renderer installs the @electron/remote shim (Electron 29 removed the
    // old `remote` module).
    const bundledElectronPath = '"../node_modules/electron/index.js"';
    if (minification.code.includes(bundledElectronPath)) {
      minification.code = minification.code
        .split(bundledElectronPath)
        .join('"electron"');
      console.log(
        'Redirecting bundled electron requires to the built-in electron module'
      );
    } else {
      console.log(
        'Warning: could not locate bundled electron require paths; remote may be undefined'
      );
    }

    fs.writeFileSync(snapshotScriptPath, minification.code);

    console.log('Verifying if snapshot can be executed via `mksnapshot`');
    const verifySnapshotScriptPath = path.join(
      CONFIG.repositoryRootPath,
      'script',
      'verify-snapshot-script'
    );
    let nodeBundledInElectronPath;
    if (process.platform === 'darwin') {
      nodeBundledInElectronPath = path.join(
        packagedAppPath,
        'Contents',
        'MacOS',
        CONFIG.executableName
      );
    } else {
      nodeBundledInElectronPath = path.join(
        packagedAppPath,
        CONFIG.executableName
      );
    }
    childProcess.execFileSync(
      nodeBundledInElectronPath,
      [verifySnapshotScriptPath, snapshotScriptPath],
      { env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: 1 }) }
    );

    console.log('Generating startup blob with mksnapshot');
    const mksnapshotResult = childProcess.spawnSync(
      process.execPath,
      [
        path.join(
          CONFIG.repositoryRootPath,
          'script',
          'node_modules',
          'electron-mksnapshot',
          'mksnapshot.js'
        ),
        snapshotScriptPath,
        '--output_dir',
        CONFIG.buildOutputPath
      ],
      { stdio: 'inherit' }
    );
    if (mksnapshotResult.error) throw mksnapshotResult.error;
    if (mksnapshotResult.status !== 0) {
      throw new Error(
        `mksnapshot failed with exit code ${mksnapshotResult.status}`
      );
    }

    let startupBlobDestinationPath;
    if (process.platform === 'darwin') {
      startupBlobDestinationPath = `${packagedAppPath}/Contents/Frameworks/Electron Framework.framework/Resources`;
    } else {
      startupBlobDestinationPath = packagedAppPath;
    }

    // electron-mksnapshot names the V8 context snapshot after the target
    // architecture on macOS: v8_context_snapshot.arm64.bin or
    // v8_context_snapshot.x86_64.bin. Copy that exact file into the framework
    // Resources instead of assuming the x86_64 name (which broke arm64 builds).
    const isDarwin = process.platform === 'darwin';
    const v8ContextFileName = isDarwin
      ? process.arch === 'arm64'
        ? 'v8_context_snapshot.arm64.bin'
        : 'v8_context_snapshot.x86_64.bin'
      : 'v8_context_snapshot.bin';
    const snapshotBinaries = [
      { source: v8ContextFileName, destination: v8ContextFileName },
      { source: 'snapshot_blob.bin', destination: 'snapshot_blob.bin' }
    ];
    for (let { source, destination } of snapshotBinaries) {
      const destinationPath = path.join(startupBlobDestinationPath, destination);
      console.log(`Moving generated startup blob into "${destinationPath}"`);
      try {
        fs.unlinkSync(destinationPath);
      } catch (err) {
        // Doesn't matter if the file doesn't exist already
        if (!err.code || err.code !== 'ENOENT') {
          throw err;
        }
      }
      const sourcePath = path.join(CONFIG.buildOutputPath, source);
      if (!fs.existsSync(sourcePath)) {
        throw new Error(
          `mksnapshot did not produce expected snapshot blob: ${sourcePath}`
        );
      }
      fs.renameSync(sourcePath, destinationPath);
    }
  });
};
