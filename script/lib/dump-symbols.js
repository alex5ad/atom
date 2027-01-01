'use strict';

const fs = require('fs-extra');
const glob = require('glob');
const path = require('path');

const CONFIG = require('../config');

// minidump ships dump_syms only for some platform/arch combinations (for
// example darwin-x64 but not darwin-arm64). Skip symbol dumping when the
// helper is unavailable instead of letting a spawn ENOENT fail the build.
const minidumpEntryPath = require.resolve('minidump');
const minidumpPackageRoot = path.dirname(path.dirname(minidumpEntryPath));
const dumpSymsPath = path.join(
  minidumpPackageRoot,
  'bin',
  `${process.platform}-${process.arch}`,
  process.platform === 'win32' ? 'dump_syms.exe' : 'dump_syms'
);

module.exports = function() {
  if (process.platform === 'win32') {
    console.log(
      'Skipping symbol dumping because minidump is not supported on Windows'
        .gray
    );
    return Promise.resolve();
  } else {
    console.log(`Dumping symbols in ${CONFIG.symbolsPath}`);
    const binaryPaths = glob.sync(
      path.join(CONFIG.intermediateAppPath, 'node_modules', '**', '*.node')
    );
    return Promise.all(binaryPaths.map(dumpSymbol));
  }
};

function dumpSymbol(binaryPath) {
  const minidump = require('minidump');

  if (!fs.existsSync(dumpSymsPath)) {
    console.warn(
      'Skipping symbol dump for',
      binaryPath,
      `- dump_syms not available for ${process.platform}-${process.arch}`
    );
    return Promise.resolve();
  }

  return new Promise(function(resolve, reject) {
    minidump.dumpSymbol(binaryPath, function(error, content) {
      if (error) {
        // Symbol dumping is a debugging aid. Some binaries (and some
        // minidump/Electron combinations) cannot produce a symbol file;
        // log it and keep the build/artifact going instead of failing the
        // entire release.
        if (process.platform !== 'win32' && binaryPath.match(/fswin.node/))
          return resolve();
        console.warn('Skipping symbol dump for', binaryPath, '-', error);
        return resolve();
      } else {
        const moduleLine = /MODULE [^ ]+ [^ ]+ ([0-9A-F]+) (.*)\n/.exec(
          content
        );
        if (moduleLine.length !== 3) {
          console.warn(
            'Skipping symbol dump for',
            binaryPath,
            '- invalid minidump output'
          );
          return resolve();
        } else {
          const filename = moduleLine[2];
          const symbolDirPath = path.join(
            CONFIG.symbolsPath,
            filename,
            moduleLine[1]
          );
          const symbolFilePath = path.join(symbolDirPath, `${filename}.sym`);
          fs.mkdirpSync(symbolDirPath);
          fs.writeFileSync(symbolFilePath, content);
          resolve();
        }
      }
    });
  });
}
