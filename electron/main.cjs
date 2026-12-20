require('dotenv').config();
const { app, BrowserWindow, dialog, ipcMain, nativeImage, nativeTheme, shell } = require('electron');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { listIntegrations, getProvider } = require('./integrations/registry.cjs');
const { universalSearch } = require('./integrations/searchService.cjs');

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

const APP_PROTOCOLS = {
  discord: 'discord',
  slack: 'slack',
  figma: 'figma',
  notion: 'notion',
  spotify: 'spotify',
  vscode: 'vscode',
  'visual-studio-code': 'vscode',
  obsidian: 'obsidian',
  zoom: 'zoommtg',
  telegram: 'tg',
  whatsapp: 'whatsapp',
  steam: 'steam',
  linear: 'linear',
  teams: 'msteams',
  'microsoft-teams': 'msteams',
  cursor: 'cursor',
  postman: 'postman',
};

const APP_ALIASES = {
  vscode: ['visual studio code', 'vs code'],
  'visual-studio-code': ['visual studio code', 'vs code'],
  teams: ['microsoft teams', 'teams'],
  'microsoft-teams': ['microsoft teams'],
  chatgpt: ['chatgpt'],
  claude: ['claude'],
  github: ['github desktop'],
};

function normalizeAppToken(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\.lnk$/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function collectShortcuts(dir, out = []) {
  if (!dir || !fs.existsSync(dir)) return out;
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectShortcuts(full, out);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.lnk')) {
      out.push(full);
    }
  }
  return out;
}

function findWindowsShortcut(name, slug) {
  if (process.platform !== 'win32') return null;
  const candidates = new Set();
  if (name) candidates.add(normalizeAppToken(name));
  if (slug) {
    candidates.add(normalizeAppToken(slug));
    for (const alias of APP_ALIASES[slug] || []) {
      candidates.add(normalizeAppToken(alias));
    }
  }
  candidates.delete('');
  if (candidates.size === 0) return null;

  const dirs = [
    path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
  ];
  const shortcuts = dirs.flatMap((d) => collectShortcuts(d));

  for (const shortcutPath of shortcuts) {
    const base = normalizeAppToken(path.basename(shortcutPath));
    if (candidates.has(base)) return shortcutPath;
  }
  for (const shortcutPath of shortcuts) {
    const base = normalizeAppToken(path.basename(shortcutPath));
    for (const candidate of candidates) {
      if (candidate.length >= 4 && (base === candidate || base.startsWith(`${candidate} `))) {
        return shortcutPath;
      }
    }
  }
  return null;
}

function isProtocolRegisteredWindows(scheme) {
  return new Promise((resolve) => {
    execFile('reg.exe', ['query', `HKCR\\${scheme}`], { windowsHide: true }, (err) => {
      resolve(!err);
    });
  });
}

ipcMain.handle('nexus:launch-app', async (_event, payload = {}) => {
  const { url, name, slug, localPath } = payload || {};

  // 0. If a specific local executable/shortcut path is configured, launch it directly
  if (localPath && typeof localPath === 'string') {
    if (!fs.existsSync(localPath)) {
      return { ok: false, error: `File not found: ${localPath}` };
    }
    const errMsg = await shell.openPath(localPath);
    if (!errMsg) {
      return { ok: true, mode: 'local-path' };
    }
    return { ok: false, error: errMsg };
  }

  // 1. Try installed Windows Start Menu shortcut (.lnk)
  const shortcut = findWindowsShortcut(name, slug);
  if (shortcut) {
    const errMsg = await shell.openPath(shortcut);
    if (!errMsg) {
      return { ok: true, mode: 'desktop-shortcut' };
    }
  }

  // 2. Try registered desktop protocol URI (e.g. discord://, figma://, spotify://)
  const key = (slug || normalizeAppToken(name).replace(/\s+/g, '-')).toLowerCase();
  const scheme = APP_PROTOCOLS[key];
  if (scheme && process.platform === 'win32') {
    const registered = await isProtocolRegisteredWindows(scheme);
    if (registered) {
      await shell.openExternal(`${scheme}://`);
      return { ok: true, mode: 'desktop-protocol' };
    }
  }

  // 3. Fallback to opening the website in the default browser
  if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
    await shell.openExternal(url);
    return { ok: true, mode: 'browser' };
  }

  return { ok: false, error: 'Could not launch application or open URL.' };
});

ipcMain.handle('nexus:pick-local-app', async () => {
  const filters =
    process.platform === 'win32'
      ? [{ name: 'Applications & Shortcuts', extensions: ['exe', 'lnk', 'bat', 'cmd'] }]
      : process.platform === 'darwin'
      ? [{ name: 'Applications', extensions: ['app'] }]
      : [{ name: 'All Files', extensions: ['*'] }];

  const result = await dialog.showOpenDialog({
    title: 'Select Local Application',
    properties: ['openFile'],
    filters,
  });

  if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
    return { canceled: true };
  }

  const filePath = result.filePaths[0];
  const baseName = path.basename(filePath, path.extname(filePath));
  return { canceled: false, filePath, name: baseName };
});

ipcMain.handle('nexus:open-external', async (_event, url) => {
  if (typeof url !== 'string' || (!url.startsWith('http://') && !url.startsWith('https://'))) {
    return { ok: false, error: 'Invalid URL. Must start with http:// or https://' };
  }
  try {
    await shell.openExternal(url);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to open URL' };
  }
});

ipcMain.handle('nexus:integrations-list', async () => {
  return listIntegrations();
});

ipcMain.handle('nexus:integrations-connect', async (_event, payload = {}) => {
  const provider = getProvider(payload.providerId);
  if (!provider) {
    return { ok: false, error: 'Unknown integration provider.' };
  }
  return provider.connect(payload);
});

ipcMain.handle('nexus:integrations-disconnect', async (_event, providerId) => {
  const provider = getProvider(providerId);
  if (!provider) {
    return { ok: false, error: 'Unknown integration provider.' };
  }
  return provider.disconnect();
});

ipcMain.handle('nexus:universal-search', async (_event, payload = {}) => {
  return universalSearch(payload.query, { filter: payload.filter });
});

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
