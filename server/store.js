// Flows and skills are plain JSON under ~/.taut, one file each, easy to diff.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { layout } from '../core/layout.js';
import { flows as seedFlows } from '../seed/flows.js';
import { skills as seedSkills } from '../seed/skills.js';

export const HOME = process.env.TAUT_HOME || path.join(os.homedir(), '.taut');
const ID = /^[a-z][a-z0-9-]{0,39}$/;
export const okId = (id) => typeof id === 'string' && ID.test(id);

export const readJson = (f, or = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return or; } };
export function writeJson(f, value) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 1));
  fs.renameSync(tmp, f);
}

const file = (kind, id) => { if (!okId(id)) throw Object.assign(new Error('That name cannot be used as a file name.'), { status: 400 }); return path.join(HOME, kind, `${id}.json`); };
const KINDS = ['start', 'step', 'check', 'gate', 'end'], TEXT = ['goal', 'done', 'handoff', 'command', 'show', 'report'];
const words = (x) => x == null || (Array.isArray(x) && x.every((y) => typeof y === 'string'));
const isNode = (n) => !!n && okId(n.id) && KINDS.includes(n.kind) && typeof n.title === 'string' && TEXT.every((k) => n[k] == null || typeof n[k] === 'string')
  && ['skills', 'rules', 'reads'].every((k) => words(n[k])) && (n.outcomes == null || (Array.isArray(n.outcomes) && n.outcomes.every((o) => typeof o?.id === 'string')));
/** Everything the canvas relies on. Loose ends are fine; the wrong kind of value is not. */
export const isFlow = (b) => !!b && okId(b.id) && typeof b.name === 'string' && Array.isArray(b.nodes) && Array.isArray(b.edges)
  && b.nodes.every(isNode) && b.nodes.some((n) => n.kind === 'start') && b.edges.every((e) => e && [e.id, e.from, e.out, e.to].every((x) => typeof x === 'string'));
export const isSkill = (b) => !!b && okId(b.id) && typeof b.name === 'string' && !!b.name.trim() && typeof b.body === 'string';

const all = (kind) => {
  const dir = path.join(HOME, kind);
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => readJson(path.join(dir, f))).filter(kind === 'flows' ? isFlow : isSkill) : [];
};

export const store = {
  flows: () => all('flows'), skills: () => all('skills'),
  flow: (id) => readJson(file('flows', id)),
  saveFlow: (f) => { writeJson(file('flows', f.id), f); return f; },
  saveSkill: (s) => { writeJson(file('skills', s.id), s); return s; },
  removeFlow: (id) => fs.rmSync(file('flows', id), { force: true }),
  removeSkill: (id) => fs.rmSync(file('skills', id), { force: true }),
  prefs: () => readJson(path.join(HOME, 'prefs.json'), {}),
  savePrefs: (p) => writeJson(path.join(HOME, 'prefs.json'), { ...store.prefs(), ...p }),
};

const FIRST = ['small-diff', 'show-proof', 'test-behaviour', 'cold-read', 'read-the-error'];
/** Shipped flows nobody changed are laid out again when the layout improves. */
const LAYOUT = 2;
function freshLayout() {
  if (store.prefs().layout === LAYOUT) return;
  const bare = (f) => JSON.stringify([f.name, f.about, f.nodes.map(({ x, y, ...n }) => n), f.edges]);
  for (const s of seedFlows) { const f = store.flow(s.id); if (f && bare(f) === bare(s)) store.saveFlow({ ...layout(s), madeAt: f.madeAt, version: f.version, print: f.print, publishedAt: f.publishedAt }); }
  store.savePrefs({ layout: LAYOUT });
}

/** Give people the starter skills added since they first ran Taut, once, so deleting one sticks. */
function newSeeds() {
  const had = store.prefs().seeded || FIRST, more = seedSkills.filter((s) => !had.includes(s.id));
  if (!more.length) return;
  for (const s of more) if (!fs.existsSync(file('skills', s.id))) store.saveSkill(s);
  store.savePrefs({ seeded: [...had, ...more.map((s) => s.id)] });
}

export function firstRun() {
  if (fs.existsSync(path.join(HOME, 'flows'))) { newSeeds(); return freshLayout(); }
  for (const f of seedFlows) store.saveFlow({ ...layout(f), madeAt: Date.now() });
  for (const s of seedSkills) store.saveSkill(s);
  store.savePrefs({ seeded: seedSkills.map((s) => s.id), layout: LAYOUT });
}
