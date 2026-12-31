// @ts-check
const { ipcRenderer } = require('electron') as typeof import('electron');

export interface WindowLoadSettings {
  [key: string]: any;
}

let windowLoadSettings: WindowLoadSettings | null = null;

function getWindowLoadSettings(): WindowLoadSettings {
  if (!windowLoadSettings) {
    windowLoadSettings = JSON.parse(ipcRenderer.sendSync('get-load-settings')) as WindowLoadSettings;
  }
  return windowLoadSettings;
}

module.exports = getWindowLoadSettings;
