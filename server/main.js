#!/usr/bin/env node
// The studio's local server. Loopback only; no accounts, no telemetry.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ask, engineInfo } from './ai.js';
import { listRuns, watchRuns } from './observe.js';
import { publish, TARGETS } from './publish.js';
import { repoFacts } from './repo.js';
import { firstRun, HOME, okId, readJson, store } from './store.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'studio', 'dist');
const PORT = Number(process.env.PORT || 4848);
const dev = process.argv.includes('--dev');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json' };
const no = (status, message) => { throw Object.assign(new Error(message), { status }); };

const repo = () => repoFacts(store.prefs().repo);
function runs() {
  const sample = readJson(path.join(ROOT, 'seed', 'sample-run.json'));
  return sample ? [...listRuns(), { ...sample, sample: true }] : listRuns();
}

const api = {
  'GET /api/state': () => ({
    flows: store.flows(), skills: store.skills(), packs: store.prefs().packs || {}, repo: repo(), ai: engineInfo(), home: HOME,
    targets: Object.entries(TARGETS).map(([id, t]) => ({ id, name: t.name })),
  }),
  'PUT /api/flow': (b) => {
    if (!okId(b.id) || !Array.isArray(b.nodes) || !Array.isArray(b.edges)) no(400, 'That is not a flow.');
    const had = store.flow(b.id); // the publisher owns these fields
    return store.saveFlow({ ...b, version: had?.version || 1, print: had?.print, publishedAt: had?.publishedAt });
  },
  'DELETE /api/flow': (b) => { store.removeFlow(b.id); return {}; },
  'PUT /api/skill': (b) => {
    if (!okId(b.id) || typeof b.body !== 'string') no(400, 'That is not a skill.');
    return store.saveSkill({ id: b.id, name: b.name, about: b.about, body: b.body });
  },
  'DELETE /api/skill': (b) => { store.removeSkill(b.id); return {}; },
  'PUT /api/repo': (b) => {
    const dir = (b.dir || '').trim(), facts = repoFacts(dir);
    if (dir && !facts) no(400, 'There is no folder at that path.');
    store.savePrefs({ repo: facts?.dir || null });
    return { repo: facts };
  },
  'GET /api/runs': () => runs(),
  'POST /api/ai': (b, signal) => ask(b.task, { ...b, repo: repo(), skills: store.skills() }, signal),
  'POST /api/publish': (b) => publish(b),
};

const listeners = new Set();
let vite;

async function readBody(req) {
  let raw = '';
  for await (const c of req) { raw += c; if (raw.length > 4e6) no(413, 'Too large.'); }
  return JSON.parse(raw || '{}');
}

const server = http.createServer(async (req, res) => {
  const send = (status, body) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
  try {
    // Only this machine's own pages may talk to us: blocks DNS rebinding and cross-site posts.
    const local = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
    if (!local.includes(req.headers.host)) return send(403, { error: 'Open the studio on localhost.' });
    if (req.headers.origin && !local.includes(req.headers.origin.replace(/^http:\/\//, ''))) return send(403, { error: 'Wrong origin.' });
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (url.pathname === '/api/live') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
      res.write('retry: 2000\n\n');
      listeners.add(res);
      req.on('close', () => listeners.delete(res));
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      const go = api[`${req.method} ${url.pathname}`];
      if (!go) return send(404, { error: 'Not found.' });
      if (req.method !== 'GET' && !/^application\/json/.test(req.headers['content-type'] || '')) return send(415, { error: 'Send JSON.' });
      const body = req.method === 'GET' ? {} : await readBody(req);
      const quit = new AbortController();
      res.on('close', () => { if (!res.writableEnded) quit.abort(); });
      return send(200, await go(body, quit.signal));
    }
    if (vite) return vite.middlewares(req, res);
    const want = path.join(DIST, path.normalize(decodeURIComponent(url.pathname)));
    const file = want.startsWith(DIST + path.sep) && fs.existsSync(want) && fs.statSync(want).isFile() ? want : path.join(DIST, 'index.html');
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': file.includes('/assets/') ? 'max-age=31536000, immutable' : 'no-cache' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    if (e.name === 'AbortError' || res.headersSent) return;
    if (!e.status) console.error(e);
    send(e.status || 500, { error: e.message });
  }
});

firstRun();
if (dev) {
  const { createServer } = await import('vite');
  vite = await createServer({ root: path.join(ROOT, 'studio'), server: { middlewareMode: true, hmr: { server } }, appType: 'spa' });
} else if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.log('Building the studio, first time only…');
  if (spawnSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit' }).status) { console.error('The build failed. Run “npm install” first.'); process.exit(1); }
}
watchRuns(() => { for (const r of listeners) r.write('data: runs\n\n'); });
server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is taken. Try: PORT=4849 npm start` : e.message); process.exit(1); });
server.listen(PORT, '127.0.0.1', () => console.log(`Taut is open at http://localhost:${PORT}\nYour flows live in ${HOME}`));
