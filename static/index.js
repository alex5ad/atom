(function() {
  // Define the window start time before the requires so we get a more accurate
  // window:start marker.
  const startWindowTime = Date.now();

  const electron = require('electron');

  // Allow source/spec runs to load the .ts sources directly. Packaged builds
  // have transpiled .js siblings, so this is normally a no-op there.
  require('../src/ts-require');

  // Compatibility shim for Electron < 10 remote API (removed in Electron 14+).
  // Many bundled/community packages still use `require('electron').remote`.
  if (!electron.remote) {
    try {
      electron.remote = require('@electron/remote');
    } catch (e) {
      // fall back to minimal shim below
    }
  }
  if (!electron.remote) {
    const _ipc = electron.ipcRenderer;
    const _app = {
      getPath(name) { return _ipc.sendSync('remote-app-get-path', name); },
      getName() { return 'Atom'; },
      getVersion() { return _ipc.sendSync('remote-app-get-version'); },
      getAppPath() { return process.resourcesPath ? require('path').join(process.resourcesPath, 'app') : ''; },
      isPackaged: false,
      quit() { return _ipc.send('window-command', 'application:quit'); },
      exit(n) { return _ipc.send('window-command', 'application:quit'); },
      on() { return _app; },
      once() { return _app; },
      removeListener() { return _app; },
    };
    const _dialog = {
      showOpenDialog(winOrOpts, opts) {
        const options = (opts && typeof opts === 'object') ? opts : winOrOpts;
        return _ipc.invoke('dialog-show-open-dialog', options || {});
      },
      showSaveDialog(winOrOpts, opts) {
        const options = (opts && typeof opts === 'object') ? opts : winOrOpts;
        return _ipc.invoke('window-show-save-dialog', options || {});
      },
      showMessageBox(winOrOpts, opts) {
        const options = (opts && typeof opts === 'object') ? opts : winOrOpts;
        return _ipc.invoke('dialog-show-message-box', options || {});
      },
      showErrorBox(title, content) { console.error(title, content); },
    };
    electron.remote = {
      app: _app,
      dialog: _dialog,
      getCurrentWindow() {
        if (global.atom && atom.applicationDelegate && atom.applicationDelegate.getCurrentWindow()) {
          return atom.applicationDelegate.getCurrentWindow();
        }
        return { isFocused: () => true, isVisible: () => true, isDestroyed: () => false, on: () => {}, removeListener: () => {}, addListener: () => {}, webContents: { on(){}, removeListener(){}, send(){} }, getSize:()=>[1024,768], getPosition:()=>[0,0] };
      },
      getCurrentWebContents() {
        const wc = {
          id: 1,
          on() { return wc; },
          once() { return wc; },
          removeListener() { return wc; },
          send() {},
          sendTo() {},
          isDestroyed() { return false; },
          getURL() { return location.href; },
          session: { on(){}, removeListener(){}, resolveProxy(url, cb){ if(cb) cb('DIRECT'); return Promise.resolve('DIRECT'); } }
        };
        return wc;
      },
      getGlobal(name) { return global[name]; },
      process: process,
      shell: electron.shell,
      clipboard: electron.clipboard,
      nativeImage: electron.nativeImage,
      screen: electron.screen,
      require: require,
      BrowserWindow: { getFocusedWindow() { return electron.remote.getCurrentWindow(); } },
      systemPreferences: { getUserDefault() { return null; } },
      Menu: { buildFromTemplate() { return { popup() {} }; } },
      MenuItem: function() {},
    };
  }

  const path = require('path');
  const Module = require('module');
  const getWindowLoadSettings = require('../src/get-window-load-settings');
  const getReleaseChannel = require('../src/get-release-channel');
  const StartupTime = require('../src/startup-time');
  const entryPointDirPath = __dirname;
  let blobStore = null;
  let useSnapshot = false;

  const startupMarkers = electron.ipcRenderer.sendSync("get-startup-markers");

  if (startupMarkers) {
    StartupTime.importData(startupMarkers);
  }
  StartupTime.addMarker('window:start', startWindowTime);

  window.onload = function() {
    try {
      StartupTime.addMarker('window:onload:start');
      const startTime = Date.now();

      process.on('unhandledRejection', function(error, promise) {
        console.error(
          'Unhandled promise rejection %o with error: %o',
          promise,
          error
        );
      });

      // Normalize to make sure drive letter case is consistent on Windows
      process.resourcesPath = path.normalize(process.resourcesPath);

      setupAtomHome();
      const devMode =
        getWindowLoadSettings().devMode ||
        !getWindowLoadSettings().resourcePath.startsWith(
          process.resourcesPath + path.sep
        );
      useSnapshot = !devMode && typeof snapshotResult !== 'undefined';

      if (devMode) {
        const metadata = require('../package.json');
        if (!metadata._deprecatedPackages) {
          try {
            metadata._deprecatedPackages = require('../script/deprecated-packages.json');
          } catch (requireError) {
            console.error(
              'Failed to setup deprecated packages list',
              requireError.stack
            );
          }
        }
      } else if (useSnapshot) {
        Module.prototype.require = function(module) {
          const absoluteFilePath = Module._resolveFilename(module, this, false);
          let relativeFilePath = path.relative(
            entryPointDirPath,
            absoluteFilePath
          );
          if (process.platform === 'win32') {
            relativeFilePath = relativeFilePath.replace(/\\/g, '/');
          }
          let cachedModule =
            snapshotResult.customRequire.cache[relativeFilePath];
          if (!cachedModule) {
            cachedModule = { exports: Module._load(module, this, false) };
            snapshotResult.customRequire.cache[relativeFilePath] = cachedModule;
          }
          return cachedModule.exports;
        };

        snapshotResult.setGlobals(
          global,
          process,
          window,
          document,
          console,
          require
        );
      }

      const FileSystemBlobStore = useSnapshot
        ? snapshotResult.customRequire('../src/file-system-blob-store.js')
        : require('../src/file-system-blob-store');
      blobStore = FileSystemBlobStore.load(
        path.join(process.env.ATOM_HOME, 'blob-store')
      );

      const NativeCompileCache = useSnapshot
        ? snapshotResult.customRequire('../src/native-compile-cache.js')
        : require('../src/native-compile-cache');
      NativeCompileCache.setCacheStore(blobStore);
      NativeCompileCache.setV8Version(process.versions.v8);
      NativeCompileCache.install();

      if (getWindowLoadSettings().profileStartup) {
        profileStartup(Date.now() - startTime);
      } else {
        StartupTime.addMarker('window:setup-window:start');
        setupWindow().then(() => {
          StartupTime.addMarker('window:setup-window:end');
        });
        setLoadTime(Date.now() - startTime);
      }
    } catch (error) {
      handleSetupError(error);
    }
    StartupTime.addMarker('window:onload:end');
  };

  function setLoadTime(loadTime) {
    if (global.atom) {
      global.atom.loadTime = loadTime;
    }
  }

  function handleSetupError(error) {
    electron.ipcRenderer.sendSync("window-handle-setup-error", error.stack || error);
  }

  function setupWindow() {
    const CompileCache = useSnapshot
      ? snapshotResult.customRequire('../src/compile-cache.js')
      : require('../src/compile-cache');
    CompileCache.setAtomHomeDirectory(process.env.ATOM_HOME);
    CompileCache.install(process.resourcesPath, require);

    const ModuleCache = useSnapshot
      ? snapshotResult.customRequire('../src/module-cache.js')
      : require('../src/module-cache');
    ModuleCache.register(getWindowLoadSettings());

    const startCrashReporter = useSnapshot
      ? snapshotResult.customRequire('../src/crash-reporter-start.js')
      : require('../src/crash-reporter-start');

    useSnapshot
      ? snapshotResult.customRequire(
          '../node_modules/document-register-element/build/document-register-element.node.js'
        )
      : require('document-register-element');

    const Grim = useSnapshot
      ? snapshotResult.customRequire('../node_modules/grim/lib/grim.js')
      : require('grim');
    const documentRegisterElement = document.registerElement;

    document.registerElement = (type, options) => {
      Grim.deprecate(
        'Use `customElements.define` instead of `document.registerElement` see https://javascript.info/custom-elements'
      );

      return documentRegisterElement(type, options);
    };

    const { userSettings, appVersion } = getWindowLoadSettings();
    const uploadToServer =
      userSettings &&
      userSettings.core &&
      userSettings.core.telemetryConsent === 'limited';
    const releaseChannel = getReleaseChannel(appVersion);

    startCrashReporter({
      uploadToServer,
      releaseChannel
    });

    const CSON = useSnapshot
      ? snapshotResult.customRequire('../node_modules/season/lib/cson.js')
      : require('season');
    CSON.setCacheDir(path.join(CompileCache.getCacheDirectory(), 'cson'));

    const initScriptPath = path.relative(
      entryPointDirPath,
      getWindowLoadSettings().windowInitializationScript
    );
    const initialize = useSnapshot
      ? snapshotResult.customRequire(initScriptPath)
      : require(initScriptPath);

    StartupTime.addMarker('window:initialize:start');

    return initialize({ blobStore: blobStore }).then(function() {
      StartupTime.addMarker('window:initialize:end');
      electron.ipcRenderer.send('window-command', 'window:loaded');
    });
  }

  function profileStartup(initialTime) {
    function profile() {
      console.profile('startup');
      const startTime = Date.now();
      setupWindow().then(function() {
        setLoadTime(Date.now() - startTime + initialTime);
        console.profileEnd('startup');
        console.log(
          'Switch to the Profiles tab to view the created startup profile'
        );
      });
    }

    electron.ipcRenderer.once('devtools-opened-for-profile', () => {
      setTimeout(profile, 1000);
    });
    electron.ipcRenderer.send('window-open-dev-tools-for-profile');
  }

  function setupAtomHome() {
    if (process.env.ATOM_HOME) {
      return;
    }

    // Ensure ATOM_HOME is always set before anything else is required
    // This is because of a difference in Linux not inherited between browser and render processes
    // https://github.com/atom/atom/issues/5412
    if (getWindowLoadSettings() && getWindowLoadSettings().atomHome) {
      process.env.ATOM_HOME = getWindowLoadSettings().atomHome;
    }
  }
})();
