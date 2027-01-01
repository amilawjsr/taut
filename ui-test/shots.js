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
  await w.loadURL(url);
  // Something in every stage, so the cloth is whole, and no offers in the way.
  await w.webContents.executeJavaScript(`(async () => { const send = (method, url, b) => fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json());
    for (const [id, name] of [['small-steps', 'Small steps'], ['house-style', 'House style']]) await send('PUT', '/api/skill', { id, name, about: 'How we like it.', body: 'Keep it small and show that it works.' });
    const s = await (await fetch('/api/state')).json(); await send('PUT', '/api/flow', { ...s.flows.find((f) => f.id === 'build'), id: 'ship-it', name: 'Ship it' });
    await send('POST', '/api/publish', { name: 'taut-mine', flows: ['ship-it'], skills: [], targets: ['codex'] }); await send('POST', '/api/install', { name: 'taut-mine', target: 'codex' });
    localStorage.setItem('taut-walk', JSON.stringify({ hushed: ['connect', 'skill', 'stitch', 'canvas', 'try', 'install', 'run'] })); })()`); await wait(2500); // editors are looked for once
  await shot('start', '/', 11000);
  await shot('lesson', '/new', 1200, `(async () => { document.querySelector('[aria-label="Show me how"]').click(); await new Promise((r) => setTimeout(r, 2200)); })()`);
  await w.webContents.executeJavaScript("document.querySelector('[aria-label=\"Leave the walkthrough\"]').click()");
  await shot('stitch', '/skills', 1500, `(async () => { const wait = (ms) => new Promise((r) => setTimeout(r, ms)); for (const n of ['Plan first', 'Write the code', 'Cold read']) { document.querySelector('[aria-label="Pick ' + n + '"]').click(); await wait(80); } location.hash = '#/new'; await wait(400); })()`);
  await shot('canvas', '/flow/build', 5000);
  await shot('install', '/install', 5000);
  for (const id of ['claude', 'codex', 'cursor', 'copilot', 'antigravity', 'grok']) await shot(`use-${id}`, `/guide/${id}`, 5200, null, '.walk');
  app.exit(0);
});
