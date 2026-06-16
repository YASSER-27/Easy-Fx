"use strict";
const electron = require("electron");
const preload = require("@electron-toolkit/preload");
const api = {
  getFiles: () => electron.ipcRenderer.invoke("get-files"),
  importFile: (category) => electron.ipcRenderer.invoke("import-file", category),
  deleteFile: (id) => electron.ipcRenderer.invoke("delete-file", id),
  exportFile: (id) => electron.ipcRenderer.invoke("export-file", id),
  copyToClipboard: (id) => electron.ipcRenderer.invoke("copy-to-clipboard", id),
  dragFile: (id) => electron.ipcRenderer.send("drag-file", id)
};
if (process.contextIsolated) {
  try {
    electron.contextBridge.exposeInMainWorld("electron", preload.electronAPI);
    electron.contextBridge.exposeInMainWorld("api", api);
  } catch (error) {
    console.error(error);
  }
} else {
  window.electron = preload.electronAPI;
  window.api = api;
}
