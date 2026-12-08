const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', Object.freeze({
  isDesktop: true,
  platform: process.platform,
  setFullscreen: (enabled) => ipcRenderer.invoke('bookworm:set-fullscreen', Boolean(enabled)),
  isFullscreen: () => ipcRenderer.invoke('bookworm:is-fullscreen'),
  quit: () => ipcRenderer.invoke('bookworm:quit'),
  onFullscreenChange: (callback) => {
    if (typeof callback !== 'function') throw new TypeError('A callback is required');
    const listener = (_event, enabled) => callback(Boolean(enabled));
    ipcRenderer.on('bookworm:fullscreen-changed', listener);
    return () => ipcRenderer.removeListener('bookworm:fullscreen-changed', listener);
  },
}));
