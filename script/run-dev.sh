#!/bin/bash
# Launch Atom from the source tree using the installed Electron 29 binary.
set -e
cd "$(dirname "$0")/.."

ELECTRON="node_modules/electron/dist/electron"
if [ ! -x "$ELECTRON" ]; then
  echo "Electron binary missing; extracting cached artifact..."
  CACHE=$(find "$HOME/.cache/electron" -name "electron-v29.0.0-linux-x64.zip" 2>/dev/null | head -1)
  if [ -n "$CACHE" ]; then
    mkdir -p node_modules/electron/dist
    unzip -o -q "$CACHE" -d node_modules/electron/dist
    printf 'electron' > node_modules/electron/path.txt
  else
    echo "Run: node node_modules/electron/install.js"
    exit 1
  fi
fi

exec "$ELECTRON" src/main-process/main.js --dev "$@"
