// @ts-check
const { dialog } = require('electron');
const crypto = require('crypto');
const Path = require('path');
const fs = require('fs-plus');
const mkdirp = require('mkdirp');

module.exports = class FileRecoveryService {
  constructor(recoveryDirectory) {
    // @ts-ignore legacy compat
    this.recoveryDirectory = recoveryDirectory;
    // @ts-ignore legacy compat
    this.recoveryFilesByFilePath = new Map();
    // @ts-ignore legacy compat
    this.recoveryFilesByWindow = new WeakMap();
    // @ts-ignore legacy compat
    this.windowsByRecoveryFile = new Map();
  }

  async willSavePath(window, path) {
    const stats = await tryStatFile(path);
    if (!stats) return;

    const recoveryPath = Path.join(
      // @ts-ignore legacy compat
      this.recoveryDirectory,
      RecoveryFile.fileNameForPath(path)
    );
    const recoveryFile =
      // @ts-ignore legacy compat
      this.recoveryFilesByFilePath.get(path) ||
      // @ts-ignore legacy compat
      new RecoveryFile(path, stats.mode, recoveryPath);

    try {
      await recoveryFile.retain();
    } catch (err) {
      console.log(
        `Couldn't retain ${recoveryFile.recoveryPath}. Code: ${
          err.code
        }. Message: ${err.message}`
      );
      return;
    }

    // @ts-ignore legacy compat
    if (!this.recoveryFilesByWindow.has(window)) {
      // @ts-ignore legacy compat
      this.recoveryFilesByWindow.set(window, new Set());
    }
    // @ts-ignore legacy compat
    if (!this.windowsByRecoveryFile.has(recoveryFile)) {
      // @ts-ignore legacy compat
      this.windowsByRecoveryFile.set(recoveryFile, new Set());
    }

    // @ts-ignore legacy compat
    this.recoveryFilesByWindow.get(window).add(recoveryFile);
    // @ts-ignore legacy compat
    this.windowsByRecoveryFile.get(recoveryFile).add(window);
    // @ts-ignore legacy compat
    this.recoveryFilesByFilePath.set(path, recoveryFile);
  }

  async didSavePath(window, path) {
    // @ts-ignore legacy compat
    const recoveryFile = this.recoveryFilesByFilePath.get(path);
    if (recoveryFile != null) {
      try {
        await recoveryFile.release();
      } catch (err) {
        console.log(
          `Couldn't release ${recoveryFile.recoveryPath}. Code: ${
            err.code
          }. Message: ${err.message}`
        );
      }
      // @ts-ignore legacy compat
      if (recoveryFile.isReleased()) this.recoveryFilesByFilePath.delete(path);
      // @ts-ignore legacy compat
      this.recoveryFilesByWindow.get(window).delete(recoveryFile);
      // @ts-ignore legacy compat
      this.windowsByRecoveryFile.get(recoveryFile).delete(window);
    }
  }

  async didCrashWindow(window) {
    // @ts-ignore legacy compat
    if (!this.recoveryFilesByWindow.has(window)) return;

    const promises = [];
    // @ts-ignore legacy compat
    for (const recoveryFile of this.recoveryFilesByWindow.get(window)) {
      promises.push(
        recoveryFile
          .recover()
          .catch(error => {
            const message = 'A file that Atom was saving could be corrupted';
            const detail =
              `Error ${error.code}. There was a crash while saving "${
                recoveryFile.originalPath
              }", so this file might be blank or corrupted.\n` +
              `Atom couldn't recover it automatically, but a recovery file has been saved at: "${
                recoveryFile.recoveryPath
              }".`;
            console.log(detail);
            dialog.showMessageBox(window, {
              type: 'info',
              buttons: ['OK'],
              message,
              detail
            });
          })
          .then(() => {
            // @ts-ignore legacy compat
            for (let window of this.windowsByRecoveryFile.get(recoveryFile)) {
              // @ts-ignore legacy compat
              this.recoveryFilesByWindow.get(window).delete(recoveryFile);
            }
            // @ts-ignore legacy compat
            this.windowsByRecoveryFile.delete(recoveryFile);
            // @ts-ignore legacy compat
            this.recoveryFilesByFilePath.delete(recoveryFile.originalPath);
          })
      );
    }

    await Promise.all(promises);
  }

  didCloseWindow(window) {
    // @ts-ignore legacy compat
    if (!this.recoveryFilesByWindow.has(window)) return;

    // @ts-ignore legacy compat
    for (let recoveryFile of this.recoveryFilesByWindow.get(window)) {
      // @ts-ignore legacy compat
      this.windowsByRecoveryFile.get(recoveryFile).delete(window);
    }
    // @ts-ignore legacy compat
    this.recoveryFilesByWindow.delete(window);
  }
};

class RecoveryFile {
  static fileNameForPath(path) {
    const extension = Path.extname(path);
    const basename = Path.basename(path, extension).substring(0, 34);
    const randomSuffix = crypto.randomBytes(3).toString('hex');
    return `${basename}-${randomSuffix}${extension}`;
  }

  constructor(originalPath, fileMode, recoveryPath) {
    // @ts-ignore legacy compat
    this.originalPath = originalPath;
    // @ts-ignore legacy compat
    this.fileMode = fileMode;
    // @ts-ignore legacy compat
    this.recoveryPath = recoveryPath;
    // @ts-ignore legacy compat
    this.refCount = 0;
  }

  async store() {
    // @ts-ignore legacy compat
    await copyFile(this.originalPath, this.recoveryPath, this.fileMode);
  }

  async recover() {
    // @ts-ignore legacy compat
    await copyFile(this.recoveryPath, this.originalPath, this.fileMode);
    await this.remove();
  }

  async remove() {
    return new Promise((resolve, reject) =>
      // @ts-ignore legacy compat
      fs.unlink(this.recoveryPath, error =>
        // @ts-ignore legacy compat
        error && error.code !== 'ENOENT' ? reject(error) : resolve()
      )
    );
  }

  async retain() {
    if (this.isReleased()) await this.store();
    // @ts-ignore legacy compat
    this.refCount++;
  }

  async release() {
    // @ts-ignore legacy compat
    this.refCount--;
    if (this.isReleased()) await this.remove();
  }

  isReleased() {
    // @ts-ignore legacy compat
    return this.refCount === 0;
  }
}

async function tryStatFile(path) {
  return new Promise((resolve, reject) =>
    fs.stat(path, (error, result) => resolve(error == null && result))
  );
}

async function copyFile(source, destination, mode) {
  return new Promise((resolve, reject) => {
    mkdirp(Path.dirname(destination), error => {
      if (error) return reject(error);
      const readStream = fs.createReadStream(source);
      readStream.on('error', reject).once('open', () => {
        const writeStream = fs.createWriteStream(destination, { mode });
        writeStream
          .on('error', reject)
          .on('open', () => readStream.pipe(writeStream))
          // @ts-ignore legacy compat
          .once('close', () => resolve());
      });
    });
  });
}
