'use strict';

const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const {
  app,
  BrowserWindow,
  Menu,
  Notification,
  dialog,
  ipcMain,
  session,
  shell,
} = require('electron');

app.commandLine.appendSwitch('lang', 'en-US');

// Allow automated smoke tests to redirect userData away from real %APPDATA%
if (process.env.UMCO_USER_DATA_DIR) {
  app.setPath('userData', path.resolve(process.env.UMCO_USER_DATA_DIR));
}

app.setAppUserModelId('com.umco.catalogstudio');

const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;
let splashWindow = null;
let backendProcess = null;
let serverLogStream = null;
let boundBaseUrl = '';
let isQuitting = false;
let bypassUnsavedGuard = false;
let runtimePaths = null;

function resolveRuntimePaths() {
  const userDataDir = app.getPath('userData');
  const userStorageDir = path.join(userDataDir, 'storage');
  const logsDir = path.join(userDataDir, 'logs');
  const logFile = path.join(logsDir, 'server.log');

  if (app.isPackaged) {
    const resourcesDir = process.resourcesPath;
    const backendRoot = path.join(resourcesDir, 'backend');
    const candidateNested = path.join(
      backendRoot,
      'server-dist',
      'server',
      'src',
      'index.js'
    );
    const candidateFlat = path.join(backendRoot, 'server-dist', 'src', 'index.js');
    const serverEntry = fs.existsSync(candidateNested)
      ? candidateNested
      : candidateFlat;

    return {
      isPackaged: true,
      userDataDir,
      userStorageDir,
      logsDir,
      logFile,
      backendRoot,
      nodeExe: path.join(resourcesDir, 'runtime', 'node.exe'),
      serverEntry,
      clientDistDir: path.join(backendRoot, 'client-dist'),
      seedStorageDir: path.join(backendRoot, 'seed', 'storage'),
      scriptsDir: path.join(backendRoot, 'server', 'scripts'),
      iconPath: path.join(resourcesDir, 'icon.ico'),
    };
  }

  const repoRoot = path.resolve(__dirname, '..', '..');
  const devNodeCandidate = path.join(
    repoRoot,
    'dist-desktop',
    'staging',
    'runtime',
    'node.exe'
  );
  const candidateNested = path.join(
    repoRoot,
    'server',
    'dist',
    'server',
    'src',
    'index.js'
  );
  const candidateFlat = path.join(repoRoot, 'server', 'dist', 'src', 'index.js');
  const serverEntry = fs.existsSync(candidateNested)
    ? candidateNested
    : candidateFlat;
  const iconCandidate = path.join(repoRoot, 'desktop', 'assets', 'icon.ico');

  return {
    isPackaged: false,
    userDataDir,
    userStorageDir,
    logsDir,
    logFile,
    backendRoot: repoRoot,
    nodeExe: fs.existsSync(devNodeCandidate)
      ? devNodeCandidate
      : process.env.UMCO_NODE_EXE || 'node',
    serverEntry,
    clientDistDir: path.join(repoRoot, 'client', 'dist'),
    seedStorageDir: path.join(
      repoRoot,
      'dist-desktop',
      'staging',
      'backend',
      'seed',
      'storage'
    ),
    scriptsDir: path.join(repoRoot, 'server', 'scripts'),
    iconPath: fs.existsSync(iconCandidate) ? iconCandidate : undefined,
  };
}

function copyDirRecursive(src, dst) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(s, d);
    } else if (entry.isFile()) {
      fs.copyFileSync(s, d);
    }
  }
}

function seedUserStorageIfNeeded(seedStorageDir, userStorageDir) {
  fs.mkdirSync(userStorageDir, { recursive: true });
  fs.mkdirSync(path.join(userStorageDir, 'assets', 'demo'), { recursive: true });
  fs.mkdirSync(path.join(userStorageDir, 'assets', 'uploads'), { recursive: true });
  fs.mkdirSync(path.join(userStorageDir, 'fonts'), { recursive: true });
  fs.mkdirSync(path.join(userStorageDir, 'exports'), { recursive: true });

  const targetDb = path.join(userStorageDir, 'umco-studio.db');
  if (fs.existsSync(targetDb)) {
    return false;
  }

  if (fs.existsSync(seedStorageDir)) {
    const seedAssets = path.join(seedStorageDir, 'assets');
    const seedFonts = path.join(seedStorageDir, 'fonts');
    const seedDb = path.join(seedStorageDir, 'umco-studio.db');
    copyDirRecursive(seedAssets, path.join(userStorageDir, 'assets'));
    copyDirRecursive(seedFonts, path.join(userStorageDir, 'fonts'));
    if (fs.existsSync(seedDb)) {
      fs.copyFileSync(seedDb, targetDb);
    }
    return true;
  }
  return false;
}

function probePort(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', () => resolve(null));
    srv.listen(port, '127.0.0.1', () => {
      const addr = srv.address();
      const chosen = addr && typeof addr === 'object' ? addr.port : null;
      srv.close(() => resolve(chosen));
    });
  });
}

async function findFreePort(startPort = 47320) {
  for (let p = startPort; p < startPort + 100; p += 1) {
    const ok = await probePort(p);
    if (ok) return ok;
  }
  const ephemeral = await probePort(0);
  if (!ephemeral) {
    throw new Error('No free local loopback TCP port available.');
  }
  return ephemeral;
}

function findBrowserExecutable() {
  if (process.env.CHROMIUM_EXECUTABLE_PATH && fs.existsSync(process.env.CHROMIUM_EXECUTABLE_PATH)) {
    return process.env.CHROMIUM_EXECUTABLE_PATH;
  }
  const pf = process.env['ProgramFiles'] || 'C:\\Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const localApp = process.env.LOCALAPPDATA || '';
  const candidates = [
    path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(localApp, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(localApp, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ].filter(Boolean);

  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {
      // Ignore permission checks
    }
  }
  return '';
}

function checkHealth(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForBackendReady(port, child, timeoutMs = 20000) {
  const healthUrl = `http://127.0.0.1:${port}/api/health`;
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (child.exitCode !== null) {
      throw new Error(`Backend process exited early with code ${child.exitCode}`);
    }
    const ok = await checkHealth(healthUrl);
    if (ok) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Backend did not respond at ${healthUrl} within ${timeoutMs}ms`);
}

function showNativeNotification(title, body) {
  try {
    if (!Notification.isSupported()) return;
    const n = new Notification({
      title: String(title || 'UMCO Catalog Studio'),
      body: String(body || ''),
      icon: runtimePaths?.iconPath,
    });
    n.show();
  } catch {
    // Ignore notification delivery errors
  }
}

function killBackend() {
  const proc = backendProcess;
  backendProcess = null;
  if (proc && proc.exitCode === null) {
    try {
      proc.kill();
    } catch {
      // Ignore kill error
    }
    if (process.platform === 'win32' && proc.pid) {
      setTimeout(() => {
        try {
          if (proc.exitCode === null) {
            execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], {
              windowsHide: true,
              stdio: 'ignore',
            });
          }
        } catch {
          // Process already terminated
        }
      }, 600);
    }
  }
  if (serverLogStream) {
    try {
      serverLogStream.end();
    } catch {
      // Ignore stream close errors
    }
    serverLogStream = null;
  }
}

async function performDatabaseBackup() {
  if (!runtimePaths) return { ok: false, error: 'Application not initialized' };
  const dateStamp = new Date().toISOString().slice(0, 10);
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Backup UMCO Catalog Database',
    defaultPath: path.join(
      app.getPath('documents'),
      `umco-studio-backup-${dateStamp}.db`
    ),
    filters: [{ name: 'SQLite Database', extensions: ['db'] }],
  });
  if (canceled || !filePath) {
    return { ok: false, canceled: true };
  }
  const sourceDb = path.join(runtimePaths.userStorageDir, 'umco-studio.db');
  if (!fs.existsSync(sourceDb)) {
    return { ok: false, error: 'Database file does not exist yet.' };
  }
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    const vacuumScript = `
      const { DatabaseSync } = require('node:sqlite');
      const db = new DatabaseSync(process.argv[1], { readOnly: true });
      const escaped = process.argv[2].replace(/'/g, "''");
      db.exec("VACUUM INTO '" + escaped + "'");
      db.close();
    `;
    execFileSync(
      runtimePaths.nodeExe,
      ['-e', vacuumScript, sourceDb, filePath],
      { windowsHide: true, timeout: 15000 }
    );
    showNativeNotification(
      'Database Backup Saved',
      `Saved backup to ${path.basename(filePath)}`
    );
    return { ok: true, path: filePath };
  } catch {
    try {
      fs.copyFileSync(sourceDb, filePath);
      showNativeNotification(
        'Database Backup Saved',
        `Saved backup to ${path.basename(filePath)}`
      );
      return { ok: true, path: filePath };
    } catch (copyErr) {
      return {
        ok: false,
        error: copyErr instanceof Error ? copyErr.message : String(copyErr),
      };
    }
  }
}

function buildApplicationMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Backup Database...',
          click: () => void performDatabaseBackup(),
        },
        {
          label: 'Open User Data Folder',
          click: () => {
            if (runtimePaths) void shell.openPath(runtimePaths.userStorageDir);
          },
        },
        {
          label: 'Open Logs Folder',
          click: () => {
            if (runtimePaths) void shell.openPath(runtimePaths.logsDir);
          },
        },
        { type: 'separator' },
        { role: 'quit', label: 'Exit' },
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
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        { role: 'toggleDevTools' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About UMCO Pharmaceutical Catalog Studio',
          click: () => {
            void dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'About UMCO Pharmaceutical Catalog Studio',
              message: `UMCO Pharmaceutical Catalog Studio v${app.getVersion()}`,
              detail:
                `Professional Multi-Page Pharmaceutical Catalog Designer & PDF Publishing System.\n\n` +
                `Developed by En-Dhiaa\n` +
                `Data Folder: ${runtimePaths?.userStorageDir || ''}`,
            });
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 480,
    height: 270,
    frame: false,
    resizable: false,
    center: true,
    transparent: false,
    backgroundColor: '#ffffff',
    show: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  void splashWindow.loadFile(path.join(__dirname, 'splash.html'));
  splashWindow.on('closed', () => {
    splashWindow = null;
  });
}

function createMainWindow(startUrl) {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#f1f5f9',
    title: 'UMCO Pharmaceutical Catalog Studio',
    icon: runtimePaths?.iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });
  // Disable Win32 native menu bar so Arabic Windows never mirrors "Help View Edit File" RTL;
  // our left-aligned LTR File | Edit | View | Help menu bar renders cleanly inside the UI.
  mainWindow.removeMenu();

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const target = new URL(url);
      const bound = new URL(boundBaseUrl);
      if (target.origin !== bound.origin) {
        void shell.openExternal(url);
        return { action: 'deny' };
      }
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 1220,
          height: 860,
          autoHideMenuBar: true,
          title: 'UMCO Preview',
          icon: runtimePaths?.iconPath,
        },
      };
    } catch {
      return { action: 'deny' };
    }
  });

  mainWindow.on('close', async (e) => {
    if (isQuitting || bypassUnsavedGuard || !mainWindow) return;
    e.preventDefault();
    try {
      const hasUnsaved = await mainWindow.webContents.executeJavaScript(
        'Boolean(window.__umcoHasUnsaved && window.__umcoHasUnsaved())'
      );
      if (!hasUnsaved) {
        bypassUnsavedGuard = true;
        mainWindow.close();
        return;
      }

      const { response } = await dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: 'Unsaved Changes',
        message: 'You have unsaved catalog changes.',
        detail: 'Save your project to the local database before closing?',
        buttons: ['Save & Exit', 'Exit Without Saving', 'Cancel'],
        defaultId: 0,
        cancelId: 2,
      });

      if (response === 0) {
        try {
          await mainWindow.webContents.executeJavaScript(
            'window.__umcoSaveNow ? window.__umcoSaveNow() : Promise.resolve()'
          );
        } catch {
          // Proceed closing even if save rejected
        }
        bypassUnsavedGuard = true;
        mainWindow.close();
      } else if (response === 1) {
        bypassUnsavedGuard = true;
        mainWindow.close();
      }
    } catch {
      bypassUnsavedGuard = true;
      mainWindow.close();
    }
  });

  mainWindow.once('ready-to-show', () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      if (!process.env.UMCO_NO_MAXIMIZE) {
        mainWindow.maximize();
      }
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  void mainWindow.loadURL(startUrl);
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

ipcMain.on('umco:get-meta', (event) => {
  event.returnValue = {
    appVersion: app.getVersion(),
    userDataPath: runtimePaths?.userStorageDir || '',
  };
});

ipcMain.on('umco:notify', (_event, payload) => {
  if (!payload || typeof payload !== 'object') return;
  showNativeNotification(payload.title, payload.body);
});

ipcMain.handle('umco:open-data-folder', async () => {
  if (runtimePaths?.userStorageDir) {
    await shell.openPath(runtimePaths.userStorageDir);
  }
});

ipcMain.handle('umco:open-logs-folder', async () => {
  if (runtimePaths?.logsDir) {
    await shell.openPath(runtimePaths.logsDir);
  }
});

ipcMain.handle('umco:backup-db', async () => performDatabaseBackup());

ipcMain.handle('umco:window-action', (_event, action) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const wc = mainWindow.webContents;
  switch (action) {
    case 'reload':
      wc.reload();
      break;
    case 'force-reload':
      wc.reloadIgnoringCache();
      break;
    case 'toggle-devtools':
      wc.toggleDevTools();
      break;
    case 'toggle-fullscreen':
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      break;
    case 'zoom-reset':
      wc.setZoomFactor(1);
      break;
    case 'zoom-in':
      wc.setZoomFactor(Math.min(2, wc.getZoomFactor() + 0.1));
      break;
    case 'zoom-out':
      wc.setZoomFactor(Math.max(0.5, wc.getZoomFactor() - 0.1));
      break;
    case 'quit':
      app.quit();
      break;
    default:
      break;
  }
});

app.whenReady().then(async () => {
  runtimePaths = resolveRuntimePaths();
  fs.mkdirSync(runtimePaths.logsDir, { recursive: true });
  seedUserStorageIfNeeded(
    runtimePaths.seedStorageDir,
    runtimePaths.userStorageDir
  );

  createSplashWindow();
  Menu.setApplicationMenu(null);

  session.defaultSession.on('will-download', (_event, item) => {
    item.once('done', (_doneEvent, state) => {
      if (state === 'completed') {
        const savedPath = item.getSavePath();
        const fileName = item.getFilename();
        try {
          if (Notification.isSupported()) {
            const n = new Notification({
              title: 'Export Saved',
              body: `${fileName} saved. Click to reveal folder.`,
              icon: runtimePaths?.iconPath,
            });
            n.on('click', () => {
              if (savedPath) shell.showItemInFolder(savedPath);
            });
            n.show();
          }
        } catch {
          // Ignore notification errors
        }
      }
    });
  });

  try {
    if (!fs.existsSync(runtimePaths.serverEntry)) {
      throw new Error(`Backend server entry missing: ${runtimePaths.serverEntry}`);
    }
    const port = await findFreePort(47320);
    const browserExe = findBrowserExecutable();
    boundBaseUrl = `http://127.0.0.1:${port}`;

    serverLogStream = fs.createWriteStream(runtimePaths.logFile, { flags: 'a' });
    serverLogStream.write(
      `\n=== Starting UMCO Desktop Backend (${new Date().toISOString()}) ===\n`
    );

    const env = {
      ...process.env,
      NODE_ENV: 'production',
      HOST: '127.0.0.1',
      PORT: String(port),
      CLIENT_PORT: String(port),
      PUBLIC_CLIENT_URL: boundBaseUrl,
      UMCO_ROOT_DIR: runtimePaths.backendRoot,
      CLIENT_DIST_DIR: runtimePaths.clientDistDir,
      UMCO_SCRIPTS_DIR: runtimePaths.scriptsDir,
      STORAGE_DIR: runtimePaths.userStorageDir,
      DB_PATH: path.join(runtimePaths.userStorageDir, 'umco-studio.db'),
      CHROMIUM_EXECUTABLE_PATH: browserExe,
    };

    backendProcess = spawn(runtimePaths.nodeExe, [runtimePaths.serverEntry], {
      cwd: runtimePaths.backendRoot,
      env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    backendProcess.stdout?.on('data', (chunk) => {
      serverLogStream?.write(chunk);
    });
    backendProcess.stderr?.on('data', (chunk) => {
      serverLogStream?.write(chunk);
    });

    await waitForBackendReady(port, backendProcess, 20000);
    createMainWindow(boundBaseUrl);
  } catch (err) {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
    }
    const message = err instanceof Error ? err.message : String(err);
    serverLogStream?.write(`STARTUP ERROR: ${message}\n`);
    await dialog.showMessageBox({
      type: 'error',
      title: 'UMCO Catalog Studio — Startup Failed',
      message: 'Failed to start the local UMCO catalog backend server.',
      detail: `${message}\n\nLog file:\n${runtimePaths.logFile}`,
      buttons: ['Open Logs Folder', 'Exit'],
      defaultId: 1,
    }).then((res) => {
      if (res.response === 0) {
        void shell.openPath(runtimePaths.logsDir);
      }
    });
    killBackend();
    app.quit();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  killBackend();
});

app.on('will-quit', () => {
  killBackend();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
