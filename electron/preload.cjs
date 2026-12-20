const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nexusDesktop', {
  isElectron: true,
  platform: process.platform,
  launchApp: (payload) => ipcRenderer.invoke('nexus:launch-app', payload),
  pickLocalApp: () => ipcRenderer.invoke('nexus:pick-local-app'),
  openExternal: (url) => ipcRenderer.invoke('nexus:open-external', url),
  listIntegrations: () => ipcRenderer.invoke('nexus:integrations-list'),
  connectIntegration: (payload) => ipcRenderer.invoke('nexus:integrations-connect', payload),
  disconnectIntegration: (providerId) => ipcRenderer.invoke('nexus:integrations-disconnect', providerId),
  universalSearch: (payload) => ipcRenderer.invoke('nexus:universal-search', payload),
});
