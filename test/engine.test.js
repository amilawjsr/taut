import test from 'node:test';
import assert from 'node:assert/strict';
import { card, digest, estimate, fold, nodeOf, problems, route, tokens } from '../core/engine.js';
import { isBack, layout, SIZE } from '../core/layout.js';
import { insights } from '../core/insights.js';
import { flows } from '../seed/flows.js';
import { skills } from '../seed/skills.js';

const lib = Object.fromEntries(skills.map((s) => [s.id, s]));
const begin = (flow, ...more) => fold([{ e: 'start', run: 'aaaa', flow, t: 1 }, ...more]);

for (const f of flows) {
  test(`starter flow ${f.id} is sound and its cards are short`, () => {
    assert.deepEqual(problems(f), []);
    const s = begin(f);
    for (const n of f.nodes) {
      for (const k of n.skills || []) assert.ok(lib[k], k);
      if (n.kind === 'step') assert.ok(tokens(card(s, n, { library: lib, mode: 'inside' })) < 420, `${n.id} card is too long`);
    }
  });
  test(`layout of ${f.id} has no overlaps`, () => {
    const l = layout(f);
    for (const a of l.nodes) for (const b of l.nodes) if (a.id < b.id) {
      const hit = a.x < b.x + SIZE[b.kind][0] && b.x < a.x + SIZE[a.kind][0] && a.y < b.y + SIZE[b.kind][1] && b.y < a.y + SIZE[a.kind][1];
      assert.ok(!hit, `${a.id} over ${b.id}`);
    }
  });
}

test('retry threads run backwards', () => {
  const l = layout(flows[0]);
  assert.ok(isBack(l, l.edges.find((e) => e.from === 'tests' && e.out === 'fail')));
});

test('problems are found', () => {
  const f = structuredClone(flows[0]);
  f.edges = f.edges.filter((e) => e.from !== 'mend');
  const p = problems(f);
  assert.ok(p.some((x) => x.node === 'mend' && /leads nowhere/.test(x.text)));
  assert.ok(p.some((x) => x.node === 'tests' && x.level === 'warn'));
});

test('a skill is delivered once to the main thread', () => {
  const f = flows[1], make = nodeOf(f, 'make');
  assert.match(card(begin(f), make, { library: lib }), /Small diff:/);
  const again = begin(f, { e: 'enter', seq: 1, node: 'make', skills: ['small-diff'], t: 2 });
  assert.doesNotMatch(card(again, make, { library: lib }), /Small diff:/);
});

test('hand-offs reach whoever has not seen them, and nobody else', () => {
  const f = flows[0];
  const log = [
    { e: 'enter', seq: 1, node: 'pin', t: 2 }, { e: 'leave', node: 'pin', out: 'pinned', note: 'PIN-NOTE', t: 3 },
    { e: 'enter', seq: 2, node: 'cause', t: 4 },
  ];
  const s = begin(f, ...log);
  assert.match(card(s, nodeOf(f, 'cause'), { mode: 'inside' }), /PIN-NOTE/);
  assert.doesNotMatch(card(s, nodeOf(f, 'cause')), /PIN-NOTE/);
  const mend = card(begin(f, ...log, { e: 'leave', node: 'cause', out: 'done', note: 'CAUSE-NOTE', t: 5 }), nodeOf(f, 'mend'));
  assert.match(mend, /CAUSE-NOTE/);
  assert.doesNotMatch(mend, /PIN-NOTE/);
});

test('loops stop, and can be allowed to go on', () => {
  const ev = [];
  for (let i = 1; i <= 3; i++) {
    ev.push({ e: 'enter', seq: i * 2, node: 'mend', t: i }, { e: 'leave', node: 'mend', out: 'done', t: i },
      { e: 'enter', seq: i * 2 + 1, node: 'tests', t: i }, { e: 'leave', node: 'tests', out: 'fail', t: i });
  }
  assert.equal(route(begin(flows[0], ...ev)).stuck.id, 'mend');
  assert.equal(route(begin(flows[0], ...ev, { e: 'allow', t: 9 })).to.id, 'mend');
});

test('digest keeps the failure and drops the noise', () => {
  const noise = Array.from({ length: 500 }, (_, i) => `ok ${i} fine`).join('\n');
  const d = digest(`${noise}\n\x1b[31mAssertionError: expected 3 to equal 4\x1b[0m\n  at sum.js:9\n${noise}`);
  assert.match(d, /expected 3 to equal 4/);
  assert.match(d, /sum\.js:9/);
  assert.ok(d.length < 900);
  assert.ok(!d.includes('\x1b'));
});

test('insights offer a fix for a step over budget', () => {
  const use = { setup: 0, read: 30000, wrote: 2000, reread: 0, replies: 1 };
  const run = { source: 'claude', steps: [{ node: 'mend', out: 'done', at: 1, left: 2, use }] };
  const [first] = insights(flows[0], [run, run]);
  assert.equal(first.node, 'mend');
  assert.equal(first.patch.set.where, 'fresh');
});

test('all instructions in the largest starter flow stay lean', () => {
  const e = estimate(flows[1], lib);
  assert.ok(e.instructions < 2600, String(e.instructions));
});
