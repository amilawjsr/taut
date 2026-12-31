// The studio's local server. Loopback only; no accounts, no telemetry.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ask, engineInfo } from './ai.js';
import { EDITORS, editors, install, uninstall } from './editors.js';
import { listRuns, watchRuns } from './observe.js';
import { publish, STANDARD } from './publish.js';
import { repoFacts } from './repo.js';
import { firstRun, HOME, okId, readJson, store } from './store.js';
import { fixPath, lendNode, pickFolder } from './sys.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'studio', 'dist');
export const VERSION = readJson(path.join(ROOT, 'package.json')).version;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json' };
const no = (status, message) => { throw Object.assign(new Error(message), { status }); };

const editor = (id) => (Object.hasOwn(EDITORS, id) ? id : no(400, 'Unknown editor.'));
const named = (id) => (okId(id) ? id : no(400, 'Bad name.'));
const KINDS = ['start', 'step', 'check', 'gate', 'end'];
const isFlow = (b) => okId(b.id) && typeof b.name === 'string' && Array.isArray(b.nodes) && Array.isArray(b.edges)
  && b.nodes.every((n) => n && okId(n.id) && KINDS.includes(n.kind)) && b.edges.every((e) => e && [e.id, e.from, e.out, e.to].every((x) => typeof x === 'string'));

const repo = () => repoFacts(store.prefs().repo);
function runs() {
  const sample = readJson(path.join(ROOT, 'seed', 'sample-run.json'));
  return sample ? [...listRuns(), { ...sample, sample: true }] : listRuns();
}

/** The name “taut” always means the flows as they ship; anything edited gets its own name. */
export const release = (b) => publish({ ...b, standard: b.name === STANDARD });

const api = {
  'GET /api/hello': () => ({ app: 'taut', version: VERSION, home: HOME }),
  'GET /api/state': () => ({
    flows: store.flows(), skills: store.skills(), packs: store.prefs().packs || {}, repo: repo(), home: HOME, version: VERSION,
    targets: Object.entries(EDITORS).map(([id, t]) => ({ id, name: t.name, call: t.call('{pack}', '{flow}') })),
  }),
  'GET /api/editors': async () => ({ editors: await editors(), ai: await engineInfo() }),
  'POST /api/editors': async () => ({ editors: await editors(true), ai: await engineInfo() }),
  'PUT /api/ai': async (b) => { if (!EDITORS[editor(b.id)].login) no(400, 'That editor cannot design.'); store.savePrefs({ ai: b.id }); return engineInfo(true); },
  'PUT /api/flow': (b) => {
    if (!isFlow(b)) no(400, 'That is not a flow.');
    const had = store.flow(b.id); // the publisher owns these fields
    return store.saveFlow({ ...b, version: had?.version || 1, print: had?.print, publishedAt: had?.publishedAt });
  },
  'DELETE /api/flow': (b) => { store.removeFlow(named(b.id)); return {}; },
  'PUT /api/skill': (b) => {
    if (!okId(b.id) || typeof b.body !== 'string') no(400, 'That is not a skill.');
    return store.saveSkill({ id: b.id, name: b.name, about: b.about, body: b.body });
  },
  'DELETE /api/skill': (b) => { store.removeSkill(named(b.id)); return {}; },
  'PUT /api/repo': (b) => {
    const dir = String(b.dir || '').trim(), facts = repoFacts(dir);
    if (dir && !facts) no(400, 'There is no folder at that path.');
    store.savePrefs({ repo: facts?.dir || null });
    return { repo: facts };
  },
  'POST /api/pick': async () => ({ dir: await pickFolder() }),
  'GET /api/runs': () => runs(),
  'POST /api/ai': (b, signal) => ask(b.task, { ...b, repo: repo(), skills: store.skills() }, signal),
  'POST /api/publish': release,
  'POST /api/install': (b) => install(named(b.name), editor(b.target)),
  'POST /api/uninstall': (b) => uninstall(named(b.name), editor(b.target)),
};

const plain = (p) => { try { return decodeURIComponent(p); } catch { return '/'; } };

async function readBody(req) {
  let raw = '';
  for await (const c of req) { raw += c; if (raw.length > 4e6) no(413, 'Too large.'); }
  let b;
  try { b = JSON.parse(raw || '{}'); } catch { no(400, 'That is not JSON.'); }
  return b && typeof b === 'object' && !Array.isArray(b) ? b : no(400, 'Send a JSON object.');
}

/** Is another Taut, on the same data, already using this port? */
async function twin(port) {
  try { const r = await (await fetch(`http://127.0.0.1:${port}/api/hello`, { signal: AbortSignal.timeout(1200) })).json(); return r.app === 'taut' && r.home === HOME && r.version === VERSION; } catch { return false; }
}

/** Start the studio, or find the one already running. Resolves to its address. */
export async function serve({ port = 4848, strict = false, dev = false } = {}) {
  fixPath(); firstRun(); lendNode();
  if (!dev && !fs.existsSync(path.join(DIST, 'index.html'))) {
    console.log('Building the studio, first time only…');
    if (spawnSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' }).status) no(500, 'The build failed. Run “npm install” first.');
  }
  const listeners = new Set();
  let vite;
  const server = http.createServer(async (req, res) => {
    const send = (status, body) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
    try {
      // Only this machine's own pages may talk to us: blocks DNS rebinding and cross-site posts.
      const local = [`localhost:${port}`, `127.0.0.1:${port}`];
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
      const want = path.join(DIST, path.normalize(plain(url.pathname)));
      const file = want.startsWith(DIST + path.sep) && fs.existsSync(want) && fs.statSync(want).isFile() ? want : path.join(DIST, 'index.html');
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': /[\\/]assets[\\/]/.test(file) ? 'max-age=31536000, immutable' : 'no-cache' });
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      if (e.name === 'AbortError' || res.headersSent) return;
      if (!e.status) console.error(e);
      send(e.status || 500, { error: e.message });
    }
  });

  const listen = (p) => new Promise((ok, fail) => { server.once('error', fail); server.listen(p, '127.0.0.1', () => { server.off('error', fail); ok(); }); });
  for (const first = port; ; port++) {
    try { await listen(port); break; } catch (e) {
      if (e.code !== 'EADDRINUSE') throw e;
      if (await twin(port)) return { url: `http://localhost:${port}`, already: true };
      if (strict || port - first > 20) throw new Error(`Port ${port} is taken. Try: taut --port ${port + 1}`);
    }
  }
  if (dev) {
    const { createServer } = await import('vite');
    vite = await createServer({ root: path.join(ROOT, 'studio'), server: { middlewareMode: true, hmr: { server } }, appType: 'spa' });
  }
  watchRuns(() => { for (const r of listeners) r.write('data: runs\n\n'); });
  editors().catch(() => {}); // warm it up; the page asks next
  return { url: `http://localhost:${port}`, already: false, close: () => server.close() };
}
