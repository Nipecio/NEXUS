const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nexusDesktop', {
  isElectron: true,
  platform: process.platform,
  launchApp: (payload) => ipcRenderer.invoke('nexus:launch-app', payload),
});
