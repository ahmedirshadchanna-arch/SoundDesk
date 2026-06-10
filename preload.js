const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Save audio file to PC
  saveFile: (arrayBuffer, filename, subfolder) => {
    return ipcRenderer.invoke('save-file', { buffer: arrayBuffer, filename, subfolder });
  },

  // Get the save directory paths
  getSavePath: () => ipcRenderer.invoke('get-save-path'),

  // Open recordings folder in Explorer
  openSaveFolder: (subfolder) => ipcRenderer.send('open-save-folder', subfolder || ''),

  // Auto-launch
  getAutoLaunch: () => ipcRenderer.invoke('get-autolaunch'),
  setAutoLaunch: (enabled) => ipcRenderer.send('set-autolaunch', enabled),

  // Update tray icon/tooltip with recording status
  updateTray: (status) => ipcRenderer.send('update-tray', status),

  // Show native Windows notification
  showNotification: (title, body) => ipcRenderer.send('show-notification', { title, body }),

  // Listen for tray menu actions
  onTrayAction: (callback) => {
    ipcRenderer.on('tray-action', (event, action) => callback(action));
  },

  // Show the window
  showWindow: () => ipcRenderer.send('show-window')
});
