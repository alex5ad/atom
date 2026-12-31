// @ts-check
const { ipcRenderer } = require('electron');

/** @type {any} */
let windowLoadSettings = null;

module.exports = () => {
  if (!windowLoadSettings) {
    windowLoadSettings = JSON.parse(
      ipcRenderer.sendSync('get-load-settings')
    );
  }
  return windowLoadSettings;
};
