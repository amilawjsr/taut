// The desktop app: the same studio as `taut`, in its own window, with Node included.
import { app, BrowserWindow, dialog, Menu, shell } from 'electron';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = app.isPackaged ? path.join(process.resourcesPath, 'taut') : path.join(import.meta.dirname, '..');
const smoke = process.argv.find((a) => a.startsWith('--smoke='))?.slice(8); // CI: open, look, write what was seen, quit
let win;

async function open() {
  const { serve } = await import(pathToFileURL(path.join(root, 'server', 'serve.js')).href);
  const { url } = await serve();
  win = new BrowserWindow({ width: 1360, height: 880, minWidth: 380, minHeight: 560, backgroundColor: '#182044', show: !smoke, title: 'Taut', webPreferences: { sandbox: true } });
  const out = (to) => { if (/^https:/.test(to)) shell.openExternal(to); };
  win.webContents.setWindowOpenHandler(({ url: to }) => { out(to); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, to) => { if (new URL(to).origin !== new URL(url).origin) { e.preventDefault(); out(to); } });
  win.on('closed', () => { win = null; });
  await win.loadURL(url);
  if (smoke) {
    const seen = await win.webContents.executeJavaScript(`new Promise((ok) => { const t = Date.now(), f = () => { const h = document.querySelector('h1'); h || Date.now() - t > 20000 ? ok({ heading: h?.innerText, flows: document.querySelectorAll('.flowcard h2, .flowcard h3, .flowcard a').length }) : setTimeout(f, 200); }; f(); })`);
    writeFileSync(smoke, JSON.stringify({ ...seen, version: app.getVersion(), url }));
    app.exit(seen.heading ? 0 : 1);
  }
}

if (!smoke && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('window-all-closed', () => setTimeout(() => app.quit(), 400)); // time for the last edit to be saved
  app.whenReady().then(() => {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []), { role: 'editMenu' },
      { label: 'View', submenu: [{ role: 'reload' }, { role: 'togglefullscreen' }] }, { role: 'windowMenu' },
    ]));
    return open();
  }).catch((e) => { if (smoke) { writeFileSync(smoke, JSON.stringify({ error: e.stack })); app.exit(1); } else { dialog.showErrorBox('Taut could not start', e.message); app.quit(); } });
}
