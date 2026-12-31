// Installing into editors, in a throwaway home.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'taut-ed-'));
process.env.HOME = process.env.USERPROFILE = home;
process.env.TAUT_HOME = path.join(home, '.taut');
const { firstRun, store } = await import('../server/store.js');
const { publish } = await import('../server/publish.js');
const { release } = await import('../server/serve.js');
const { install, uninstall } = await import('../server/editors.js');
const { strict } = await import('../server/ai.js');
firstRun();
const skills = path.join(home, '.agents', 'skills'), has = (n) => fs.existsSync(path.join(skills, n));
const all = ['codex', 'cursor', 'copilot', 'antigravity'];

test('Taut as it comes ignores edits, and installs in every editor that uses skills', async () => {
  const f = store.flow('fix'); f.nodes.find((n) => n.id === 'tests').command = 'edited'; store.saveFlow(f);
  const r = release({ name: 'taut', targets: all });
  assert.equal(r.commands.some((c) => c.command === 'edited'), false);
  for (const t of all) await install('taut', t);
  for (const d of ['.agents/skills', '.cursor/skills', '.copilot/skills', '.gemini/config/skills']) assert.ok(fs.existsSync(path.join(home, d, 'taut-fix', 'SKILL.md')), d);
  assert.match(fs.readFileSync(path.join(skills, 'taut-fix', 'SKILL.md'), 'utf8'), /\.agents\/skills\/taut-fix/);
  assert.deepEqual(Object.keys(store.prefs().packs.taut.installed), all);
});

test('your own version sits beside it, and each is removed on its own', async () => {
  publish({ name: 'taut-mine', flows: ['fix'], targets: ['codex'] });
  await install('taut-mine', 'codex');
  assert.ok(has('taut-fix') && has('taut-mine-fix'));
  await uninstall('taut', 'codex');
  assert.ok(!has('taut-fix') && has('taut-mine-fix'));
});

test('a skill Taut did not make is never overwritten or removed', async () => {
  fs.mkdirSync(path.join(skills, 'taut-build'), { recursive: true });
  fs.writeFileSync(path.join(skills, 'taut-build', 'SKILL.md'), 'mine');
  release({ name: 'taut', targets: ['codex'] });
  await assert.rejects(install('taut', 'codex'), /did not make/);
  await uninstall('taut', 'codex');
  assert.equal(fs.readFileSync(path.join(skills, 'taut-build', 'SKILL.md'), 'utf8'), 'mine');
});

test('optional fields become nullable for tools that want every field listed', () => {
  const s = strict({ type: 'object', properties: { a: { type: 'string' }, b: { type: 'number' } }, required: ['a'] });
  assert.deepEqual(s.required, ['a', 'b']);
  assert.deepEqual(s.properties.b.anyOf[1], { type: 'null' });
});

test('a run survives an editor that may not write to the home folder', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
  const h = fs.mkdtempSync(path.join(os.tmpdir(), 'taut-ro-')), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'taut-tmp-'));
  const env = { ...process.env, HOME: h, TMPDIR: tmp, CLAUDE_CODE_SESSION_ID: 's1' }; delete env.TAUT_HOME;
  const rt = path.join(home, '.cursor', 'skills', 'taut-fix', 'runtime', 'taut.mjs'), taut = (...a) => spawnSync(process.execPath, [rt, ...a], { env, cwd: h, encoding: 'utf8' });
  fs.chmodSync(h, 0o500);
  const r = taut('start', 'fix'); assert.match(r.stdout, /Pin the bug down/, r.stderr);
  assert.match(taut('status').stdout, /Pin the bug down/);
  fs.chmodSync(h, 0o700);
  const seen = spawnSync(process.execPath, ['-e', `import(${JSON.stringify(new URL('../server/observe.js', import.meta.url).href)}).then((m) => console.log(m.listRuns().length))`], { env, encoding: 'utf8' });
  assert.equal(seen.stdout.trim(), '1', seen.stderr);
});
