// Preload for the amadeus-notes desktop widget renderer.
const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, fn) {
  const handler = (_event, ...args) => fn(...args);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.off(channel, handler);
}

contextBridge.exposeInMainWorld('amadeusNotes', {
  onState: (fn) => subscribe('desktop:state', fn),
  height: (h) => ipcRenderer.send('desktop:height', h),
  remove: () => ipcRenderer.send('desktop:remove'),
  setTop: (v) => ipcRenderer.send('desktop:top', Boolean(v)),
  refresh: () => ipcRenderer.send('desktop:refresh'),
  // Interactive widget cards: { blockIndex, action } is applied to widgets.json by main.
  action: (payload) => ipcRenderer.send('desktop:action', payload || {}),
});
