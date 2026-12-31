// @ts-check
const { ipcRenderer, shell } = require('electron');
const ipcHelpers = require('./ipc-helpers');
const { Emitter, Disposable } = require('event-kit');
const getWindowLoadSettings = require('./get-window-load-settings');

module.exports = class ApplicationDelegate {
  constructor() {
    // @ts-ignore legacy compat
    this.pendingSettingsUpdateCount = 0;
    // @ts-ignore legacy compat
    this._ipcMessageEmitter = null;
  }

  ipcMessageEmitter() {
    // @ts-ignore legacy compat
    if (!this._ipcMessageEmitter) {
      // @ts-ignore legacy compat
      this._ipcMessageEmitter = new Emitter();
      ipcRenderer.on('message', (event, message, detail) => {
        // @ts-ignore legacy compat
        this._ipcMessageEmitter.emit(message, detail);
      });
    }
    // @ts-ignore legacy compat
    return this._ipcMessageEmitter;
  }

  getWindowLoadSettings() {
    return getWindowLoadSettings();
  }

  /**
   * @param {Object} params - Options for opening a path.
   */
  open(params) {
    return ipcRenderer.send('open', params);
  }

  /**
   * @param {Function} callback - Called with the selected path.
   */
  pickFolder(callback) {
    const responseChannel = 'atom-pick-folder-response';
    ipcRenderer.on(responseChannel, function(event, path) {
      ipcRenderer.removeAllListeners(responseChannel);
      return callback(path);
    });
    return ipcRenderer.send('pick-folder', responseChannel);
  }

  /**
   * Returns a compatibility shim for the current window.
   * Electron 29 removed remote.getCurrentWindow(); provide a minimal object
   * so bundled/legacy packages keep working.
   * @returns {Object}
   */
  getCurrentWindow() {
    // @ts-ignore legacy compat
    if (this._windowShim) return this._windowShim;
    const { Emitter } = require('event-kit');
    const self = this;
    const emitter = new Emitter();
    // Bridge DOM focus/blur to shim listeners
    window.addEventListener('focus', () => emitter.emit('focus'));
    window.addEventListener('blur', () => emitter.emit('blur'));
    ipcRenderer.on('browser-window-focus', () => emitter.emit('focus'));
    ipcRenderer.on('browser-window-blur', () => emitter.emit('blur'));

    const shim = {
      on(eventName, listener) {
        const sub = emitter.on(eventName, listener);
        // return a disposable-like with removeListener compat
        return sub;
      },
      removeListener(eventName, listener) {
        // event-kit emitters don't support removeListener by fn; best-effort
        // many legacy callers use it paired with .on from Node EventEmitter
        // so also support Node-style listeners stored on the shim
        // @ts-ignore legacy compat
        if (!shim._listeners) shim._listeners = new Map();
        // @ts-ignore legacy compat
        const set = shim._listeners.get(eventName);
        if (set) set.delete(listener);
      },
      addListener(eventName, listener) { return shim.on(eventName, listener); },
      isFocused() { return document.hasFocus(); },
      isMaximized() { return self.isWindowMaximized(); },
      isFullScreen() { return self.isWindowFullScreen(); },
      isMinimized() { return false; },
      isVisible() { return true; },
      isDestroyed() { return false; },
      id: 1,
      getBounds() { const s=self.getWindowSize()||{width:0,height:0}; const p=self.getWindowPosition()||{x:0,y:0}; return {x:p.x,y:p.y,width:s.width,height:s.height}; },
      getSize() {
        const s = self.getWindowSize();
        return s ? [s.width, s.height] : [0, 0];
      },
      getPosition() {
        const p = self.getWindowPosition();
        return p ? [p.x, p.y] : [0, 0];
      },
      setSize(w, h) { return self.setWindowSize(w, h); },
      setPosition(x, y) { return self.setWindowPosition(x, y); },
      setFullScreen(v) { return self.setWindowFullScreen(v); },
      focus() { return self.focusWindow(); },
      show() { return self.showWindow(); },
      hide() { return self.hideWindow(); },
      close() { return self.closeWindow(); },
      minimize() { return self.minimizeWindow(); },
      maximize() { return self.maximizeWindow(); },
      isWebViewFocused() { return self.isWebViewFocused(); },
      setSheetOffset() {},
      webContents: {
        copy() { return ipcRenderer.send('window-exec-webcontents-action', 'copy'); },
        paste() { return ipcRenderer.send('window-exec-webcontents-action', 'paste'); },
        cut() { return ipcRenderer.send('window-exec-webcontents-action', 'cut'); },
        undo() { return ipcRenderer.send('window-exec-webcontents-action', 'undo'); },
        redo() { return ipcRenderer.send('window-exec-webcontents-action', 'redo'); },
        selectAll() { return ipcRenderer.send('window-exec-webcontents-action', 'selectAll'); },
        on() {},
        removeListener() {},
        send() {},
      }
    };

    // Also support Node-style on/removeListener with real listener tracking
    const nodeListeners = new Map();
    const origOn = shim.on.bind(shim);
    shim.on = function(eventName, listener) {
      if (!nodeListeners.has(eventName)) nodeListeners.set(eventName, new Map());
      const sub = origOn(eventName, listener);
      nodeListeners.get(eventName).set(listener, sub);
      return shim;
    };
    shim.removeListener = function(eventName, listener) {
      const m = nodeListeners.get(eventName);
      const sub = m && m.get(listener);
      if (sub && typeof sub.dispose === 'function') sub.dispose();
      if (m) m.delete(listener);
      return shim;
    };

    // @ts-ignore legacy compat
    this._windowShim = shim;
    return shim;
  }

  execWebContentsAction(action) {
    return ipcRenderer.send('window-exec-webcontents-action', action);
  }

  isWebViewFocused() {
    return ipcRenderer.sendSync('window-is-webview-focused');
  }

  closeWindow() {
    return ipcHelpers.call('window-method', 'close');
  }

  async getTemporaryWindowState() {
    const stateJSON = await ipcHelpers.call('get-temporary-window-state');
    return stateJSON && JSON.parse(stateJSON);
  }

  /**
   * @param {Object} state - The new window state.
   */
  setTemporaryWindowState(state) {
    return ipcHelpers.call('set-temporary-window-state', JSON.stringify(state));
  }

  /**
   * Gets the current window size.
   * @returns {Object} Object with width and height properties.
   */
  getWindowSize() {
    return ipcRenderer.sendSync('get-window-size');
  }

  /**
   * @param {number} width - Window width.
   * @param {number} height - Window height.
   */
  setWindowSize(width, height) {
    return ipcHelpers.call('set-window-size', width, height);
  }

  /**
   * Gets the current window position.
   * @returns {Object} Object with x and y properties.
   */
  getWindowPosition() {
    return ipcRenderer.sendSync('get-window-position');
  }

  /**
   * @param {number} x - Window x position.
   * @param {number} y - Window y position.
   */
  setWindowPosition(x, y) {
    return ipcHelpers.call('set-window-position', x, y);
  }

  centerWindow() {
    return ipcHelpers.call('center-window');
  }

  focusWindow() {
    return ipcHelpers.call('focus-window');
  }

  showWindow() {
    return ipcHelpers.call('show-window');
  }

  hideWindow() {
    return ipcHelpers.call('hide-window');
  }

  reloadWindow() {
    return ipcHelpers.call('window-method', 'reload');
  }

  restartApplication() {
    return ipcRenderer.send('restart-application');
  }

  minimizeWindow() {
    return ipcHelpers.call('window-method', 'minimize');
  }

  /**
   * Checks if the current window is maximized.
   * @returns {Boolean} True if maximized, false otherwise.
   */
  isWindowMaximized() {
    return ipcRenderer.sendSync('get-window-maximized');
  }

  maximizeWindow() {
    return ipcHelpers.call('window-method', 'maximize');
  }

  unmaximizeWindow() {
    return ipcHelpers.call('window-method', 'unmaximize');
  }

  /**
   * Checks if the current window is full screen.
   * @returns {Boolean} True if full screen, false otherwise.
   */
  isWindowFullScreen() {
    return ipcRenderer.sendSync('get-window-fullscreen');
  }

  /**
   * @param {boolean} [fullScreen=false] - Whether the window is full screen.
   */
  setWindowFullScreen(fullScreen = false) {
    return ipcHelpers.call('window-method', 'setFullScreen', fullScreen);
  }

  /**
   * @param {Function} callback - Called when entering full screen.
   */
  onDidEnterFullScreen(callback) {
    return ipcHelpers.on(ipcRenderer, 'did-enter-full-screen', callback);
  }

  /**
   * @param {Function} callback - Called when leaving full screen.
   */
  onDidLeaveFullScreen(callback) {
    return ipcHelpers.on(ipcRenderer, 'did-leave-full-screen', callback);
  }

  async openWindowDevTools() {
    // Defer DevTools interaction to the next tick, because using them during
    // event handling causes some wrong input events to be triggered on
    // `TextEditorComponent` (Ref.: https://github.com/atom/atom/issues/9697).
    await new Promise(process.nextTick);
    return ipcHelpers.call('window-method', 'openDevTools');
  }

  async closeWindowDevTools() {
    // Defer DevTools interaction to the next tick, because using them during
    // event handling causes some wrong input events to be triggered on
    // `TextEditorComponent` (Ref.: https://github.com/atom/atom/issues/9697).
    await new Promise(process.nextTick);
    return ipcHelpers.call('window-method', 'closeDevTools');
  }

  async toggleWindowDevTools() {
    // Defer DevTools interaction to the next tick, because using them during
    // event handling causes some wrong input events to be triggered on
    // `TextEditorComponent` (Ref.: https://github.com/atom/atom/issues/9697).
    await new Promise(process.nextTick);
    return ipcHelpers.call('window-method', 'toggleDevTools');
  }

  /**
   * @param {string} code - JavaScript code to execute.
   */
  executeJavaScriptInWindowDevTools(code) {
    return ipcRenderer.send('execute-javascript-in-dev-tools', code);
  }

  /**
   * @param {string} path - Path to close.
   */
  didClosePathWithWaitSession(path) {
    return ipcHelpers.call(
      'window-method',
      'didClosePathWithWaitSession',
      path
    );
  }

  /**
   * @param {boolean} edited - Whether the document is edited.
   */
  setWindowDocumentEdited(edited) {
    return ipcHelpers.call('window-method', 'setDocumentEdited', edited);
  }

  /**
   * @param {string} filename - Represented filename.
   */
  setRepresentedFilename(filename) {
    return ipcHelpers.call('window-method', 'setRepresentedFilename', filename);
  }

  /**
   * @param {string} filename - Recent document filename.
   */
  addRecentDocument(filename) {
    return ipcRenderer.send('add-recent-document', filename);
  }

  /**
   * @param {Array<string>} paths - Project root paths.
   */
  setProjectRoots(paths) {
    return ipcHelpers.call('window-method', 'setProjectRoots', paths);
  }

  /**
   * @param {boolean} autoHide - Whether the menu bar should be hidden.
   */
  setAutoHideWindowMenuBar(autoHide) {
    return ipcHelpers.call('window-method', 'setAutoHideMenuBar', autoHide);
  }

  /**
   * @param {boolean} visible - Whether the menu bar should be visible.
   */
  setWindowMenuBarVisibility(visible) {
    return ipcRenderer.sendSync('set-window-menubar-visibility', visible);
  }

  getPrimaryDisplayWorkAreaSize() {
    return ipcRenderer.sendSync('get-primary-display-work-area-size');
  }

  /**
   * @param {string} key - Preference key.
   * @param {string} type - Preference type.
   */
  getUserDefault(key, type) {
    return ipcRenderer.sendSync('get-system-preference', key, type);
  }

  async setUserSettings(config, configFilePath) {
    // @ts-ignore legacy compat
    this.pendingSettingsUpdateCount++;
    try {
      await ipcHelpers.call(
        'set-user-settings',
        JSON.stringify(config),
        configFilePath
      );
    } finally {
      // @ts-ignore legacy compat
      this.pendingSettingsUpdateCount--;
    }
  }

  /**
   * @param {Function} callback - Called when settings change.
   */
  onDidChangeUserSettings(callback) {
    return this.ipcMessageEmitter().on('did-change-user-settings', detail => {
      // @ts-ignore legacy compat
      if (this.pendingSettingsUpdateCount === 0) callback(detail);
    });
  }

  /**
   * @param {Function} callback - Called when settings fail to read.
   */
  onDidFailToReadUserSettings(callback) {
    return this.ipcMessageEmitter().on(
      'did-fail-to-read-user-setting',
      callback
    );
  }

  /**
   * @param {Object} options - Dialog options.
   * @param {Function} [callback] - Optional callback.
   */
  confirm(options, callback) {
    if (typeof callback === 'function') {
      // Async version: pass options directly to Electron but set sane defaults
      options = Object.assign(
        { type: 'info', normalizeAccessKeys: true },
        options
      );
      ipcRenderer.invoke('dialog-show-message-box', options).then(result => {
        callback(result.response, result.checkboxChecked);
      });
    } else {
      // Legacy sync version: options can only have `message`,
      // `detailedMessage` (optional), and buttons array or object (optional)
      let { message, detailedMessage, buttons } = options;

      let buttonLabels;
      if (!buttons) buttons = {};
      if (Array.isArray(buttons)) {
        buttonLabels = buttons;
      } else {
        buttonLabels = Object.keys(buttons);
      }

      ipcRenderer.invoke('dialog-show-message-box', {
        type: 'info',
        message,
        detail: detailedMessage,
        buttons: buttonLabels,
        normalizeAccessKeys: true
      }).then(result => {
        const chosen = result.response;
        if (Array.isArray(buttons)) {
          return callback(chosen);
        } else {
          const callback = buttons[buttonLabels[chosen]];
          if (typeof callback === 'function') return callback();
        }
      });
    }
  }

  /**
   * @param {Object} params - Dialog parameters.
   */
  showMessageDialog(params) {}

  /**
   * @param {Object} options - Save dialog options.
   * @param {Function} [callback] - Optional callback.
   */
  showSaveDialog(options, callback) {
    const promise = ipcRenderer.invoke('window-show-save-dialog', options);
    if (typeof callback === 'function') {
      return promise.then(({ filePath, bookmark }) => callback(filePath, bookmark));
    }
    return promise;
  }

  playBeepSound() {
    return shell.beep();
  }

  /**
   * @param {Function} callback - Called when opening locations.
   */
  onDidOpenLocations(callback) {
    return this.ipcMessageEmitter().on('open-locations', callback);
  }

  /**
   * @param {Function} callback - Called when an update is available.
   */
  onUpdateAvailable(callback) {
    // TODO: Yes, this is strange that `onUpdateAvailable` is listening for
    // `did-begin-downloading-update`. We currently have no mechanism to know
    // if there is an update, so begin of downloading is a good proxy.
    return this.ipcMessageEmitter().on(
      'did-begin-downloading-update',
      callback
    );
  }

  /**
   * @param {Function} callback - Called when downloading begins.
   */
  onDidBeginDownloadingUpdate(callback) {
    return this.onUpdateAvailable(callback);
  }

  /**
   * @param {Function} callback - Called when checking begins.
   */
  onDidBeginCheckingForUpdate(callback) {
    return this.ipcMessageEmitter().on('checking-for-update', callback);
  }

  /**
   * @param {Function} callback - Called when download completes.
   */
  onDidCompleteDownloadingUpdate(callback) {
    return this.ipcMessageEmitter().on('update-available', callback);
  }

  /**
   * @param {Function} callback - Called when update is not available.
   */
  onUpdateNotAvailable(callback) {
    return this.ipcMessageEmitter().on('update-not-available', callback);
  }

  /**
   * @param {Function} callback - Called on update error.
   */
  onUpdateError(callback) {
    return this.ipcMessageEmitter().on('update-error', callback);
  }

  /**
   * @param {Function} handler - Command handler.
   */
  onApplicationMenuCommand(handler) {
    const outerCallback = (event, ...args) => handler(...args);

    ipcRenderer.on('command', outerCallback);
    return new Disposable(() =>
      ipcRenderer.removeListener('command', outerCallback)
    );
  }

  /**
   * @param {Function} handler - Context menu command handler.
   */
  onContextMenuCommand(handler) {
    const outerCallback = (event, ...args) => handler(...args);

    ipcRenderer.on('context-command', outerCallback);
    return new Disposable(() =>
      ipcRenderer.removeListener('context-command', outerCallback)
    );
  }

  /**
   * @param {Function} handler - URI message handler.
   */
  onURIMessage(handler) {
    const outerCallback = (event, ...args) => handler(...args);

    ipcRenderer.on('uri-message', outerCallback);
    return new Disposable(() =>
      ipcRenderer.removeListener('uri-message', outerCallback)
    );
  }

  /**
   * @param {Function} callback - Called before unload.
   */
  onDidRequestUnload(callback) {
    const outerCallback = async (event, message) => {
      const shouldUnload = await callback(event);
      ipcRenderer.send('did-prepare-to-unload', shouldUnload);
    };

    ipcRenderer.on('prepare-to-unload', outerCallback);
    return new Disposable(() =>
      ipcRenderer.removeListener('prepare-to-unload', outerCallback)
    );
  }

  /**
   * @param {Function} callback - Called when history manager changes.
   */
  onDidChangeHistoryManager(callback) {
    const outerCallback = (event, message) => callback(event);

    ipcRenderer.on('did-change-history-manager', outerCallback);
    return new Disposable(() =>
      ipcRenderer.removeListener('did-change-history-manager', outerCallback)
    );
  }

  didChangeHistoryManager() {
    return ipcRenderer.send('did-change-history-manager');
  }

  /**
   * @param {string} url - URL to open externally.
   */
  openExternal(url) {
    return shell.openExternal(url);
  }

  checkForUpdate() {
    return ipcRenderer.send('command', 'application:check-for-update');
  }

  restartAndInstallUpdate() {
    return ipcRenderer.send('command', 'application:install-update');
  }

  getAutoUpdateManagerState() {
    return ipcRenderer.sendSync('get-auto-update-manager-state');
  }

  getAutoUpdateManagerErrorMessage() {
    return ipcRenderer.sendSync('get-auto-update-manager-error');
  }

  emitWillSavePath(path) {
    return ipcHelpers.call('will-save-path', path);
  }

  emitDidSavePath(path) {
    return ipcHelpers.call('did-save-path', path);
  }

  /**
   * @param {*} requestId - Request ID.
   * @param {string} url - URL to resolve.
   */
  resolveProxy(requestId, url) {
    return ipcRenderer.send('resolve-proxy', requestId, url);
  }

  /**
   * @param {Function} callback - Called when proxy resolves.
   */
  onDidResolveProxy(callback) {
    const outerCallback = (event, requestId, proxy) =>
      callback(requestId, proxy);

    ipcRenderer.on('did-resolve-proxy', outerCallback);
    return new Disposable(() =>
      ipcRenderer.removeListener('did-resolve-proxy', outerCallback)
    );
  }
};
