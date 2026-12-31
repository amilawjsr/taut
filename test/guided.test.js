// Skills on their own, the newer AI tools, and what happens to people who already had Taut.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'taut-guided-')), win = process.platform === 'win32';
Object.assign(process.env, { HOME: home, USERPROFILE: home, TAUT_HOME: path.join(home, '.taut') });
delete process.env.TAUT_AI_CMD;
const { store, firstRun } = await import('../server/store.js');
const { publish } = await import('../server/publish.js');
const { install, uninstall } = await import('../server/editors.js');
const { DESIGNERS } = await import('../server/ai.js');
const { layout } = await import('../core/layout.js');
const { flows: seeds } = await import('../seed/flows.js').then((m) => ({ flows: m.flows || m.default }));

/** A stand-in for an editor's own command. It writes down what it was asked. */
const tool = (name, body) => {
  const js = path.join(home, `${name}.mjs`), sh = path.join(home, name);
  fs.writeFileSync(js, `import fs from 'node:fs';const a=process.argv.slice(2);${body}`);
  fs.writeFileSync(sh, `#!/bin/sh\nexec "${process.execPath}" "${js}" "$@"\n`); fs.chmodSync(sh, 0o755);
  return sh;
};

test('Grok gets the whole question in a file, and its answer is read', { skip: win }, async () => {
  const bin = tool('grok', `const t=fs.readFileSync(a[a.indexOf('--prompt-file')+1],'utf8');console.log(JSON.stringify({text:'Here you go: '+JSON.stringify({asked:t.includes('Make tea')&&t.includes('Reply with JSON')}),usage:{input_tokens:5,output_tokens:2}}));`);
  const r = await DESIGNERS.grok(bin, 'Make tea', { type: 'object', properties: {}, required: [] });
  assert.deepEqual(r, { data: { asked: true }, used: { read: 5, wrote: 2 } });
});

test('Antigravity gets the question on stdin, and its answer is read', { skip: win }, async () => {
  const bin = tool('agy', `let t='';for await(const c of process.stdin)t+=c;const q=JSON.parse(t);const s=JSON.parse(fs.readFileSync(a[a.indexOf('--json-schema')+1],'utf8'));console.log(JSON.stringify({event:'system'}));console.log(JSON.stringify({event:'result',result:{structured_output:{asked:q.message.content.includes('Make tea')&&s.type==='object'},usage:{input_tokens:7,output_tokens:3}}}));`);
  const r = await DESIGNERS.antigravity(bin, 'Make tea', { type: 'object', properties: {}, required: [] });
  assert.deepEqual(r, { data: { asked: true }, used: { read: 7, wrote: 3 } });
});

test('a tool that fails says why', { skip: win }, async () => {
  for (const id of ['grok', 'antigravity']) await assert.rejects(DESIGNERS[id](tool(`bad-${id}`, `console.error('You are not signed in');process.exit(1)`), 'x', { type: 'object', properties: {}, required: [] }), /not signed in/);
});

test('one skill can be a plugin of its own, and leaves nothing behind', async () => {
  firstRun();
  publish({ name: 'taut-solo', skills: ['plan-first'], targets: ['codex', 'grok'] });
  for (const [id, at] of [['codex', '.agents/skills'], ['grok', '.grok/skills']]) {
    const dir = path.join(home, at, 'taut-solo-plan-first');
    await install('taut-solo', id);
    assert.match(fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8'), /propose anything/);
    await uninstall('taut-solo', id);
    assert.ok(!fs.existsSync(dir), id);
  }
  assert.deepEqual(store.prefs().packs['taut-solo'].skills, ['plan-first']);
});

test('people who had Taut get the new starter skills once, and keep what they changed or deleted', () => {
  store.savePrefs({ seeded: undefined, layout: undefined });
  fs.rmSync(path.join(process.env.TAUT_HOME, 'skills', 'plan-first.json'));
  const mine = store.flow('fix'); mine.nodes[1].goal = 'My own words.'; mine.nodes[1].x = 9; store.saveFlow(mine);
  const plain = store.flow('orient'); plain.nodes[1].x = 9; store.saveFlow(plain);
  firstRun();
  assert.ok(store.skills().some((k) => k.id === 'plan-first'));
  assert.equal(store.flow('fix').nodes[1].x, 9);
  assert.notEqual(store.flow('orient').nodes[1].x, 9);
  fs.rmSync(path.join(process.env.TAUT_HOME, 'skills', 'plan-first.json')); firstRun();
  assert.ok(!store.skills().some((k) => k.id === 'plan-first'));
});

test('a row can be as long as it is asked to be', () => {
  const f = seeds[0], wide = (l) => Math.max(...l.nodes.map((n) => n.x));
  assert.ok(wide(layout(f, 99)) > wide(layout(f)));
});

test('the installer uses what is there, and says what is missing', { skip: win }, () => {
  const sh = (PATH) => spawnSync('/bin/sh', [new URL('../install.sh', import.meta.url).pathname.replace(/%20/g, ' ')], { encoding: 'utf8', env: { HOME: home, PATH, TAUT_VERSION: '1.2.3-beta.4', TAUT_BASE: '/from' } });
  const bin = path.join(home, 'bin'); fs.mkdirSync(bin);
  for (const t of ['sed', 'head', 'cat']) fs.symlinkSync(spawnSync('/bin/sh', ['-c', `command -v ${t}`], { encoding: 'utf8' }).stdout.trim(), path.join(bin, t));
  const none = sh(bin); assert.equal(none.status, 1); assert.match(none.stdout, /needs Node 20 or newer, or Python/);
  fs.writeFileSync(path.join(bin, 'uv'), `#!/bin/sh\n[ "$2" = dir ] && echo "${bin}" || echo "uv $*"\n`); fs.chmodSync(path.join(bin, 'uv'), 0o755);
  const uv = sh(bin); assert.equal(uv.status, 0, uv.stderr); assert.match(uv.stdout, /\/from\/taut_studio-1\.2\.3b4-py3-none-any\.whl/);
});
