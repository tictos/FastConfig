const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fastconfigDesktop', {
  platform: process.platform,
  setTheme: (theme) => {
    if (theme === 'light' || theme === 'dark') {
      ipcRenderer.send('fastconfig:set-theme', theme);
    }
  },
});
