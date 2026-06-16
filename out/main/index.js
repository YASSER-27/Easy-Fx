"use strict";
const electron = require("electron");
const path = require("path");
const utils = require("@electron-toolkit/utils");
const StoreModule = require("electron-store");
const fs = require("fs");
const crypto = require("crypto");
const url = require("url");
const icon = path.join(__dirname, "../../resources/icon.png");
electron.protocol.registerSchemesAsPrivileged([
  { scheme: "media", privileges: { bypassCSP: true, stream: true, supportFetchAPI: true, corsEnabled: true } }
]);
const StoreClass = StoreModule.default || StoreModule;
const store = new StoreClass({
  defaults: {
    files: []
  }
});
const appDataPath = electron.app.getPath("userData");
const hiddenMediaDir = path.join(appDataPath, "EasyFxMedia");
if (!fs.existsSync(hiddenMediaDir)) {
  fs.mkdirSync(hiddenMediaDir, { recursive: true });
}
function createWindow() {
  const mainWindow = new electron.BrowserWindow({
    title: "EasyFx",
    width: 1200,
    height: 600,
    show: false,
    backgroundColor: "#151515",
    autoHideMenuBar: true,
    ...process.platform === "linux" ? { icon } : {},
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      sandbox: false,
      webSecurity: false
      // allow reading local files directly via file:// protocol
    }
  });
  mainWindow.on("ready-to-show", () => {
    mainWindow.show();
  });
  mainWindow.webContents.setWindowOpenHandler((details) => {
    electron.shell.openExternal(details.url);
    return { action: "deny" };
  });
  if (utils.is.dev && process.env["ELECTRON_RENDERER_URL"]) {
    mainWindow.loadURL(process.env["ELECTRON_RENDERER_URL"]);
  } else {
    mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
}
electron.app.whenReady().then(() => {
  electron.protocol.handle("media", (request) => {
    try {
      const parsed = new URL(request.url);
      let filePath = decodeURIComponent(parsed.pathname);
      if (parsed.host) {
        filePath = parsed.host + ":" + filePath;
      }
      return electron.net.fetch(url.pathToFileURL(filePath).toString());
    } catch (err) {
      console.error("Failed to resolve media path:", err);
      return new Response("Error loading media resource", { status: 500 });
    }
  });
  utils.electronApp.setAppUserModelId("com.electron.easyfx");
  electron.app.on("browser-window-created", (_, window) => {
    utils.optimizer.watchWindowShortcuts(window);
  });
  electron.ipcMain.handle("get-files", () => {
    let bundledFiles = [];
    const bundledMediaDir = path.join(electron.app.getAppPath(), "resources", "media");
    if (fs.existsSync(bundledMediaDir)) {
      const scanDir = (dirPath, category) => {
        const entries = fs.readdirSync(dirPath, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dirPath, entry.name);
          if (entry.isDirectory()) {
            scanDir(fullPath, entry.name);
          } else {
            const ext = path.extname(entry.name).toLowerCase();
            if ([".mp4", ".webm", ".mkv", ".avi", ".mov", ".mp3", ".wav", ".ogg", ".png", ".jpg", ".jpeg", ".bmp", ".webp", ".gif"].includes(ext)) {
              const name = path.basename(entry.name, ext);
              const isVideo = [".mp4", ".webm", ".mkv", ".avi", ".mov"].includes(ext);
              const isImage = [".png", ".jpg", ".jpeg", ".bmp", ".webp", ".gif"].includes(ext);
              bundledFiles.push({
                id: fullPath,
                // Use path as ID for bundled files
                name,
                category,
                path: fullPath,
                type: isVideo ? "video" : isImage ? "image" : "audio",
                addedAt: 0,
                isBundled: true
              });
            }
          }
        }
      };
      const categories = fs.readdirSync(bundledMediaDir, { withFileTypes: true }).filter((d) => d.isDirectory());
      for (const cat of categories) {
        scanDir(path.join(bundledMediaDir, cat.name), cat.name);
      }
    }
    const savedFiles = store.get("files") || [];
    return [...bundledFiles, ...savedFiles];
  });
  electron.ipcMain.handle("import-file", async (_event, categoryName) => {
    const { canceled, filePaths } = await electron.dialog.showOpenDialog({
      properties: ["openFile", "multiSelections"],
      filters: [
        { name: "Media", extensions: ["mp4", "webm", "mp3", "wav", "ogg", "mkv", "avi", "mov", "png", "jpg", "jpeg", "bmp", "webp", "gif"] }
      ]
    });
    if (canceled || filePaths.length === 0) return { success: false };
    const savedFiles = store.get("files") || [];
    const newFiles = filePaths.map((filePath) => {
      const id = crypto.randomUUID();
      const ext = path.extname(filePath);
      const name = path.basename(filePath, ext);
      const isVideo = [".mp4", ".webm", ".mkv", ".avi", ".mov"].includes(ext.toLowerCase());
      const isImage = [".png", ".jpg", ".jpeg", ".bmp", ".webp", ".gif"].includes(ext.toLowerCase());
      const targetPath = path.join(hiddenMediaDir, `${id}${ext}`);
      fs.copyFileSync(filePath, targetPath);
      return {
        id,
        name,
        category: categoryName,
        path: targetPath,
        type: isVideo ? "video" : isImage ? "image" : "audio",
        addedAt: Date.now(),
        isBundled: false
      };
    });
    const updatedFiles = [...savedFiles, ...newFiles];
    store.set("files", updatedFiles);
    return { success: true };
  });
  electron.ipcMain.handle("delete-file", (_event, id) => {
    const files = store.get("files") || [];
    const fileIndex = files.findIndex((f) => f.id === id);
    if (fileIndex !== -1) {
      const file = files[fileIndex];
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
      files.splice(fileIndex, 1);
      store.set("files", files);
    }
    return { success: true };
  });
  electron.ipcMain.handle("export-file", async (_event, id) => {
    let fileToExport = null;
    if (fs.existsSync(id)) {
      fileToExport = { path: id, name: path.basename(id, path.extname(id)) };
    } else {
      const files = store.get("files") || [];
      fileToExport = files.find((f) => f.id === id);
    }
    if (!fileToExport) return { success: false };
    const ext = path.extname(fileToExport.path);
    const { canceled, filePath } = await electron.dialog.showSaveDialog({
      defaultPath: fileToExport.name + ext,
      filters: [{ name: "Media", extensions: [ext.replace(".", "")] }]
    });
    if (!canceled && filePath) {
      fs.copyFileSync(fileToExport.path, filePath);
      return { success: true };
    }
    return { success: false };
  });
  electron.ipcMain.handle("copy-to-clipboard", async (_event, id) => {
    let targetPath = id;
    if (!fs.existsSync(id)) {
      const files = store.get("files") || [];
      const file = files.find((f) => f.id === id);
      if (file) targetPath = file.path;
    }
    if (fs.existsSync(targetPath)) {
      const originalName = path.basename(targetPath);
      const tempPath = path.join(hiddenMediaDir, originalName);
      if (targetPath !== tempPath) {
        fs.copyFileSync(targetPath, tempPath);
      }
      const { exec } = require("child_process");
      const psPath = tempPath.replace(/'/g, "''");
      return new Promise((resolve) => {
        exec(
          `powershell -command "Set-Clipboard -Path '${psPath}'"`,
          (err) => {
            if (err) {
              console.error("Clipboard copy error:", err);
              resolve({ success: false });
            } else {
              resolve({ success: true });
            }
          }
        );
      });
    }
    return { success: false };
  });
  electron.ipcMain.on("drag-file", (_event, id) => {
    let targetPath = id;
    if (!fs.existsSync(id)) {
      const files = store.get("files") || [];
      const file = files.find((f) => f.id === id);
      if (file) targetPath = file.path;
    }
    if (fs.existsSync(targetPath)) {
      _event.sender.startDrag({
        file: targetPath,
        icon: path.join(__dirname, "../../resources/icon.png")
      });
    }
  });
  createWindow();
  electron.app.on("activate", function() {
    if (electron.BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
electron.app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    electron.app.quit();
  }
});
