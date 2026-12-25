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
  // Drag-resize: { w } changes the width, { w, h } changes width+height and makes the
  // height manual, { autoH: true } hands the height back to the content again.
  resize: (size) => ipcRenderer.send('desktop:resize', size || {}),
  remove: () => ipcRenderer.send('desktop:remove'),
  setTop: (v) => ipcRenderer.send('desktop:top', Boolean(v)),
  refresh: () => ipcRenderer.send('desktop:refresh'),
  // Interactive widget cards: { blockIndex, action } is applied to widgets.json by main.
  action: (payload) => ipcRenderer.send('desktop:action', payload || {}),
  // Document widgets: read a text file from the media folder and click a ```widget
  // block inside it ({ url, blockIndex, action }) — main does the file I/O over IPC.
  readMedia: (url) => ipcRenderer.invoke('media:read', url),
  documentAction: (payload) => ipcRenderer.invoke('media:action', payload || {}),
});
