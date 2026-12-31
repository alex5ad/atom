// @ts-check
const path = require('path') as typeof import('path');
const fs = require('fs-plus') as any;

class StorageFolder {
  path?: string;

  constructor(containingPath?: string | null) {
    if (containingPath) {
      this.path = path.join(containingPath, 'storage');
    }
  }

  store(name: string, object: unknown): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.path) return resolve();
      fs.writeFile(
        this.pathForKey(name),
        JSON.stringify(object),
        'utf8',
        (error: NodeJS.ErrnoException | null) => (error ? reject(error) : resolve())
      );
    });
  }

  load(name: string): Promise<any> {
    return new Promise(resolve => {
      if (!this.path) return resolve(null);
      const statePath = this.pathForKey(name);
      fs.readFile(statePath, 'utf8', (error: NodeJS.ErrnoException | null, stateString?: string) => {
        if (error && (error as any).code !== 'ENOENT') {
          console.warn(`Error reading state file: ${statePath}`, (error as any).stack, error);
        }
        if (!stateString) return resolve(null);
        try {
          resolve(JSON.parse(stateString));
        } catch (parseError: any) {
          console.warn(`Error parsing state file: ${statePath}`, parseError.stack, parseError);
          resolve(null);
        }
      });
    });
  }

  pathForKey(name: string): string {
    return path.join(this.getPath() as string, name);
  }

  getPath(): string | undefined {
    return this.path;
  }
}

module.exports = StorageFolder;
