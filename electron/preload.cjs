const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nexusDesktop', {
  isElectron: true,
  platform: process.platform,
  launchApp: (payload) => ipcRenderer.invoke('nexus:launch-app', payload),
  pickLocalApp: () => ipcRenderer.invoke('nexus:pick-local-app'),
  openExternal: (url) => ipcRenderer.invoke('nexus:open-external', url),
});
