// The awkward cases: no Node on the computer, broken files, bad requests, two studios at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const home = fs.mkdtempSync(path.join(os.tmpdir(), "taut o'hard "));
process.env.HOME = process.env.USERPROFILE = home;
process.env.TAUT_HOME = path.join(home, '.taut');
process.env.TAUT_AI_CMD = 'echo not json';
const { store } = await import('../server/store.js');
const { serve } = await import('../server/serve.js');
const { publish } = await import('../server/publish.js');
const { install } = await import('../server/editors.js');
const win = process.platform === 'win32';
const s = await serve({ port: 4950 });
test.after(() => { s.close(); setTimeout(() => process.exit(), 200).unref(); });
const call = (method, p, body, headers = {}) => fetch(s.url.replace('localhost', '127.0.0.1') + p, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && (typeof body === 'string' ? body : JSON.stringify(body)) });

test('without Node, every command a card prints still works', { skip: win }, async () => {
  const f = store.flow('fix');
  f.nodes.find((n) => n.id === 'tests').command = 'test -z "$ELECTRON_RUN_AS_NODE" || { echo LEAKED; exit 1; }';
  store.saveFlow(f);
  publish({ name: 'taut-bare', flows: ['fix'], targets: ['codex'] });
  await install('taut-bare', 'codex');
  const rt = path.join(home, '.agents', 'skills', 'taut-bare-fix', 'runtime', 'taut.mjs');
  const env = { HOME: home, TAUT_HOME: process.env.TAUT_HOME, PATH: '/usr/bin:/bin', ELECTRON_RUN_AS_NODE: '1' };
  const sh = (c) => { const r = spawnSync('/bin/sh', ['-c', c], { env, cwd: home, encoding: 'utf8' }); return r.stdout + r.stderr; };
  let out = sh(`"${process.env.TAUT_HOME}/bin/node" "${rt}" start fix`);
  for (let i = 0; i < 8 && !/Finished/.test(out); i++) {
    const cmd = out.match(/((?:"[^"\n]*node"|node) "[^"\n]+taut\.mjs") (?:done|card|next)/)?.[1];
    assert.ok(cmd, out);
    assert.ok(cmd.startsWith('"'), `there is no plain node here: ${cmd}`);
    const ref = out.match(/\[([a-z0-9]{4}\.\d+)\]/)[1];
    const r1 = sh(`${cmd} done ${ref} pinned - <<'E'\nx\nE`);
    out = /Say how it went/.test(r1) ? sh(`${cmd} done ${ref} ${r1.match(/went: (\S+?)[ .]/)[1]} - <<'E'\nx\nE`) : r1;
    assert.doesNotMatch(out, /LEAKED|not found/);
  }
  assert.match(out, /Finished/);
});

test('broken files do not take the studio or the runtime down', async () => {
  const runs = path.join(process.env.TAUT_HOME, 'runs'); fs.mkdirSync(runs, { recursive: true });
  fs.writeFileSync(path.join(runs, 'aaaa.jsonl'), ''); fs.writeFileSync(path.join(runs, 'bbbb.jsonl'), '{"e":"enter","seq":1}\n{torn');
  fs.writeFileSync(path.join(process.env.TAUT_HOME, 'flows', 'junk.json'), '{nope');
  for (const p of ['/api/state', '/api/runs']) assert.equal((await call('GET', p)).status, 200, p);
  const rt = path.join(home, '.agents', 'skills', 'taut-bare-fix', 'runtime', 'taut.mjs');
  if (fs.existsSync(rt)) { const r = spawnSync(process.execPath, [rt, 'status'], { cwd: home, encoding: 'utf8', env: process.env }); assert.equal(r.stderr, ''); assert.match(r.stdout, /No open runs/); }
});

test('bad requests get a clear answer, never a crash', async () => {
  const cases = [
    ['PUT', '/api/flow', { id: '../../x', nodes: [], edges: [] }], ['PUT', '/api/flow', { id: 'ok' }], ['PUT', '/api/flow', { id: 'ok', name: 'x', nodes: [{ id: 'a', kind: '<b>' }], edges: [] }], ['PUT', '/api/flow', null], ['PUT', '/api/flow', 'nope{'], ['PUT', '/api/flow', '[]'], ['PUT', '/api/flow', 'null'],
    ['PUT', '/api/flow', { id: 'odd', nodes: [null], edges: [] }], ['PUT', '/api/flow', { id: 'odd', nodes: [{ id: 'a' }], edges: ['x'] }],
    ['DELETE', '/api/flow', {}], ['DELETE', '/api/skill', { id: '../prefs' }], ['PUT', '/api/skill', { id: 'a' }],
    ['POST', '/api/publish', {}], ['POST', '/api/publish', { name: '../x', flows: ['fix'], targets: ['codex'] }], ['POST', '/api/publish', { name: 'taut-x', flows: ['none'], targets: ['codex'] }],
    ['POST', '/api/install', { name: '../../etc', target: 'codex' }], ['POST', '/api/install', { name: 'taut', target: 'nope' }], ['POST', '/api/install', {}], ['POST', '/api/uninstall', { name: 'taut', target: '__proto__' }],
    ['PUT', '/api/repo', { dir: '/no/such/place' }], ['PUT', '/api/repo', { dir: 5 }], ['PUT', '/api/ai', { id: 'nope' }], ['POST', '/api/publish', { name: 'taut-x', skills: 'cold-read', targets: ['codex'] }], ['POST', '/api/publish', { name: 'taut-x', skills: ['none'], targets: ['codex'] }], ['POST', '/api/ai', { task: 'nope' }], ['POST', '/api/ai', { task: 'constructor' }],
  ];
  for (const [m, p, b] of cases) { const r = await call(m, p, b); assert.ok(r.status >= 400 && r.status < 500, `${m} ${p} ${JSON.stringify(b)} gave ${r.status}`); assert.ok((await r.json()).error); }
  const ai = await call('POST', '/api/ai', { task: 'flows', goal: 'x' }); assert.equal(ai.status, 500); assert.match((await ai.json()).error, /could not be read/);
  assert.equal((await call('GET', '/api/state')).status, 200);
});

test('other websites cannot reach it, and files outside the studio are not served', async () => {
  assert.equal((await call('POST', '/api/install', {}, { origin: 'https://evil.example' })).status, 403);
  const raw = (p, host = '127.0.0.1:' + new URL(s.url).port) => new Promise((ok) => http.get({ host: '127.0.0.1', port: new URL(s.url).port, path: p, headers: { host } }, (r) => { let b = ''; r.on('data', (d) => { b += d; }); r.on('end', () => ok({ status: r.statusCode, b })); }));
  assert.equal((await raw('/api/state', 'evil.example')).status, 403);
  assert.doesNotMatch((await raw('/..%2f..%2fpackage.json')).b, /devDependencies/);
  assert.ok((await raw('/%E0%A4%A')).status < 500, 'a malformed address');
});

test('a second studio joins the first instead of starting twice, and steps past a busy port', async () => {
  assert.deepEqual(await serve({ port: Number(new URL(s.url).port) }).then(({ url, already }) => ({ url, already })), { url: s.url, already: true });
  const busy = http.createServer((q, r) => r.end('hi')); await new Promise((ok) => busy.listen(4970, '127.0.0.1', ok));
  const other = await serve({ port: 4970 }); assert.equal(new URL(other.url).port, '4971'); other.close(); busy.close();
});
