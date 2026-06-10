const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, Notification, dialog, session, desktopCapturer, shell } = require('electron');
const path = require('path');
const fs = require('fs');

// =====================================================================
// SINGLE INSTANCE LOCK
// =====================================================================
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) { app.quit(); }

// =====================================================================
// GLOBALS
// =====================================================================
let mainWindow = null;
let tray = null;
let isQuitting = false;
let isHiddenStart = process.argv.includes('--hidden');

// Recording folder
const SAVE_DIR = path.join(app.getPath('documents'), 'SoundDesk');
const MIC_DIR = path.join(SAVE_DIR, 'Mic');
const ZOOM_DIR = path.join(SAVE_DIR, 'Zoom');

// Ensure directories exist
function ensureDirs() {
  [SAVE_DIR, MIC_DIR, ZOOM_DIR].forEach(dir => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  });
}

// =====================================================================
// CREATE WINDOW
// =====================================================================
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    show: !isHiddenStart,
    icon: getIconPath(),
    title: 'SoundDesk — Professional Office Recorder',
    backgroundColor: '#0a0e1a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false // Critical: prevents audio throttling
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // Remove menu bar
  mainWindow.setMenuBarVisibility(false);

  // Close button → hide to tray
  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('minimize', () => {
    mainWindow.hide();
  });

  // =========================================================
  // SYSTEM AUDIO LOOPBACK — NO DIALOG!
  // =========================================================
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    desktopCapturer.getSources({ types: ['screen'] }).then(sources => {
      if (sources.length > 0) {
        callback({ video: sources[0], audio: 'loopback' });
      } else {
        callback(null);
      }
    }).catch(() => {
      callback(null);
    });
  });
}

// =====================================================================
// TRAY
// =====================================================================
function getIconPath() {
  const icoPath = path.join(__dirname, 'assets', 'icon.ico');
  const pngPath = path.join(__dirname, 'assets', 'icon.png');
  if (fs.existsSync(icoPath)) return icoPath;
  if (fs.existsSync(pngPath)) return pngPath;
  return undefined;
}

function createTray() {
  const iconPath = getIconPath();
  let trayImage;
  if (iconPath) {
    trayImage = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  } else {
    // Fallback: create a simple colored icon
    trayImage = nativeImage.createEmpty();
  }
  
  tray = new Tray(trayImage);
  tray.setToolTip('SoundDesk — Idle');
  updateTrayMenu();

  tray.on('double-click', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function updateTrayMenu(status) {
  const template = [
    { label: 'SoundDesk Recorder', enabled: false, icon: getSmallIcon() },
    { type: 'separator' },
    {
      label: '🎤 Start Mic Recording',
      id: 'mic-start',
      click: () => sendToRenderer('tray-action', 'mic-start')
    },
    {
      label: '■ Stop Mic Recording',
      id: 'mic-stop',
      visible: false,
      click: () => sendToRenderer('tray-action', 'mic-stop')
    },
    { type: 'separator' },
    {
      label: '💻 Start Zoom Capture',
      id: 'zoom-start',
      click: () => sendToRenderer('tray-action', 'zoom-start')
    },
    {
      label: '■ Stop Zoom Capture',
      id: 'zoom-stop',
      visible: false,
      click: () => sendToRenderer('tray-action', 'zoom-stop')
    },
    { type: 'separator' },
    {
      label: '📂 Open Recordings Folder',
      click: () => { ensureDirs(); shell.openPath(SAVE_DIR); }
    },
    { type: 'separator' },
    {
      label: '🖥 Show Window',
      click: () => { if (mainWindow) { mainWindow.show(); mainWindow.focus(); } }
    },
    { type: 'separator' },
    {
      label: '❌ Quit SoundDesk',
      click: () => { isQuitting = true; app.quit(); }
    }
  ];

  const menu = Menu.buildFromTemplate(template);

  // Update visibility based on status
  if (status) {
    const micStart = menu.getMenuItemById('mic-start');
    const micStop = menu.getMenuItemById('mic-stop');
    const zoomStart = menu.getMenuItemById('zoom-start');
    const zoomStop = menu.getMenuItemById('zoom-stop');

    if (micStart && micStop) {
      micStart.visible = !status.micRecording;
      micStop.visible = status.micRecording;
    }
    if (zoomStart && zoomStop) {
      zoomStart.visible = !status.zoomRecording;
      zoomStop.visible = status.zoomRecording;
    }
  }

  tray.setContextMenu(menu);

  // Update tooltip
  if (status) {
    const parts = [];
    if (status.micRecording) parts.push('Mic');
    if (status.zoomRecording) parts.push('Zoom');
    if (parts.length > 0) {
      tray.setToolTip('SoundDesk — Recording: ' + parts.join(' + '));
    } else {
      tray.setToolTip('SoundDesk — Idle');
    }
  }
}

function getSmallIcon() {
  const iconPath = getIconPath();
  if (iconPath) {
    try {
      return nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
    } catch(e) {}
  }
  return undefined;
}

function sendToRenderer(channel, data) {
  if (mainWindow && mainWindow.webContents) {
    mainWindow.webContents.send(channel, data);
  }
}

// =====================================================================
// IPC HANDLERS
// =====================================================================
function setupIPC() {
  // Save audio file to disk
  ipcMain.handle('save-file', async (event, { buffer, filename, subfolder }) => {
    try {
      ensureDirs();
      const dir = subfolder === 'zoom' ? ZOOM_DIR : MIC_DIR;
      const filePath = path.join(dir, filename);
      
      // buffer comes as ArrayBuffer from renderer
      const nodeBuffer = Buffer.from(buffer);
      fs.writeFileSync(filePath, nodeBuffer);
      
      return { success: true, path: filePath, size: nodeBuffer.length };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  // Get save directory path
  ipcMain.handle('get-save-path', () => {
    ensureDirs();
    return { base: SAVE_DIR, mic: MIC_DIR, zoom: ZOOM_DIR };
  });

  // Open recordings folder in Explorer
  ipcMain.on('open-save-folder', (event, subfolder) => {
    ensureDirs();
    const dir = subfolder === 'zoom' ? ZOOM_DIR : subfolder === 'mic' ? MIC_DIR : SAVE_DIR;
    shell.openPath(dir);
  });

  // Auto-launch settings
  ipcMain.handle('get-autolaunch', () => {
    const settings = app.getLoginItemSettings();
    return settings.openAtLogin;
  });

  ipcMain.on('set-autolaunch', (event, enabled) => {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      args: ['--hidden']
    });
  });

  // Update tray status
  ipcMain.on('update-tray', (event, status) => {
    updateTrayMenu(status);
  });

  // Show native notification
  ipcMain.on('show-notification', (event, { title, body }) => {
    if (Notification.isSupported()) {
      const notif = new Notification({ title, body, silent: true });
      notif.show();
    }
  });

  // Show window
  ipcMain.on('show-window', () => {
    if (mainWindow) { mainWindow.show(); mainWindow.focus(); }
  });
}

// =====================================================================
// APP LIFECYCLE
// =====================================================================
app.whenReady().then(() => {
  ensureDirs();
  createWindow();
  createTray();
  setupIPC();

  // Second instance → show existing window
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
});

// Don't quit when all windows closed (keep running in tray)
app.on('window-all-closed', (e) => {
  // Do nothing — stay in tray
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('activate', () => {
  if (mainWindow) mainWindow.show();
});
