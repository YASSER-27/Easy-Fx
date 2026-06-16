import { app, shell, BrowserWindow, ipcMain, dialog, protocol, net } from 'electron'
import { join, basename, extname } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import StoreModule from 'electron-store'
import fs from 'fs'
import crypto from 'crypto'
import { pathToFileURL } from 'url'

// Register privileged scheme for media loading (specifically inside ASAR)
protocol.registerSchemesAsPrivileged([
  { scheme: 'media', privileges: { bypassCSP: true, stream: true, supportFetchAPI: true, corsEnabled: true } }
])

import icon from '../../resources/icon.png?asset'

// Initialize Store
const StoreClass = (StoreModule as any).default || StoreModule
const store = new StoreClass({
  defaults: {
    files: []
  }
})

// Ensure hidden app data directory exists
const appDataPath = app.getPath('userData')
const hiddenMediaDir = join(appDataPath, 'EasyFxMedia')

if (!fs.existsSync(hiddenMediaDir)) {
  fs.mkdirSync(hiddenMediaDir, { recursive: true })
}

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    title: 'EasyFx',
    width: 1200,
    height: 600,
    show: false,
    backgroundColor: '#151515',
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      webSecurity: false // allow reading local files directly via file:// protocol
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}


app.whenReady().then(() => {
  // Register media protocol handler to serve local/ASAR files
  protocol.handle('media', (request) => {
    try {
      const parsed = new URL(request.url)
      let filePath = decodeURIComponent(parsed.pathname)
      // On Windows, reconstruct the drive letter from hostname (e.g. 'c' or 'C')
      if (parsed.host) {
        filePath = parsed.host + ':' + filePath
      }
      return net.fetch(pathToFileURL(filePath).toString())
    } catch (err) {
      console.error('Failed to resolve media path:', err)
      return new Response('Error loading media resource', { status: 500 })
    }
  })

  electronApp.setAppUserModelId('com.electron.easyfx')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC Handlers
  ipcMain.handle('get-files', () => {
    let bundledFiles: any[] = []
    const bundledMediaDir = join(app.getAppPath(), 'resources', 'media')
    
    if (fs.existsSync(bundledMediaDir)) {
      const scanDir = (dirPath: string, category: string) => {
        const entries = fs.readdirSync(dirPath, { withFileTypes: true })
        for (const entry of entries) {
          const fullPath = join(dirPath, entry.name)
          if (entry.isDirectory()) {
            scanDir(fullPath, entry.name) // Use subfolder name as category
          } else {
            const ext = extname(entry.name).toLowerCase()
            if (['.mp4', '.webm', '.mkv', '.avi', '.mov', '.mp3', '.wav', '.ogg', '.png', '.jpg', '.jpeg', '.bmp', '.webp', '.gif'].includes(ext)) {
              const name = basename(entry.name, ext)
              const isVideo = ['.mp4', '.webm', '.mkv', '.avi', '.mov'].includes(ext)
              const isImage = ['.png', '.jpg', '.jpeg', '.bmp', '.webp', '.gif'].includes(ext)
              bundledFiles.push({
                id: fullPath, // Use path as ID for bundled files
                name,
                category,
                path: fullPath,
                type: isVideo ? 'video' : isImage ? 'image' : 'audio',
                addedAt: 0,
                isBundled: true
              })
            }
          }
        }
      }
      // Top level folders in media are categories
      const categories = fs.readdirSync(bundledMediaDir, { withFileTypes: true }).filter(d => d.isDirectory())
      for (const cat of categories) {
        scanDir(join(bundledMediaDir, cat.name), cat.name)
      }
    }

    const savedFiles = store.get('files') || []
    return [...bundledFiles, ...savedFiles]
  })

  ipcMain.handle('import-file', async (_event, categoryName) => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Media', extensions: ['mp4', 'webm', 'mp3', 'wav', 'ogg', 'mkv', 'avi', 'mov', 'png', 'jpg', 'jpeg', 'bmp', 'webp', 'gif'] }
      ]
    })
    
    if (canceled || filePaths.length === 0) return { success: false }

    const savedFiles: any[] = store.get('files') as any[] || []
    
    const newFiles = filePaths.map(filePath => {
      const id = crypto.randomUUID()
      const ext = extname(filePath)
      const name = basename(filePath, ext)
      const isVideo = ['.mp4', '.webm', '.mkv', '.avi', '.mov'].includes(ext.toLowerCase())
      const isImage = ['.png', '.jpg', '.jpeg', '.bmp', '.webp', '.gif'].includes(ext.toLowerCase())
      
      const targetPath = join(hiddenMediaDir, `${id}${ext}`)
      fs.copyFileSync(filePath, targetPath)
      
      return {
        id,
        name,
        category: categoryName,
        path: targetPath,
        type: isVideo ? 'video' : isImage ? 'image' : 'audio',
        addedAt: Date.now(),
        isBundled: false
      }
    })

    const updatedFiles = [...savedFiles, ...newFiles]
    store.set('files', updatedFiles)
    
    // We don't return the files here anymore since the UI calls get-files, just success
    return { success: true }
  })

  ipcMain.handle('delete-file', (_event, id) => {
    const files = store.get('files') as any[] || []
    const fileIndex = files.findIndex(f => f.id === id)
    if (fileIndex !== -1) {
      const file = files[fileIndex]
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path)
      }
      files.splice(fileIndex, 1)
      store.set('files', files)
    }
    // Note: Bundled files cannot be deleted locally, so we only try to delete imported ones.
    return { success: true }
  })

  ipcMain.handle('export-file', async (_event, id) => {
    let fileToExport: any = null
    
    // Check bundled first by ID
    if (fs.existsSync(id)) {
       fileToExport = { path: id, name: basename(id, extname(id)) }
    } else {
       const files = store.get('files') as any[] || []
       fileToExport = files.find(f => f.id === id)
    }

    if (!fileToExport) return { success: false }

    const ext = extname(fileToExport.path)
    const { canceled, filePath } = await dialog.showSaveDialog({
      defaultPath: fileToExport.name + ext,
      filters: [{ name: 'Media', extensions: [ext.replace('.', '')] }]
    })

    if (!canceled && filePath) {
      fs.copyFileSync(fileToExport.path, filePath)
      return { success: true }
    }
    return { success: false }
  })

  ipcMain.handle('copy-to-clipboard', async (_event, id) => {
    let targetPath = id
    if (!fs.existsSync(id)) {
      const files = store.get('files') as any[] || []
      const file = files.find(f => f.id === id)
      if (file) targetPath = file.path
    }

    if (fs.existsSync(targetPath)) {
      // Copy file to temp location (outside asar) with original name
      const originalName = basename(targetPath)
      const tempPath = join(hiddenMediaDir, originalName)
      if (targetPath !== tempPath) {
        fs.copyFileSync(targetPath, tempPath)
      }

      // Use PowerShell to copy the file to Windows clipboard (real file copy)
      const { exec } = require('child_process')
      const psPath = tempPath.replace(/'/g, "''")
      return new Promise((resolve) => {
        exec(
          `powershell -command "Set-Clipboard -Path '${psPath}'"`,
          (err: any) => {
            if (err) {
              console.error('Clipboard copy error:', err)
              resolve({ success: false })
            } else {
              resolve({ success: true })
            }
          }
        )
      })
    }
    return { success: false }
  })

  ipcMain.on('drag-file', (_event, id) => {
    let targetPath = id
    if (!fs.existsSync(id)) {
      const files = store.get('files') as any[] || []
      const file = files.find(f => f.id === id)
      if (file) targetPath = file.path
    }

    if (fs.existsSync(targetPath)) {
      _event.sender.startDrag({
        file: targetPath,
        icon: join(__dirname, '../../resources/icon.png')
      })
    }
  })

  createWindow()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
