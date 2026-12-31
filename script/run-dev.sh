#!/bin/bash
# Launch Atom from the source tree using the installed Electron binary.
set -e
cd "$(dirname "$0")/.."

case "$(uname -s)" in
  Darwin*)
    ELECTRON="node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"
    ;;
  MINGW*|MSYS*|CYGWIN*|Windows_NT)
    ELECTRON="node_modules/electron/dist/electron.exe"
    ;;
  *)
    ELECTRON="node_modules/electron/dist/electron"
    ;;
esac

if [ ! -x "$ELECTRON" ] && [ ! -f "$ELECTRON" ]; then
  echo "Electron binary missing; run: node node_modules/electron/install.js"
  exit 1
fi

exec "$ELECTRON" src/main-process/main.js --dev "$@"
