const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('writegenDesktop', {
  version: '1.0.0',
  platform: process.platform,
  getInfo: () => ipcRenderer.invoke('writegen:get-info'),
  setServerUrl: (url) => ipcRenderer.invoke('writegen:set-server-url', url),
  checkForUpdates: () => ipcRenderer.invoke('writegen:check-updates'),
});
