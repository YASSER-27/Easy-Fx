import { ElectronAPI } from '@electron-toolkit/preload'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      getFiles: () => Promise<any[]>
      importFile: (category: string) => Promise<{ success: boolean, files?: any[] }>
      deleteFile: (id: string) => Promise<any[]>
      exportFile: (id: string) => Promise<{ success: boolean }>
      copyFile: (id: string) => Promise<{ success: boolean }>
      dragFile: (id: string) => void
    }
  }
}
