const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, shell } = require('electron');

const PREFERRED_PORT = 41879;
const WEB_ROOT = path.resolve(__dirname, 'web');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

let server = null;
let mainWindow = null;

function resolveStaticFile(reqUrl) {
  let pathname = '/';
  try {
    pathname = decodeURIComponent(new URL(reqUrl || '/', 'http://127.0.0.1').pathname);
  } catch {
    pathname = '/';
  }

  const cleanRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const candidate = path.resolve(WEB_ROOT, cleanRel);

  if (!candidate.startsWith(WEB_ROOT + path.sep) && candidate !== WEB_ROOT) {
    return path.join(WEB_ROOT, 'index.html');
  }

  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }

  return path.join(WEB_ROOT, 'index.html');
}

function startLocalServer() {
  return new Promise((resolve, reject) => {
    const httpServer = http.createServer((req, res) => {
      const filePath = resolveStaticFile(req.url);
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      fs.readFile(filePath, (err, content) => {
        if (err) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not found');
          return;
        }
        res.writeHead(200, {
          'Content-Type': contentType,
          'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000',
        });
        res.end(content);
      });
    });

    httpServer.once('error', () => {
      // Fallback to an ephemeral localhost port if preferred port is occupied
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        resolve({ httpServer, port: typeof addr === 'object' && addr ? addr.port : PREFERRED_PORT });
      });
    });

    httpServer.listen(PREFERRED_PORT, '127.0.0.1', () => {
      resolve({ httpServer, port: PREFERRED_PORT });
    });
  });
}

function createWindow(port) {
  const iconPath = path.resolve(__dirname, 'web', 'pwa-512x512.png');
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 900,
    minHeight: 620,
    title: 'Village Record Manager — Abiana System',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(`http://127.0.0.1:${port}`)) {
      return { action: 'allow' };
    }
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.loadURL(`http://127.0.0.1:${port}/`);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.setAppUserModelId('com.villagerecord.abiana');

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    const started = await startLocalServer();
    server = started.httpServer;
    createWindow(started.port);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow(started.port);
      }
    });
  });

  app.on('window-all-closed', () => {
    if (server) {
      server.close();
      server = null;
    }
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
