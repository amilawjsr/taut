// Drives the published plugin the way an agent would, in a throwaway home.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'taut-home-'));
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'taut work-'));
process.env.TAUT_HOME = home;
const { firstRun, store } = await import('../server/store.js');
const { publish } = await import('../server/publish.js');
const { attribute, claudeReplies, codexReplies } = await import('../server/observe.js');
const { adopt } = await import('../server/ai.js');

firstRun();
const fix = store.flow('fix');
fix.nodes.find((n) => n.id === 'tests').command = `node -e "if (!require('fs').existsSync('fixed')) { console.log('Error: expected fixed'); process.exit(1) }"`;
store.saveFlow(fix);
const made = publish({ name: 'taut', flows: ['fix', 'build'], targets: ['claude', 'codex', 'cursor', 'copilot', 'antigravity'] });
const plugin = made.out[0].dir;

const env = { ...process.env, TAUT_HOME: home, CLAUDECODE: '1', CLAUDE_CODE_SESSION_ID: 'sess-1' };
const bin = path.join(plugin, 'bin', 'taut-run'), win = process.platform === 'win32'; // on Windows, editors run it through Git Bash
const taut = (args, input = '') => spawnSync(win ? 'C:\\Program Files\\Git\\bin\\bash.exe' : bin, win ? [bin, ...args] : args, { cwd: work, env, input, encoding: 'utf8' }).stdout.trim();
const ref = (t) => t.match(/\[([a-z0-9]{4}\.\d+)\]/)[1];

test('a whole run: subagent step, failing check, retry, finish', () => {
  let t = taut(['start', 'fix']);
  assert.match(t, /Pin the bug down/);
  assert.match(t, /Test behaviour:/);
  const first = ref(t), run = first.split('.')[0];
  assert.match(taut(['done', first]), /Say how it went: pinned or not-seen/);
  assert.match(taut(['done', first, 'pinned']), /hands something on/);
  t = taut(['done', first, 'pinned', '-'], 'a.test.js "adds": got 3 $(date) `x`');
  assert.match(t, /Hand this to one new subagent \(model sonnet\)/);
  assert.match(taut(['done', first, 'pinned', '-'], 'again'), /Hand this to one/, 'a repeated call is harmless');

  const inner = taut(['card', ref(t)]);
  assert.match(inner, /got 3 \$\(date\) `x`/, 'hand-offs are never run by a shell');
  assert.match(inner, /-q - <<'E'/);
  assert.equal(taut(['done', ref(t), '-q', '-'], 'sum.js:4 subtracts'), 'Recorded.');
  t = taut(['next', run]);
  assert.match(t, /Mend it/);
  assert.match(t, /sum\.js:4 subtracts/);

  t = taut(['done', ref(t)]);
  assert.match(t, /“All tests” failed \(exit 1\)/);
  assert.match(t, /expected fixed/);
  assert.doesNotMatch(t, /Small diff:/, 'skills are not sent twice');
  fs.writeFileSync(path.join(work, 'fixed'), '');
  t = taut(['done', ref(t)]);
  assert.match(t, /“All tests” passed/);
  assert.match(t, /Finished/);
  assert.match(taut(['next', run]), /over \(finished\)/);
});

test('hooks: silent when idle, nudge once, restore after compaction', () => {
  const say = (kind, extra = {}) => taut(['hook', kind], JSON.stringify({ session_id: 'sess-1', ...extra }));
  assert.equal(say('stop'), '');
  assert.equal(say('resume'), '');
  const t = taut(['start', 'fix']);
  assert.match(say('resume'), /Pin the bug down/);
  assert.equal(say('stop', { background_tasks: [{}] }), '');
  assert.equal(JSON.parse(say('stop')).decision, 'block');
  assert.equal(say('stop'), '');
  taut(['stop', ref(t).split('.')[0]]);
  assert.equal(say('stop'), '');
});

test('a gate needs a real answer', () => {
  let t = taut(['start', 'fix']);
  t = taut(['done', ref(t), 'not-seen', '-'], 'tried twice');
  assert.match(t, /Ask for a lead/);
  assert.match(taut(['done', ref(t), 'approve']), /has not answered/);
  taut(['hook', 'human'], JSON.stringify({ session_id: 'sess-1' }));
  assert.match(taut(['done', ref(t), 'changes', '-'], 'it needs a leap year'), /Pin the bug down/);
});

test('loops end by asking the user', () => {
  fs.unlinkSync(path.join(work, 'fixed'));
  let t = taut(['start', 'fix']);
  const run = ref(t).split('.')[0];
  t = taut(['done', ref(t), 'pinned', '-'], 'x');
  taut(['done', ref(t), '-q', '-'], 'y');
  t = taut(['next', run]);
  for (let i = 0; i < 3; i++) t = taut(['done', ref(t)]);
  assert.match(t, /Stopped: “Mend it” already ran 3 times/);
  assert.match(taut(['allow', run]), /Mend it/);
});

test('published flows are live, and fall back to the bundled copy', () => {
  const f = path.join(home, 'published', 'taut', 'fix.json');
  const live = JSON.parse(fs.readFileSync(f, 'utf8'));
  live.flow.version++;
  live.flow.nodes.find((n) => n.id === 'pin').title = 'Edited later';
  fs.writeFileSync(f, JSON.stringify(live));
  assert.match(taut(['start', 'fix']), /Edited later/);
  fs.renameSync(f, `${f}.away`);
  assert.match(taut(['start', 'fix']), /Pin the bug down/);
});

test('other editors get a folder that runs on its own', () => {
  const skill = path.join(made.out[1].dir, 'taut-fix');
  assert.match(fs.readFileSync(path.join(skill, 'agents', 'openai.yaml'), 'utf8'), /allow_implicit_invocation: false/);
  const { CLAUDECODE, CLAUDE_CODE_SESSION_ID, ...plain } = env;
  const t = spawnSync('node', [path.join(skill, 'runtime', 'taut.mjs'), 'start', 'fix'], { cwd: work, env: plain, encoding: 'utf8' }).stdout;
  assert.match(t, /Then: node ".*taut\.mjs" done/);
});

test('drafts and unsafe names are refused', () => {
  const f = store.flow('orient');
  f.nodes[1].status = 'draft';
  store.saveFlow(f);
  assert.throws(() => publish({ name: 'taut', flows: ['orient'], targets: ['claude'] }), /still a draft/);
  assert.throws(() => publish({ name: '../x', flows: ['fix'], targets: ['claude'] }), /Name the plugin/);
  assert.throws(() => store.flow('../../etc'), /file name/);
});

test('republishing an unchanged flow keeps its version', () => {
  const v = store.flow('fix').version;
  publish({ name: 'taut', flows: ['fix'], targets: ['claude'] });
  assert.equal(store.flow('fix').version, v);
  const f = store.flow('fix');
  f.nodes[1].goal += ' Now.';
  store.saveFlow(f);
  publish({ name: 'taut', flows: ['fix'], targets: ['claude'] });
  assert.equal(store.flow('fix').version, v + 1);
});

test('each reply is charged to the step that was open', () => {
  const p = [{ node: 'a', at: 10 }, { node: 'b', at: 20 }, { node: 'finish', at: 30 }];
  const u = (t, wrote) => ({ t, setup: 0, read: 0, wrote, reread: 0, replies: 1 });
  const s = attribute(p, [u(5, 1), u(12, 2), u(25, 4), u(31, 8), u(60, 16)], 30, [{ t: 50 }]);
  assert.deepEqual(s.map((x) => x.use.wrote), [2, 4, 8]);
});

test('transcripts: repeated lines count once, startup is kept apart', () => {
  const f = path.join(work, 'claude.jsonl');
  const line = (id, out, extra = {}) => JSON.stringify({ type: 'assistant', timestamp: '2026-01-01T00:00:00Z', message: { id, model: 'm', usage: { input_tokens: 5, cache_creation_input_tokens: 100, cache_read_input_tokens: 7, output_tokens: out, ...extra } } });
  fs.writeFileSync(f, [line('a', 1), line('a', 9), line('b', 3)].join('\n'));
  const { replies } = claudeReplies([f]);
  assert.deepEqual(replies.map((r) => [r.setup, r.read, r.wrote]), [[105, 0, 9], [0, 105, 3]]);
  const c = path.join(work, 'codex.jsonl');
  const count = JSON.stringify({ timestamp: '2026-01-01T00:00:00Z', type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: { input_tokens: 100, cached_input_tokens: 60, output_tokens: 4 } } } });
  fs.writeFileSync(c, [count, count].join('\n'));
  assert.deepEqual(codexReplies(c).replies[1], { t: Date.parse('2026-01-01T00:00:00Z'), setup: 0, read: 40, wrote: 4, reread: 60, replies: 1 });
});

test('a generated flow arrives as drafts; untouched steps stay approved', () => {
  const base = store.flow('orient');
  base.nodes.forEach((n) => { n.status = 'approved'; });
  const raw = structuredClone(base);
  raw.nodes.find((n) => n.id === 'write').goal = 'Something else.';
  const f = adopt(raw, base);
  assert.deepEqual(f.nodes.filter((n) => n.status === 'draft').map((n) => n.id), ['write']);
  assert.deepEqual(f.issues, []);
});
