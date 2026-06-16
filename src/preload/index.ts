import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  getFiles: () => ipcRenderer.invoke('get-files'),
  importFile: (category: string) => ipcRenderer.invoke('import-file', category),
  deleteFile: (id: string) => ipcRenderer.invoke('delete-file', id),
  exportFile: (id: string) => ipcRenderer.invoke('export-file', id),
  copyToClipboard: (id: string) => ipcRenderer.invoke('copy-to-clipboard', id),
  dragFile: (id: string) => ipcRenderer.send('drag-file', id),
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
