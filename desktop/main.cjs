const { app, BrowserWindow, ipcMain, Menu, shell, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const { autoUpdater } = require('electron-updater');

const DEFAULT_SERVER_URL =
  process.env.WRITEGEN_SERVER_URL ||
  'https://ais-pre-spllwrub4c4fwrtitb2zxc-1035011704711.asia-southeast1.run.app';

const SETTINGS_FILE = path.join(app.getPath('userData'), 'writegen-settings.json');

function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const raw = fs.readFileSync(SETTINGS_FILE, 'utf8');
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error('Failed to read desktop settings:', err);
  }
  return { serverUrl: DEFAULT_SERVER_URL };
}

function saveSettings(next) {
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to persist desktop settings:', err);
  }
}

function isAllowedServerUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

let mainWindow = null;

function createMainWindow() {
  const settings = loadSettings();
  const targetUrl = isAllowedServerUrl(settings.serverUrl)
    ? settings.serverUrl
    : DEFAULT_SERVER_URL;

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'WRITEGEN AI — Your All-in-One AI Writing Assistant',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    autoHideMenuBar: true,
    backgroundColor: '#0f172a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      partition: 'persist:writegen',
    },
  });

  // Restrict external links to default OS browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' && parsed.hostname.includes('google.com')) {
        // Allow OAuth popups in controlled child window
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 520,
            height: 680,
            webPreferences: {
              contextIsolation: true,
              nodeIntegration: false,
              sandbox: true,
              partition: 'persist:writegen',
            },
          },
        };
      }
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        void shell.openExternal(url);
      }
    } catch {
      // Ignore malformed URLs
    }
    return { action: 'deny' };
  });

  mainWindow.loadURL(targetUrl).catch((err) => {
    console.error('Failed to load WRITEGEN AI URL:', err);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Configure application menu
function setupMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Reload Workspace',
          accelerator: 'CmdOrCtrl+R',
          click: () => mainWindow?.reload(),
        },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Window',
      submenu: [{ role: 'minimize' }, { role: 'close' }],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// Secure IPC Handlers
ipcMain.handle('writegen:get-info', () => ({
  version: app.getVersion(),
  platform: process.platform,
  serverUrl: loadSettings().serverUrl,
  encryptionAvailable: safeStorage.isEncryptionAvailable(),
}));

ipcMain.handle('writegen:set-server-url', (_event, nextUrl) => {
  if (typeof nextUrl !== 'string' || !isAllowedServerUrl(nextUrl)) {
    throw new Error('Invalid server URL. Use HTTPS or localhost.');
  }
  const settings = loadSettings();
  settings.serverUrl = nextUrl;
  saveSettings(settings);
  if (mainWindow) {
    void mainWindow.loadURL(nextUrl);
  }
  return { ok: true, serverUrl: nextUrl };
});

ipcMain.handle('writegen:check-updates', async () => {
  try {
    const result = await autoUpdater.checkForUpdates();
    return { available: Boolean(result?.updateInfo), version: result?.updateInfo?.version };
  } catch (err) {
    return { available: false, error: err instanceof Error ? err.message : 'Update check skipped' };
  }
});

// Single instance lock
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    setupMenu();
    createMainWindow();

    // Check updates silently in packaged builds
    if (app.isPackaged) {
      autoUpdater.checkForUpdatesAndNotify().catch(() => {});
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
