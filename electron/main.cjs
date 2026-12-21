const { app, BrowserWindow, ipcMain, protocol, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

app.setName('Bookworm Dutch');
// Wine 11.x has stalled on the protocol.handle bridge and DirectComposition.
// Use the tested compatibility path only under Wine. Keep the renderer sandbox.
const wine = process.platform === 'win32' && Boolean(process.env.WINELOADER && process.env.WINECONFIGDIR);
if (wine) {
  app.commandLine.appendSwitch('disable-direct-composition');
  app.commandLine.appendSwitch('disable-gpu-compositing');
}
const smokeReport = app.commandLine.getSwitchValue('bookworm-smoke-report');
const dataDirectory = smokeReport ? path.join(path.dirname(path.resolve(smokeReport)), 'user-data') : path.join(app.getPath('appData'), 'Bookworm Dutch');
fs.mkdirSync(dataDirectory, { recursive: true });
app.setPath('userData', dataDirectory);
app.setPath('sessionData', dataDirectory);
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

let gameWindow;
const applicationOrigin = 'app://bookworm';
const appDirectory = path.join(__dirname, '..', 'dist');
const contentTypes = { '.bin': 'application/octet-stream', '.wasm': 'application/wasm', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' };

function isApplicationUrl(raw) {
  try {
    const url = new URL(raw);
    return url.protocol === 'app:' && url.hostname === 'bookworm';
  } catch {
    return false;
  }
}

function trustedSender(event) {
  return gameWindow && event.sender === gameWindow.webContents &&
    event.senderFrame === gameWindow.webContents.mainFrame && isApplicationUrl(event.senderFrame.url);
}

function openWebLink(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' || url.protocol === 'http:') void shell.openExternal(url.href);
  } catch { /* Ignore invalid external URLs. */ }
}

async function createWindow() {
  gameWindow = new BrowserWindow({
    width: 1100,
    height: 850,
    minWidth: 640,
    minHeight: 480,
    fullscreen: true,
    fullscreenable: true,
    autoHideMenuBar: true,
    show: false,
    backgroundColor: '#151109',
    title: 'Bookworm Dutch',
    icon: path.join(appDirectory, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  gameWindow.removeMenu();
  gameWindow.once('ready-to-show', () => gameWindow?.show());
  gameWindow.on('closed', () => { gameWindow = null; });
  gameWindow.on('enter-full-screen', () => gameWindow?.webContents.send('bookworm:fullscreen-changed', true));
  gameWindow.on('leave-full-screen', () => gameWindow?.webContents.send('bookworm:fullscreen-changed', false));
  gameWindow.webContents.on('will-navigate', (event, url) => {
    if (!isApplicationUrl(url)) { event.preventDefault(); openWebLink(url); }
  });
  gameWindow.webContents.setWindowOpenHandler(({ url }) => {
    openWebLink(url);
    return { action: 'deny' };
  });
  gameWindow.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  gameWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      event.preventDefault();
      gameWindow?.setFullScreen(!gameWindow.isFullScreen());
    }
  });
  await gameWindow.loadURL(`${applicationOrigin}/index.html`);
}

app.whenReady().then(async () => {
  const handleAppRequest = async (request) => {
    try {
      if (!isApplicationUrl(request.url)) return new Response('Not found', { status: 404 });
      const pathname = decodeURIComponent(new URL(request.url).pathname);
      const file = path.resolve(appDirectory, `.${pathname === '/' ? '/index.html' : pathname}`);
      if (file !== appDirectory && !file.startsWith(`${appDirectory}${path.sep}`)) {
        return new Response('Forbidden', { status: 403 });
      }
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
      const bytes = await fs.promises.readFile(file);
      const headers = { 'Content-Type': contentTypes[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': String(bytes.length), 'Accept-Ranges': 'bytes' };
      const range = request.headers.get('range');
      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!match || (!match[1] && !match[2])) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${bytes.length}` } });
        const start = match[1] ? Number(match[1]) : Math.max(0, bytes.length - Number(match[2]));
        const end = match[1] && match[2] ? Math.min(Number(match[2]), bytes.length - 1) : bytes.length - 1;
        if (start > end || start >= bytes.length) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${bytes.length}` } });
        headers['Content-Range'] = `bytes ${start}-${end}/${bytes.length}`;
        headers['Content-Length'] = String(end - start + 1);
        return new Response(request.method === 'HEAD' ? null : bytes.subarray(start, end + 1), { status: 206, headers });
      }
      return new Response(request.method === 'HEAD' ? null : bytes, { headers });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  };
  if (wine || app.commandLine.hasSwitch('bookworm-wine-protocol')) {
    // Wine 11.x can stall in Electron's protocol.handle response bridge.
    // Its file loader handles ASAR, MIME types and byte ranges without that bridge.
    protocol.registerFileProtocol('app', (request, callback) => {
      try {
        if (!isApplicationUrl(request.url) || !['GET', 'HEAD'].includes(request.method)) return callback({ error: -2 });
        const pathname = decodeURIComponent(new URL(request.url).pathname);
        const file = path.resolve(appDirectory, `.${pathname === '/' ? '/index.html' : pathname}`);
        if (!file.startsWith(`${appDirectory}${path.sep}`)) return callback({ error: -2 });
        callback({ path: file });
      } catch { callback({ error: -6 }); }
    });
  } else {
    protocol.handle('app', handleAppRequest);
  }
  ipcMain.handle('bookworm:set-fullscreen', (event, enabled) => {
    if (!trustedSender(event)) throw new Error('Untrusted sender');
    gameWindow.setFullScreen(Boolean(enabled));
    return gameWindow.isFullScreen();
  });
  ipcMain.handle('bookworm:is-fullscreen', (event) => {
    if (!trustedSender(event)) throw new Error('Untrusted sender');
    return gameWindow.isFullScreen();
  });
  ipcMain.handle('bookworm:quit', (event) => {
    if (!trustedSender(event)) throw new Error('Untrusted sender');
    setImmediate(() => app.quit());
  });
  await createWindow();
  if (smokeReport) {
    const { runDiagnostic } = require('./smoke.cjs');
    await runDiagnostic(gameWindow, path.resolve(smokeReport));
    app.quit();
    return;
  }
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) void createWindow(); });
}).catch((error) => {
  console.error('Bookworm could not start:', error);
  app.quit();
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
