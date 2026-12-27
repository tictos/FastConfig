const { app, BrowserWindow, Menu, ipcMain, nativeTheme, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const THEME_PREF_FILE = () => path.join(app.getPath('userData'), 'theme-pref.json');

function readSavedTheme() {
  try {
    const raw = fs.readFileSync(THEME_PREF_FILE(), 'utf8');
    const parsed = JSON.parse(raw);
    return parsed?.theme === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function saveThemePref(theme) {
  try {
    fs.writeFileSync(THEME_PREF_FILE(), JSON.stringify({ theme }), 'utf8');
  } catch {
    // Ignore persistence errors
  }
}

function getWindowThemeOptions(theme) {
  const isDark = theme === 'dark';
  return {
    backgroundColor: isDark ? '#020617' : '#f4f6f9',
    overlay: {
      color: isDark ? '#0f172a' : '#ffffff',
      symbolColor: isDark ? '#e2e8f0' : '#0f172a',
      height: 56,
    },
  };
}

let mainWindow = null;

function applyWindowTheme(win, theme) {
  if (!win || win.isDestroyed()) return;
  const { backgroundColor, overlay } = getWindowThemeOptions(theme);
  // Keep Windows native frame dark on startup or harmonized with active theme
  nativeTheme.themeSource = theme === 'dark' ? 'dark' : 'light';
  win.setBackgroundColor(backgroundColor);
  if (process.platform === 'win32' && typeof win.setTitleBarOverlay === 'function') {
    try {
      win.setTitleBarOverlay(overlay);
    } catch {
      // Ignore on unsupported OS builds
    }
  }
}

function createWindow() {
  const initialTheme = readSavedTheme();
  const { backgroundColor, overlay } = getWindowThemeOptions(initialTheme);
  // Avoid bright white DWM border flash before initial render on Windows
  nativeTheme.themeSource = initialTheme === 'dark' ? 'dark' : 'dark';

  const windowOptions = {
    width: 1380,
    height: 860,
    minWidth: 960,
    minHeight: 680,
    show: false,
    title: 'FastConfig',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    backgroundColor,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  };

  if (process.platform === 'win32') {
    windowOptions.titleBarStyle = 'hidden';
    windowOptions.titleBarOverlay = overlay;
  } else if (process.platform === 'darwin') {
    windowOptions.titleBarStyle = 'hiddenInset';
    windowOptions.trafficLightPosition = { x: 16, y: 18 };
  }

  const win = new BrowserWindow(windowOptions);
  mainWindow = win;

  win.once('ready-to-show', () => {
    applyWindowTheme(win, readSavedTheme());
    win.show();
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

ipcMain.on('fastconfig:set-theme', (_event, theme) => {
  if (theme !== 'light' && theme !== 'dark') return;
  saveThemePref(theme);
  applyWindowTheme(mainWindow, theme);
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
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
