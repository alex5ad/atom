# Atom Codebase Upgrade Analysis and Plan - Updated

## Current State Analysis

**Version:** Atom 1.65.0-dev based on Electron 11.5.0 (released ~2020)

### Key Changes Completed:

1. **Electron version upgraded** from `11.5.0` to `29.0.0` in `package.json`
2. **`enableRemoteModule: false`** set in `atom-window.js` webPreferences
3. **`remote` module eliminated** from renderer process code
4. **IPC bridge established** between renderer and main process

### Files Modified (9 files):

#### 1. `package.json`
- Updated `electronVersion` from `"11.5.0"` to `"29.0.0"`

#### 2. `src/main-process/atom-window.js`
- Set `enableRemoteModule: false` (Electron 17+ default)
- Kept `nodeIntegration: true` for backward compatibility while gradually migrating

#### 3. `src/main-process/atom-application.js`
- Added IPC handlers to expose Electron APIs to renderer processes:
  - `get-electron-app` → returns `app` object
  - `get-current-window` → returns native window
  - `get-window-size`, `get-window-position`
  - `get-window-maximized`, `get-window-fullscreen`
  - `set-window-menubar-visibility`
  - `get-primary-display-work-area-size`
  - `get-system-preference`
  - `dialog-show-message-box`

#### 4. `src/application-delegate.js`
- **Completely refactored** to use IPC instead of `remote` module
- Removed `remote` import entirely
- All `remote.*` calls replaced with `ipcRenderer.sendSync()` calls
- `confirm()` dialog replaced with IPC `dialog-show-message-box`
- `playBeepSound()` uses `shell.beep()` 
- `openExternal(url)` uses `shell.openExternal(url)`

#### 5. `src/reopen-project-menu-manager.js`
- Removed `require('electron').remote.app` usage
- Now uses `ipcRenderer.sendSync('get-electron-app')` for Windows jump list

#### 6. `src/get-window-load-settings.js`
- Replaced `remote.getCurrentWindow()` with `ipcRenderer.sendSync('get-current-window')`

#### 7. `src/context-menu-manager.coffee` (CoffeeScript)
- Replaced `{remote} = require 'electron'` with `{ipcRenderer} = require 'electron'`
- `remote.getCurrentWindow().emit('context-menu', ...)` → `ipcRenderer.send 'context-menu', ...`

#### 8. `src/initialize-test-window.js`
- Removed `remote` import
- `remote.app.emit('will-quit')` → `ipcRenderer.sendSync('get-electron-app').emit('will-quit')` + `process.exit()`
- `remote.process.stdout/stderr` → native `process.stdout/stderr` (already available)
- `remote.getCurrentWindow().show()` → `ipcRenderer.sendSync('get-current-window').show()`

#### 9. `src/initialize-benchmark-window.js`
- Removed `remote` import
- `remote.process.stdout/stderr` → native `process.stdout/stderr`
- `remote.getCurrentWindow().show()` → `ipcRenderer.sendSync('get-current-window').show()`
- `remote.app.emit('will-quit')` → `ipcRenderer.sendSync('get-electron-app').emit('will-quit')` + `process.exit()`

#### 10. `src/electron-shims.js`
- Made `remote` patches conditional (only apply if `electron.remote` exists)
- In Electron 17+, `remote` is removed, so patches are no-ops
- `ipcRenderer.sendChannel` patch kept for backward compatibility

### Dependency Status

**Electron 11.5.0 → 29.0.0** provides:
- Chromium 105+ (vs 83 in Electron 11)
- V8 10.0+ (vs 7.0 in Electron 11)
- Modern web API support
- Security patches
- Better Wayland support on Linux

**Non-git packages updated** via `npm install --legacy-peer-deps`:
- Many dev dependencies updated to latest compatible versions
- Some deprecation warnings resolved

**Git-based packages** (20+ packages) remain at original commits due to npm git fetch restrictions. These may need manual updating or `npm install` with git access.

### Remaining Work Items

| Priority | Task | Status |
|----------|------|--------|
| High | Test app launches with Electron 29 | Not yet tested |
| High | Ensure all IPC handlers work correctly | In progress |
| Medium | Update native modules for Electron 29 (`electron-rebuild`) | Not done |
| Medium | Update tree-sitter and other native deps | Not done |
| Low | Test all packages load correctly | Not done |
| Low | Fix any remaining compatibility issues | Ongoing |

### Testing Recommendations

1. **Smoke test:** `atom --version` should show Electron 29.x
2. **Basic functionality:** Open/create/save files
3. **Menu systems:** Context menu, command palette, settings view
4. **Platform tests:** macOS window controls, Windows jump list, Linux desktop integration
5. **Spec run:** `script/test` or `script/benchmarks`

### Performance Expectations

After Electron 11 → 29 upgrade:
- **Startup time:** Slightly improved (newer Chromium init)
- **Memory usage:** Similar or slightly higher (more features)
- **Security:** significantly improved (many CVEs patched)
- **Web compatibility:** Much better (modern CSS/JS support)
- **Wayland:** Better support on Linux

### Tauri Consideration

If the goal is reducing embedded framework size:
- **Tauri** would replace Chromium with system WebKit
- **Estimated effort:** 40-80+ hours for this codebase
- **Trade-off:** Massive rewrite vs incremental Electron upgrade
- **Recommendation:** Stick with Electron upgrade for this cycle

---
*Plan updated reflecting changes completed through Electron 11→29 migration with remote module elimination.*