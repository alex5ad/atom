# TypeScript + Native/WASM Migration Plan

This fork uses a **mixed JS/TS** approach. The goal is to revive Atom as a modern, hackable editor without breaking its runtime.

## Current state

- Real `.ts` files are supported for migrated modules (transpiled via `sucrase` through `src/typescript.js` and main-process bootstrap hook in `src/main-process/main.js`).
- Run `npm run typecheck` (`tsc -p tsconfig.json --pretty false`, check-only, no emit). CI enforces typecheck.
- Prefer typed JSDoc/types for public APIs, config shapes, IPC payloads, and service boundaries.
- New/converted modules should use real `.ts` where the runtime loader is wired (main-process bootstrap + compile-cache transpiler).

**Currently in typecheck scope (green baseline):**
- `src/atom-paths.ts`
- `src/clipboard.ts`
- `src/buffered-process.ts`
- `src/command-installer.ts`
- `src/color.ts`
- `src/command-registry.ts`
- `src/config-schema.ts`
- `src/config-file.ts`
- `src/core-uri-handlers.ts`
- `src/crash-reporter-start.ts`
- `src/deprecated-syntax-selectors.ts`
- `src/decoration.ts`
- `src/deserializer-manager.ts`
- `src/electron-shims.ts`
- `src/state-store.ts`
- `src/storage-folder.ts`
- `src/wasm-text-scan.ts`
- `src/ipc-helpers.ts`
- `src/menu-helpers.ts`
- `src/application-delegate.ts`
- `src/default-directory-searcher.ts`
- `src/delegated-listener.ts`
- `src/file-system-blob-store.ts`
- `src/get-app-name.ts`
- `src/get-window-load-settings.ts`
- `src/get-release-channel.ts`
- `src/git-repository-provider.ts`
- `src/grammar-registry.ts`
- `src/package-manager.ts`
- `src/main-process/application-menu.ts`
- `src/main-process/atom-application.ts`
- `src/main-process/atom-window.ts`
- `src/main-process/auto-update-manager.ts`
- `src/main-process/auto-updater-win32.ts`
- `src/main-process/file-recovery-service.ts`
- `src/main-process/parse-command-line.ts`
- `src/main-process/start.ts`
- `src/main-process/win-powershell.ts`
- `src/main-process/win-shell.ts`
- `src/history-manager.ts`
- `src/notification.ts`
- `src/notification-manager.ts`
- `src/pane.ts`
- `src/pane-axis.ts`
- `src/pane-container.ts`
- `src/panel.ts`
- `src/panel-container.ts`
- `src/project.ts`
- `src/reopen-project-list-view.ts`
- `src/reopen-project-menu-manager.ts`
- `src/style-manager.ts`
- `src/title-bar.ts`
- `src/tooltip-manager.ts`
- `src/uri-handler-registry.ts`
