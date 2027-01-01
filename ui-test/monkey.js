// Presses things at random, on every page, for a while, and fails on any error: SEED=3 npx electron monkey.js
// Uses a throwaway home and a stand-in AI, like ui.js. The seed makes a failure repeatable.
import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'taut-monkey-'));
Object.assign(process.env, { HOME: home, TAUT_HOME: path.join(home, '.taut'), TAUT_AI_CMD: 'echo "{\\"options\\":[]}"' });
fs.mkdirSync(path.join(home, '.codex'));
app.setPath('userData', path.join(home, 'electron'));
const { serve } = await import('../server/serve.js');
const seed = Number(process.env.SEED) || 1, SECONDS = Number(process.env.SECONDS_LONG) || 40;

// Runs in the page. Never leaves it: links out and the folder picker are skipped.
const press = `(async () => {
  let x = ${seed} * 2654435761 >>> 0; const rnd = (n) => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x % n; };
  const did = [], pages = ['#/', '#/skills', '#/skill/new', '#/skill/plan-first', '#/flows', '#/new', '#/flow/build', '#/flow/fix/rehearse', '#/flow/build/runs', '#/install', '#/guide', '#/nonsense', '#/flow/gone', '#/skill/gone'];
  const words = ['', 'x', 'npm test', '日本語', '<b>hi</b>', '\${x} "q" \\\\', 'A very long name '.repeat(12), '../../etc'];
  const t0 = Date.now(); let n = 0;
  while (Date.now() - t0 < ${SECONDS * 1000}) {
    if (!rnd(22)) { location.hash = pages[rnd(pages.length)]; did.push(location.hash); }
    else {
      const top = [...document.querySelectorAll('dialog[open]')].at(-1) || document;
      const all = [...top.querySelectorAll('button, a[href^="#"], input, textarea, select, summary, .react-flow__node')].filter((e) => !e.disabled && e.getClientRects().length && !/^Browse$/.test(e.innerText || ''));
      const e = all[rnd(all.length)]; if (!e) { location.hash = '#/'; continue; }
      did.push((e.getAttribute('aria-label') || e.innerText || e.tagName).slice(0, 40).replace(/\\s+/g, ' '));
      if (/^(INPUT|TEXTAREA)$/.test(e.tagName) && !/checkbox|range|radio/.test(e.type)) { e.focus(); Object.getOwnPropertyDescriptor(e.constructor.prototype, 'value').set.call(e, words[rnd(words.length)]); e.dispatchEvent(new Event('input', { bubbles: true })); if (rnd(2)) e.blur(); }
      else e.click();
    }
    n++; window.__did = did.slice(-14); await new Promise((r) => setTimeout(r, rnd(5) ? 25 : 260));
    if (!document.querySelector('#root')?.children.length) return { n, blank: true, did: did.slice(-14) };
  }
  return { n, did: did.slice(-14) };
})()`;

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const errors = []; let w;
  const { url } = await serve({ port: 4890 + seed });
  w = new BrowserWindow({ width: Number(process.env.WIDTH) || 1280, height: 800, useContentSize: true, show: false, webPreferences: { offscreen: true, sandbox: true } });
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const note = async (m) => errors.push(`${m}\n   after: ${(await w.webContents.executeJavaScript('window.__did').catch(() => []))?.join(' → ')}`);
  // The browser itself logs answers such as 400; only what our code throws counts here.
  w.webContents.on('console-message', (e) => { if (e.level === 'error' && !/Failed to load resource/.test(e.message)) note(e.message); });
  w.webContents.session.webRequest.onCompleted((d) => { if (d.statusCode >= 500 && !d.url.endsWith('/api/ai')) note(`${d.statusCode} ${d.url}`); if (d.statusCode === 400 && !d.url.endsWith('/api/repo')) note(`400 ${d.method} ${d.url}`); });
  await w.loadURL(url);
  const r = await w.webContents.executeJavaScript(press);
  await new Promise((ok) => setTimeout(ok, 300));
  console.log(`seed ${seed}: ${r.n} presses${r.blank ? ', then a BLANK page' : ''}, ${errors.length} errors`);
  for (const e of [...new Set(errors)].slice(0, 6)) console.log(`✗ ${e.slice(0, 900)}`);
  if (r.blank) console.log(r.did.join(' → '));
  app.exit(r.blank || errors.length ? 1 : 0);
});
