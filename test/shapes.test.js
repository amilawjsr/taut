// Whatever is on disk or sent in, the page only ever sees flows and skills it can draw.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'taut-shapes-'));
Object.assign(process.env, { HOME: home, TAUT_HOME: path.join(home, '.taut') });
const { store } = await import('../server/store.js');
const { serve } = await import('../server/serve.js');
const s = await serve({ port: 4930 });
test.after(() => { s.close(); setTimeout(() => process.exit(), 200).unref(); });
const put = (p, body) => fetch(s.url.replace('localhost', '127.0.0.1') + p, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.status);
const start = { id: 'start', kind: 'start', title: 'Start' }, step = (more) => ({ id: 'odd', name: 'Odd', nodes: [start, { id: 'a', kind: 'step', title: 'A', ...more }], edges: [] });

test('a skill needs a name the page can sort by', async () => {
  for (const name of [undefined, 5, '', '  ']) assert.equal(await put('/api/skill', { id: 'odd', name, body: 'x' }), 400, String(name));
  assert.equal(await put('/api/skill', { id: 'fine', name: 'Fine', body: 'x' }), 200);
  assert.equal(store.skills().find((k) => k.id === 'fine').about, '');
});
test('a flow with fields of the wrong kind is refused', async () => {
  for (const bad of [{ title: 5 }, { skills: 'x' }, { rules: [1] }, { reads: {} }, { outcomes: ['done'] }, { goal: {} }, { command: 7 }]) assert.equal(await put('/api/flow', step(bad)), 400, JSON.stringify(bad));
  assert.equal(await put('/api/flow', { ...step(), nodes: [] }), 400, 'no start');
  assert.equal(await put('/api/flow', step({ skills: ['cold-read'], rules: ['Be brief'], outcomes: [{ id: 'done', when: '' }] })), 200);
});
test('misshapen files are left alone on disk and out of the page', () => {
  const at = (k, n) => path.join(process.env.TAUT_HOME, k, n);
  fs.writeFileSync(at('flows', 'shape.json'), '{}'); fs.writeFileSync(at('flows', 'list.json'), '[1]'); fs.writeFileSync(at('skills', 'shape.json'), '{"id":"shape"}');
  assert.ok(store.flows().length >= 4 && store.flows().every((f) => f.nodes?.length)); assert.ok(store.skills().every((k) => typeof k.name === 'string'));
  assert.ok(fs.existsSync(at('flows', 'shape.json')));
});
