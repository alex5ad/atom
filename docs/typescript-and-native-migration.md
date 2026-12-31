# TypeScript + Native/WASM Migration Plan

This fork uses a **mixed JS/TS** approach. The goal is to revive Atom as a modern, hackable editor without breaking its runtime.

## Current state

- Real `.ts` files are supported for migrated modules (transpiled via `sucrase` through `src/typescript.js` and main-process bootstrap hook in `src/main-process/main.js`).
- Run `npm run typecheck` (`tsc -p tsconfig.json --pretty false`, check-only, no emit).
- Prefer typed JSDoc/types for public APIs, config shapes, IPC payloads, and service boundaries.

**Currently in typecheck scope (green baseline):**
- `src/command-registry.ts`
- `src/config-file.ts`
- `src/crash-reporter-start.ts`
- `src/deserializer-manager.ts`
- `src/ipc-helpers.ts`
- `src/menu-helpers.ts`
- `src/module-cache.ts`
- `src/native-compile-cache.ts`
- `src/notification-manager.ts`
- `src/storage-folder.ts`
- `src/style-manager.ts`
- `src/uri-handler-registry.ts`
- `src/wasm-text-scan.ts`
- `src/application-delegate.ts`
- `src/get-window-load-settings.ts`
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

## Next good TS targets

Small, logic-heavy modules with clear inputs/outputs:

- `src/config-schema.js` (data shape/types)
- `src/main-process/parse-command-line.ts`
- `src/uri-handler-registry.ts`
- `src/command-registry.ts` (incremental)
- `src/config.js` (incremental)
- `src/notification-manager.ts`
- More `src/main-process/*` helpers

Process: add `// @ts-check`, add to `tsconfig.json`, fix real types, use `// @ts-ignore legacy compat` only for unavoidable legacy gaps, keep `npm run typecheck` green.

## New code (later / going forward)

- **New modules:** write as TS-ready. Prefer real `.ts` once the build/loader is wired; until then use `.js` + `// @ts-check` + JSDoc typedefs.
- **New perf helpers:** put pure scan/math/transform logic behind small APIs (JS fallback + WASM/Rust implementation behind a feature flag).
- **Native/WASM bindings:** keep a narrow JS/TS wrapper (`src/wasm-text-scan.ts` pattern) so the editor calls a stable API, not raw WASM glue.
- **Types:** add shared `.d.ts`/typedefs for window load settings, IPC messages, package metadata, and config values.

## Avoid / last

- **CoffeeScript (`*.coffee`)**: migrate to JS first (or leave stable), then type.
- **Large legacy DOM/editor core** (`src/text-editor-component.js`, old view code) until boundaries/types exist; do small extracted helpers instead.
- **External bundled package repos** (e.g. settings-view as git dep): patch/fork deliberately; don’t mix into core TS migration.
- **Blind rewrites**: no big-bang `.ts` rename or WASM swap without profiling and a fallback.

## Native / WASM / Rust direction

- **Keep/upgrade existing native fast paths:** `superstring`, `oniguruma`, `tree-sitter`, `@atom/fuzzy-native`, `@pulsar-edit/pathwatcher`, `keyboard-layout`, `git-utils`/`fs-admin`.
- **WASM/Rust candidates (profiled first):**
  1. TextMate tokenization/scanning (`src/text-mate-language-mode.ts`) — pure CPU scanning.
  2. Editor layout/soft-wrap math (`src/text-editor-component.js`) — pure compute, DOM stays in JS.
- **Scaffold:** `native/wasm/text-scan/` (Rust crate) + `src/wasm-text-scan.ts` (JS/WASM loader, JS fallback).
- **Rule:** measure first, ship behind a feature flag, keep JS fallback, then default on when stable.
