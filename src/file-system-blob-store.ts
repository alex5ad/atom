// @ts-check
'use strict';

const fs = require('fs-plus');
const path = require('path');

module.exports = class FileSystemBlobStore {
  static load(directory) {
    let instance = new FileSystemBlobStore(directory);
    instance.load();
    return instance;
  }

  constructor(directory) {
    // @ts-ignore legacy compat
    this.blobFilename = path.join(directory, 'BLOB');
    // @ts-ignore legacy compat
    this.blobMapFilename = path.join(directory, 'MAP');
    // @ts-ignore legacy compat
    this.lockFilename = path.join(directory, 'LOCK');
    this.reset();
  }

  reset() {
    // @ts-ignore legacy compat
    this.inMemoryBlobs = new Map();
    // @ts-ignore legacy compat
    this.storedBlob = Buffer.alloc(0);
    // @ts-ignore legacy compat
    this.storedBlobMap = {};
    // @ts-ignore legacy compat
    this.usedKeys = new Set();
  }

  load() {
    // @ts-ignore legacy compat
    if (!fs.existsSync(this.blobMapFilename)) {
      return;
    }
    // @ts-ignore legacy compat
    if (!fs.existsSync(this.blobFilename)) {
      return;
    }

    try {
      // @ts-ignore legacy compat
      this.storedBlob = fs.readFileSync(this.blobFilename);
      // @ts-ignore legacy compat
      this.storedBlobMap = JSON.parse(fs.readFileSync(this.blobMapFilename));
    } catch (e) {
      this.reset();
    }
  }

  save() {
    let dump = this.getDump();
    // @ts-ignore legacy compat
    let blobToStore = Buffer.concat(dump[0]);
    let mapToStore = JSON.stringify(dump[1]);

    let acquiredLock = false;
    try {
      // @ts-ignore legacy compat
      fs.writeFileSync(this.lockFilename, 'LOCK', { flag: 'wx' });
      acquiredLock = true;

      // @ts-ignore legacy compat
      fs.writeFileSync(this.blobFilename, blobToStore);
      // @ts-ignore legacy compat
      fs.writeFileSync(this.blobMapFilename, mapToStore);
    } catch (error) {
      // Swallow the exception silently only if we fail to acquire the lock.
      if (error.code !== 'EEXIST') {
        throw error;
      }
    } finally {
      if (acquiredLock) {
        // @ts-ignore legacy compat
        fs.unlinkSync(this.lockFilename);
      }
    }
  }

  has(key) {
    return (
      // @ts-ignore legacy compat
      this.inMemoryBlobs.has(key) || this.storedBlobMap.hasOwnProperty(key)
    );
  }

  get(key) {
    if (this.has(key)) {
      // @ts-ignore legacy compat
      this.usedKeys.add(key);
      return this.getFromMemory(key) || this.getFromStorage(key);
    }
  }

  set(key, buffer) {
    // @ts-ignore legacy compat
    this.usedKeys.add(key);
    // @ts-ignore legacy compat
    return this.inMemoryBlobs.set(key, buffer);
  }

  delete(key) {
    // @ts-ignore legacy compat
    this.inMemoryBlobs.delete(key);
    // @ts-ignore legacy compat
    delete this.storedBlobMap[key];
  }

  getFromMemory(key) {
    // @ts-ignore legacy compat
    return this.inMemoryBlobs.get(key);
  }

  getFromStorage(key) {
    // @ts-ignore legacy compat
    if (!this.storedBlobMap[key]) {
      return;
    }

    // @ts-ignore legacy compat
    return this.storedBlob.slice.apply(
      // @ts-ignore legacy compat
      this.storedBlob,
      // @ts-ignore legacy compat
      this.storedBlobMap[key]
    );
  }

  getDump() {
    let buffers = [];
    let blobMap = {};
    let currentBufferStart = 0;

    function dump(key, getBufferByKey) {
      let buffer = getBufferByKey(key);
      buffers.push(buffer);
      blobMap[key] = [currentBufferStart, currentBufferStart + buffer.length];
      currentBufferStart += buffer.length;
    }

    // @ts-ignore legacy compat
    for (let key of this.inMemoryBlobs.keys()) {
      // @ts-ignore legacy compat
      if (this.usedKeys.has(key)) {
        dump(key, this.getFromMemory.bind(this));
      }
    }

    // @ts-ignore legacy compat
    for (let key of Object.keys(this.storedBlobMap)) {
      // @ts-ignore legacy compat
      if (!blobMap[key] && this.usedKeys.has(key)) {
        dump(key, this.getFromStorage.bind(this));
      }
    }

    return [buffers, blobMap];
  }
};
