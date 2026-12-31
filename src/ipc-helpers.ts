// @ts-check
const { Disposable } = require('event-kit') as { Disposable: any };

let ipcRenderer: any = null;
let ipcMain: any = null;
let BrowserWindow: any = null;

let nextResponseChannelId = 0;

function on(emitter: any, eventName: string, callback: (...args: any[]) => void): any {
  emitter.on(eventName, callback);
  return new Disposable(() => emitter.removeListener(eventName, callback));
}

function call(channel: string, ...args: any[]): Promise<any> {
  if (!ipcRenderer) {
    ipcRenderer = (require('electron') as typeof import('electron')).ipcRenderer;
    ipcRenderer.setMaxListeners(20);
  }

  const responseChannel = `ipc-helpers-response-${nextResponseChannelId++}`;

  return new Promise(resolve => {
    ipcRenderer.on(responseChannel, (_event: any, result: any) => {
      ipcRenderer.removeAllListeners(responseChannel);
      resolve(result);
    });

    ipcRenderer.send(channel, responseChannel, ...args);
  });
}

function respondTo(channel: string, callback: (browserWindow: any, ...args: any[]) => any): any {
  if (!ipcMain) {
    const electron = require('electron') as typeof import('electron');
    ipcMain = (electron as any).ipcMain;
    BrowserWindow = (electron as any).BrowserWindow;
  }

  return on(ipcMain, channel, async (event: any, responseChannel: string, ...args: any[]) => {
    const browserWindow = BrowserWindow.fromWebContents(event.sender);
    const result = await callback(browserWindow, ...args);
    if (!event.sender.isDestroyed()) {
      event.sender.send(responseChannel, result);
    }
  });
}

module.exports = { on, call, respondTo };
