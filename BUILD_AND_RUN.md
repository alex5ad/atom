# Building and running (Linux, source checkout)

This fork is stabilized on **Electron 29.0.0** with native modules rebuilt for that ABI.

## Prerequisites

- Node.js + npm
- Python 3 and a C/C++ toolchain (for native module rebuilds)
- Linux x64

## Clean build

```bash
git clone <this-fork-url>
cd atom
npm install --legacy-peer-deps --ignore-scripts
node node_modules/electron/install.js
./script/patch-native-modules.sh
```

Notes:
- `--ignore-scripts` avoids broken legacy install scripts during dependency install.
- `script/patch-native-modules.sh` applies Electron 29 / V8 compatibility patches to native deps, swaps in N-API `@pulsar-edit/pathwatcher`, and rebuilds native modules via `electron-rebuild`.
- If you run `npm install` again, re-run the two commands above (`electron/install.js` and the patch script), because installs can overwrite patched native modules.

## Run

```bash
./atom.sh
```

For a clean baseline without community packages:

```bash
./atom.sh --safe
```

## What was stabilized (non-UI)

- Electron 29 renderer compatibility (no `electron.remote`; `@electron/remote` wired for legacy packages).
- Native-module context-aware init fixes for Electron 29/Node 20.
- `@atom/watcher` V8 port heap-corruption fix.
- `tree-sitter` V8 backing-store lifetime/sandbox-safe fixes.
- `superstring` / `text-buffer` switched to Pulsar-maintained forks (`npm:@pulsar-edit/superstring@3.2.0`, `npm:@pulsar-edit/text-buffer@16.1.1`) to eliminate old V8-port crashes.
- `core.useTreeSitterParsers` defaults to `false` for stability (TextMate grammars).
- `apm` wrapper points to Pulsar package registry.
