const { app, BrowserWindow, nativeImage, nativeTheme, shell } = require('electron');
const path = require('node:path');

const PROD_URL = process.env.NEXUS_APP_URL || 'https://nexus-xi-coral-98.vercel.app';
const DEV_URL = process.env.NEXUS_DEV_URL || 'http://localhost:3000';
const isDev = !app.isPackaged && process.env.NODE_ENV !== 'production';

const APP_ICON =
  process.platform === 'win32'
    ? path.join(__dirname, 'icon.png')
    : path.join(
        __dirname,
        '..',
        'public',
        'assets',
        'aistudio',
        'Bold_Interwoven_Ribbon_Emblem_865fdc1b.png'
      );

function isSameOrigin(targetUrl, baseUrl) {
  try {
    return new URL(targetUrl).origin === new URL(baseUrl).origin;
  } catch {
    return false;
  }
}

function createWindow() {
  const targetUrl = isDev ? DEV_URL : PROD_URL;
  const appIcon = nativeImage.createFromPath(APP_ICON);

  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'NEXUS',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#000000',
      symbolColor: '#a1a1aa',
      height: 31,
    },
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    icon: appIcon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (!appIcon.isEmpty()) {
    win.setIcon(appIcon);
  }

  // Open external links (launched apps, bookmarks, docs) in the system browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!isSameOrigin(url, targetUrl) && (url.startsWith('http://') || url.startsWith('https://'))) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  win.loadURL(targetUrl);
}

app.setAppUserModelId('com.nexus.workspace');

app.whenReady().then(() => {
  nativeTheme.themeSource = 'dark';
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
