// Retakes the pictures in docs/img from the real studio: npx electron shots.js
// Set HOME to a throwaway folder first; it installs the flows there.
import { app, BrowserWindow } from 'electron';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const out = path.join(import.meta.dirname, '..', 'docs', 'img'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const { serve } = await import('../server/serve.js');
app.commandLine.appendSwitch('force-device-scale-factor', '1.5');
app.whenReady().then(async () => {
  mkdirSync(out, { recursive: true });
  const { url } = await serve({ port: 4860 });
  const w = new BrowserWindow({ width: 1280, height: 800, useContentSize: true, show: false, webPreferences: { offscreen: true } });
  const shot = async (name, hash, ms, js, rect) => {
    await w.loadURL(`${url}/?${name}#${hash}`); await wait(ms);
    if (js) { await w.webContents.executeJavaScript(js); await wait(900); }
    const r = rect && await w.webContents.executeJavaScript(`(() => { const b = document.querySelector('${rect}').getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }; })()`);
    writeFileSync(path.join(out, `${name}.jpg`), (await w.webContents.capturePage(r || undefined)).toJPEG(86)); console.log(name);
  };
  await w.loadURL(url); await w.webContents.executeJavaScript("localStorage.setItem('taut-tour', 'seen')"); await wait(2500); // editors are looked for once
  await shot('start', '/', 3500);
  await shot('stitch', '/skills', 1500, `(async () => { const wait = (ms) => new Promise((r) => setTimeout(r, ms)); for (const n of ['Plan first', 'Write the code', 'Cold read']) { document.querySelector('[aria-label="Pick ' + n + '"]').click(); await wait(80); } location.hash = '#/new'; await wait(400); })()`);
  await shot('canvas', '/flow/build', 5000);
  await shot('install', '/install', 5000);
  for (const id of ['claude', 'codex', 'cursor', 'copilot', 'antigravity', 'grok']) await shot(`use-${id}`, `/guide/${id}`, 5200, null, '.walk');
  app.exit(0);
});
