'use strict';

const { contextBridge, ipcRenderer } = require('electron');

let meta = { appVersion: '1.2.0', userDataPath: '' };
try {
  meta = ipcRenderer.sendSync('umco:get-meta') || meta;
} catch {
  // Ignore sync IPC failures during shutdown
}

contextBridge.exposeInMainWorld('umcoDesktop', {
  isDesktop: true,
  platform: process.platform,
  appVersion: meta.appVersion,
  userDataPath: meta.userDataPath,
  notify: (title, body = '') => {
    try {
      ipcRenderer.send('umco:notify', { title, body });
    } catch {
      // Ignore notify errors
    }
  },
  openUserDataFolder: () => ipcRenderer.invoke('umco:open-data-folder'),
  openLogsFolder: () => ipcRenderer.invoke('umco:open-logs-folder'),
  backupDatabase: () => ipcRenderer.invoke('umco:backup-db'),
  windowAction: (action) => ipcRenderer.invoke('umco:window-action', action),
});
