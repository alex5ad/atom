# TypeScript + Native/WASM Migration Plan

This fork uses a **mixed JS/TS** approach. The goal is to revive Atom as a modern, hackable editor without breaking its runtime.

## Use now (safe, already supported)

- Keep existing `.js` files, add `// @ts-check` + JSDoc types, and include them in `tsconfig.json`.
- Run `npm run typecheck` (`tsc -p tsconfig.json --pretty false`, check-only, no emit).
- Prefer typed JSDoc for public APIs, config shapes, IPC payloads, and service boundaries.

**Currently in typecheck scope (green baseline):**
- `src/command-registry.js`
- `src/config-file.js`
- `src/crash-reporter-start.js`
- `src/deserializer-manager.js`
- `src/ipc-helpers.js`
- `src/menu-helpers.js`
- `src/module-cache.js`
- `src/native-compile-cache.js`
- `src/notification-manager.js`
- `src/storage-folder.js`
- `src/style-manager.js`
- `src/uri-handler-registry.js`
- `src/wasm-text-scan.js`
- `src/application-delegate.js`
- `src/get-window-load-settings.js`
- `src/package-manager.js`
- `src/main-process/application-menu.js`
- `src/main-process/atom-application.js`
- `src/main-process/atom-window.js`
- `src/main-process/auto-update-manager.js`
- `src/main-process/auto-updater-win32.js`
- `src/main-process/file-recovery-service.js`
- `src/main-process/parse-command-line.js`
- `src/main-process/start.js`
- `src/main-process/win-powershell.js`
- `src/main-process/win-shell.js`

## Next good TS targets

Small, logic-heavy modules with clear inputs/outputs:

- `src/config-schema.js` (data shape/types)
- `src/main-process/parse-command-line.js`
- `src/uri-handler-registry.js`
- `src/command-registry.js` (incremental)
- `src/config.js` (incremental)
- `src/notification-manager.js`
- More `src/main-process/*` helpers

Process: add `// @ts-check`, add to `tsconfig.json`, fix real types, use `// @ts-ignore legacy compat` only for unavoidable legacy gaps, keep `npm run typecheck` green.

## New code (later / going forward)

- **New modules:** write as TS-ready. Prefer real `.ts` once the build/loader is wired; until then use `.js` + `// @ts-check` + JSDoc typedefs.
- **New perf helpers:** put pure scan/math/transform logic behind small APIs (JS fallback + WASM/Rust implementation behind a feature flag).
- **Native/WASM bindings:** keep a narrow JS/TS wrapper (`src/wasm-text-scan.js` pattern) so the editor calls a stable API, not raw WASM glue.
- **Types:** add shared `.d.ts`/typedefs for window load settings, IPC messages, package metadata, and config values.

## Avoid / last

- **CoffeeScript (`*.coffee`)**: migrate to JS first (or leave stable), then type.
- **Large legacy DOM/editor core** (`src/text-editor-component.js`, old view code) until boundaries/types exist; do small extracted helpers instead.
- **External bundled package repos** (e.g. settings-view as git dep): patch/fork deliberately; don’t mix into core TS migration.
- **Blind rewrites**: no big-bang `.ts` rename or WASM swap without profiling and a fallback.

## Native / WASM / Rust direction

- **Keep/upgrade existing native fast paths:** `superstring`, `oniguruma`, `tree-sitter`, `@atom/fuzzy-native`, `@pulsar-edit/pathwatcher`, `keyboard-layout`, `git-utils`/`fs-admin`.
- **WASM/Rust candidates (profiled first):**
  1. TextMate tokenization/scanning (`src/text-mate-language-mode.js`) — pure CPU scanning.
  2. Editor layout/soft-wrap math (`src/text-editor-component.js`) — pure compute, DOM stays in JS.
- **Scaffold:** `native/wasm/text-scan/` (Rust crate) + `src/wasm-text-scan.js` (JS/WASM loader, JS fallback).
- **Rule:** measure first, ship behind a feature flag, keep JS fallback, then default on when stable.
