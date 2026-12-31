import { create } from 'zustand';
import { layout } from '../../core/layout.js';
import { edgeFrom, outs } from '../../core/engine.js';
import type { Edge, Flow, FlowNode, Kind, Repo, Run, Skill } from './types';

export async function call<T = any>(method: string, url: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, { method, signal, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  } catch (e: any) {
    if (e.name === 'AbortError') throw e;
    throw new Error('The studio’s server is not answering. Start Taut again.');
  }
  const data = await r.json().catch(() => ({ error: 'Unreadable answer from the server.' }));
  if (!r.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

export type Page = 'home' | 'flows' | 'new' | 'skills' | 'skill' | 'install' | 'guide';
export interface Editor { id: string; name: string; here: boolean; designs: boolean; cli: boolean; signedIn: boolean | null; login: string | null; get: string; plan: string | null; setup: string | null }
export type Mode = 'design' | 'rehearse' | 'runs';
/** A pending or finished request for AI versions. */
export interface Ask {
  task: 'flows' | 'edit' | 'step' | 'skill' | 'skills'; ask: string; node?: string; skill?: Skill | null; use?: string[];
  state: 'busy' | 'ready' | 'error'; since: number; options?: any[]; error?: string; used?: { read: number; wrote: number } | null;
}

interface S {
  ready: boolean; flows: Record<string, Flow>; skills: Record<string, Skill>; runs: Run[]; repo: Repo | null; packs: Record<string, any>;
  ai: { ready: boolean; picked: boolean; id: string | null; name: string | null }; editors: Editor[] | null; targets: { id: string; name: string; call: string }[]; home: string; version: string;
  page: Page; guide: string; skillId: string | null; picks: string[]; tray: string | null; flowId: string | null; mode: Mode; sel: string | null; runId: string | null;
  ask: Ask | null; sheet: 'connect' | null; toast: string | null; past: Flow[]; future: Flow[]; fit: number;
}

export const useStore = create<S>(() => ({
  ready: false, flows: {}, skills: {}, runs: [], repo: null, packs: {}, ai: { ready: true, picked: false, id: null, name: null }, editors: null, targets: [], home: '', version: '', guide: 'claude',
  page: 'home', skillId: null, picks: [], tray: null, flowId: null, mode: 'design', sel: null, runId: null, ask: null, sheet: null, toast: null, past: [], future: [], fit: 0,
}));
const set = useStore.setState, get = useStore.getState;
const byId = <T extends { id: string }>(a: T[]) => Object.fromEntries(a.map((x) => [x.id, x]));

let toastTimer: any;
export const say = (toast: string) => { set({ toast }); clearTimeout(toastTimer); toastTimer = setTimeout(() => set({ toast: null }), 5000); };
const oops = (e: any) => { if (e.name !== 'AbortError') say(e.message); };

export async function boot() {
  const s = await call('GET', '/api/state');
  set({ ...s, flows: byId(s.flows), skills: byId(s.skills), ready: true });
  const read = () => {
    const [, page, id, mode] = location.hash.split('/');
    if (page === 'flow' && get().flows[id]) set({ flowId: id, mode: (['rehearse', 'runs'].includes(mode) ? mode : 'design') as Mode, sel: null, past: [], future: [], fit: get().fit + 1 });
    else set({ flowId: null, page: (['flows', 'new', 'skills', 'skill', 'install', 'guide'].includes(page) ? page : 'home') as Page, skillId: page === 'skill' ? id || null : null, sel: null, ...(page === 'guide' && id ? { guide: id } : {}) });
  };
  addEventListener('hashchange', () => { read(); scrollTo(0, 0); }); read();
  look();
  const pull = () => call<Run[]>('GET', '/api/runs').then((runs) => set({ runs })).catch(() => {});
  pull();
  new EventSource('/api/live').onmessage = pull;
  // Transcripts can lag a step behind the run log, so look again while something is live.
  setInterval(() => { if (get().runs.some((r) => r.status === 'running')) pull(); }, 4000);
}
export const go = (path: string) => { location.hash = path; };

/** Which editors are here, and which AI designs. Slower than the rest, so it comes second. */
export const look = (again = false) => call(again ? 'POST' : 'GET', '/api/editors', again ? {} : undefined).then((r) => set(r)).catch(oops);
export const chooseAI = (id: string) => call('PUT', '/api/ai', { id }).then((ai) => set({ ai })).catch(oops);

/* flows */
const timers: Record<string, any> = {};
function persist(f: Flow) {
  clearTimeout(timers[f.id]);
  timers[f.id] = setTimeout(() => { delete timers[f.id]; call('PUT', '/api/flow', f).catch(oops); }, 350);
}
// Closing the window must not lose the last edit.
addEventListener('pagehide', () => {
  for (const id of Object.keys(timers)) if (get().flows[id]) fetch('/api/flow', { method: 'PUT', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(get().flows[id]) }).catch(() => {});
});
const cancel = (id: string) => { clearTimeout(timers[id]); delete timers[id]; };
export async function flush(id: string) { cancel(id); await call('PUT', '/api/flow', get().flows[id]); }

let lastEdit = { key: '', at: 0 };
/** Change the open flow. Edits with the same key in quick succession undo as one. */
export function edit(fn: (f: Flow) => Flow, key = '') {
  const s = get(), f = s.flows[s.flowId!];
  const next = fn(f);
  if (next === f) return;
  const now = Date.now(), merge = key && key === lastEdit.key && now - lastEdit.at < 1200;
  lastEdit = { key, at: now };
  set({ flows: { ...s.flows, [f.id]: next }, past: merge ? s.past : [...s.past.slice(-60), f], future: [] });
  persist(next);
}
export function undo(dir: 1 | -1 = 1) {
  const s = get(), f = s.flows[s.flowId!];
  const from = dir === 1 ? s.past : s.future, f2 = from.at(-1);
  if (!f2) return;
  const rest = from.slice(0, -1);
  set({ flows: { ...s.flows, [f.id]: f2 }, past: dir === 1 ? rest : [...s.past, f], future: dir === 1 ? [...s.future, f] : rest });
  persist(f2);
}
/** What a person writes counts as approved. Only steps an AI wrote wait to be checked. */
export const patch = (id: string, p: Partial<FlowNode>, key = '') =>
  edit((f) => ({ ...f, nodes: f.nodes.map((n) => (n.id === id ? { ...n, ...p } : n)) }), key && `${id}.${key}`);

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 30).replace(/-+$/, '') || 'step';
const free = (base: string, taken: (id: string) => boolean) => { let id = base; for (let i = 2; taken(id); i++) id = `${base}-${i}`; return id; };

const blank: Record<Kind, Partial<FlowNode>> = {
  start: { title: 'Start', status: 'approved' },
  step: { title: 'New step', goal: '', where: 'here', tier: 'standard', budget: 8000, words: 80 },
  check: { title: 'New check', command: '', timeout: 100 },
  gate: { title: 'Ask me first', show: '' },
  end: { title: 'Finish', report: '' },
};
export function addNode(kind: Kind, at: { x: number; y: number }, from?: { node: string; out: string }, more: Partial<FlowNode> = {}) {
  const f = get().flows[get().flowId!];
  const id = free(kind === 'end' ? 'finish' : more.title ? slug(more.title) : kind, (x) => f.nodes.some((n) => n.id === x));
  edit((f) => ({
    ...f, nodes: [...f.nodes, { status: 'approved', ...blank[kind], ...more, id, kind, ...at } as FlowNode],
    edges: from ? [...f.edges.filter((e) => !(e.from === from.node && e.out === from.out)), tie(f, from.node, from.out, id)] : f.edges,
  }));
  set({ sel: id });
}
/** Slip a new node into the middle of a thread. */
export function insertNode(kind: Kind, edge: string, more: Partial<FlowNode> = {}) {
  const f = get().flows[get().flowId!], e = f.edges.find((x) => x.id === edge)!, a = f.nodes.find((n) => n.id === e.from)!, b = f.nodes.find((n) => n.id === e.to)!;
  const id = free(more.title ? slug(more.title) : kind, (x) => f.nodes.some((n) => n.id === x)), exit = { check: 'pass', gate: 'approve' }[kind as string] || 'done';
  edit((f) => {
    const g = { ...f, nodes: [...f.nodes, { status: 'approved', ...blank[kind], ...more, id, kind, x: ((a.x || 0) + (b.x || 0)) / 2, y: ((a.y || 0) + (b.y || 0)) / 2 } as FlowNode], edges: f.edges.map((x) => (x.id === edge ? { ...x, to: id } : x)) };
    return layout({ ...g, edges: [...g.edges, tie(g, id, exit, e.to)] }) as Flow;
  });
  set({ sel: id, fit: get().fit + 1 });
}
/** The step a skill becomes when it is stitched in. */
export const stepFor = (s: Skill): Partial<FlowNode> => ({ title: s.name, goal: `Do the “${s.name}” part of the task. ${s.about}`.trim(), skills: [s.id] });
/** Stitch a skill in after the selected step, or as the last one before the finish. */
export function stitchIn(s: Skill) {
  const f = get().flows[get().flowId!], from = f.nodes.find((n) => n.id === get().sel && n.kind !== 'end');
  const start = from || f.nodes.find((n) => n.kind === 'start')!;
  let e = from && edgeFrom(f, from.id, outs(from)[0].id);
  // Walk the main path and keep the last thread that is not already past the work.
  if (!from) for (let at: FlowNode | undefined = start, seen = new Set<string>(); at && at.kind !== 'end' && !seen.has(at.id);) {
    seen.add(at.id); const next: any = edgeFrom(f, at.id, outs(at)[0].id); if (!next) { e = undefined; break; } e = next; at = f.nodes.find((n) => n.id === next.to);
  }
  if (e) return insertNode('step', e.id, stepFor(s));
  const last = from || f.nodes.filter((n) => n.kind !== 'end').at(-1)!;
  addNode('step', { x: (last.x || 0) + 320, y: last.y || 0 }, { node: last.id, out: outs(last)[0].id }, stepFor(s));
}
export const attach = (node: string, skill: string) => edit((f) => ({ ...f, nodes: f.nodes.map((n) => (n.id === node && n.kind === 'step' && !n.skills?.includes(skill) ? { ...n, skills: [...(n.skills || []), skill] } : n)) }));

/** A whole workflow from skills in order, with the two extras most people want. */
export function stitched(name: string, about: string, skills: Skill[], { ask, command }: { ask: boolean; command: string }): Flow {
  const nodes: any[] = [{ id: 'start', kind: 'start', title: 'Start' }], edges: any[] = [];
  let from = 'start', out = 'go', n = 0;
  const tie = (to: string) => edges.push({ id: `t${++n}`, from, out, to });
  skills.forEach((s, i) => {
    const id = free(slug(s.name), (x) => nodes.some((y) => y.id === x));
    tie(id); nodes.push({ ...blank.step, ...stepFor(s), id, kind: 'step' }); from = id; out = 'done';
    if (ask && i === 0) { tie('ask-me'); nodes.push({ id: 'ask-me', kind: 'gate', title: 'Ask me first', show: 'what you found or plan to do, in under 12 lines' }); edges.push({ id: `t${++n}`, from: 'ask-me', out: 'changes', to: id }); from = 'ask-me'; out = 'approve'; }
  });
  if (command.trim()) { const back = from === 'ask-me' ? nodes[1].id : from; tie('must-pass'); nodes.push({ id: 'must-pass', kind: 'check', title: 'Must pass', command: command.trim(), timeout: 100 }); edges.push({ id: `t${++n}`, from: 'must-pass', out: 'fail', to: back }); from = 'must-pass'; out = 'pass'; }
  tie('finish'); nodes.push({ id: 'finish', kind: 'end', title: 'Finish', report: 'Tell the user what changed and how it was checked, in a few lines.' });
  return layout({ id: '', name: name.trim() || 'My workflow', about, version: 1, nodes: nodes.map((x) => ({ status: 'approved', ...x })), edges } as any) as any;
}

export function duplicate(id: string) {
  const f = get().flows[get().flowId!], n = f.nodes.find((x) => x.id === id);
  if (!n || n.kind === 'start') return;
  const next = free(`${n.id}-copy`.slice(0, 34), (x) => f.nodes.some((y) => y.id === x));
  edit((f) => ({ ...f, nodes: [...f.nodes, { ...n, id: next, title: `${n.title} copy`, history: undefined, x: (n.x || 0) + 40, y: (n.y || 0) + 180 }] }));
  set({ sel: next });
}
const tie = (f: Flow, from: string, out: string, to: string): Edge => ({ id: free(`t${f.edges.length + 1}`, (x) => f.edges.some((e) => e.id === x)), from, out, to });
export const connect = (from: string, out: string, to: string) => edit((f) => ({ ...f, edges: [...f.edges.filter((e) => !(e.from === from && e.out === out)), tie(f, from, out, to)] }));
export const removeEdge = (id: string) => edit((f) => ({ ...f, edges: f.edges.filter((e) => e.id !== id) }));
export function removeNode(id: string) {
  edit((f) => {
    const n = f.nodes.find((x) => x.id === id);
    if (!n || n.kind === 'start') return f;
    // Heal the gap when the step sat on a simple line.
    const into = f.edges.filter((e) => e.to === id), exits = f.edges.filter((e) => e.from === id && e.to !== id);
    const heal = exits.length === 1 || n.kind === 'check' ? exits.find((e) => e.out !== 'fail') : null;
    return {
      ...f, nodes: f.nodes.filter((x) => x.id !== id).map((x) => (x.reads?.includes(id) ? { ...x, reads: x.reads.filter((r) => r !== id) } : x)),
      edges: f.edges.filter((e) => e.from !== id && e.to !== id).concat(heal ? into.filter((e) => e.from !== id).map((e) => ({ ...e, to: heal.to })) : []),
    };
  });
  set({ sel: null });
}
export function setOutcomes(id: string, next: FlowNode['outcomes']) {
  edit((f) => {
    const node = f.nodes.find((n) => n.id === id)!;
    const before = outs(node), changed = { ...node, outcomes: next?.length ? next : undefined }, after = outs(changed);
    return {
      ...f, nodes: f.nodes.map((n) => (n.id === id ? changed : n)),
      // Threads follow a renamed outcome by position.
      edges: f.edges.flatMap((e) => {
        if (e.from !== id) return [e];
        if (after.some((o) => o.id === e.out)) return [e];
        const i = before.findIndex((o) => o.id === e.out), to = after[i];
        return to && !before.some((o) => o.id === to.id) ? [{ ...e, out: to.id }] : [];
      }),
    };
  }, `${id}.outcomes`);
}
export const tidy = () => { edit((f) => layout(f) as Flow); set({ fit: get().fit + 1 }); };
export const approveAll = () => edit((f) => ({ ...f, nodes: f.nodes.map((n) => ({ ...n, status: 'approved' as const })) }));

/** Keep a flow an AI made, and first any skills it wrote along the way. */
export async function keepFlow(f: Flow, skills: Skill[] = []) {
  const ids: Record<string, string> = {};
  for (const s of skills) { const k = await saveSkill({ ...s, id: '' }); if (k) ids[s.id] = k.id; }
  await createFlow({ ...f, nodes: f.nodes.map((n) => (n.skills ? { ...n, skills: n.skills.map((k) => ids[k] || k) } : n)) });
}
export async function createFlow(f?: Flow) {
  const base: Flow = f || layout({
    id: '', name: 'My workflow', about: '', version: 1,
    nodes: [{ id: 'start', kind: 'start', title: 'Start', status: 'approved' }, { ...blank.end, id: 'finish', kind: 'end', status: 'approved' }],
    edges: [{ id: 't1', from: 'start', out: 'go', to: 'finish' }],
  } as any) as any;
  const id = free(slug(base.name), (x) => !!get().flows[x]);
  const { issues, publishedAt, ...rest } = base;
  const flow = { ...rest, id, version: 1 };
  try { await call('PUT', '/api/flow', flow); } catch (e) { return oops(e); }
  set({ flows: { ...get().flows, [id]: flow } });
  go(`/flow/${id}`);
}
/** Until its first publish, a flow's command follows its name. */
export async function rename(name: string) {
  const s = get(), f = s.flows[s.flowId!];
  if (!name.trim() || name === f.name) return;
  const want = slug(name);
  if (f.publishedAt || want === f.id) return edit((x) => ({ ...x, name }));
  const id = free(want, (x) => !!s.flows[x]);
  const { [f.id]: _, ...others } = s.flows;
  cancel(f.id);
  try { await call('PUT', '/api/flow', { ...f, id, name }); await call('DELETE', '/api/flow', { id: f.id }); } catch (e) { return oops(e); }
  set({ flows: { ...others, [id]: { ...f, id, name } } });
  go(`/flow/${id}/${s.mode}`);
}
export async function deleteFlow(id: string) {
  cancel(id);
  const { [id]: gone, ...rest } = get().flows;
  try { await call('DELETE', '/api/flow', { id }); set({ flows: rest }); say(`Deleted ${gone.name}.`); } catch (e) { oops(e); }
}

/* skills */
export async function saveSkill(s: Skill) {
  const skill = { ...s, id: s.id || free(slug(s.name), (x) => !!get().skills[x]) };
  try { await call('PUT', '/api/skill', skill); set({ skills: { ...get().skills, [skill.id]: skill } }); return skill; } catch (e) { oops(e); }
}
export async function deleteSkill(id: string) {
  const { [id]: _, ...rest } = get().skills;
  try { await call('DELETE', '/api/skill', { id }); set({ skills: rest }); } catch (e) { oops(e); }
}

export async function setRepo(dir: string) {
  const { repo } = await call('PUT', '/api/repo', { dir });
  set({ repo });
}

/* AI */
let quit: AbortController | null = null;
export async function askAI(a: Pick<Ask, 'task' | 'ask' | 'node' | 'skill' | 'use'>) {
  quit?.abort();
  const mine = (quit = new AbortController());
  const flow = get().flowId ? get().flows[get().flowId!] : undefined;
  set({ ask: { ...a, state: 'busy', since: Date.now() } });
  try {
    const r = await call('POST', '/api/ai', { ...a, goal: a.ask, flow }, mine.signal);
    if (!r.options.length) throw new Error('The AI returned no versions. Try again with a little more detail.');
    set({ ask: { ...a, state: 'ready', since: 0, options: r.options, used: r.used } });
  } catch (e: any) {
    if (e.name !== 'AbortError') set({ ask: { ...a, state: 'error', since: 0, error: e.message } });
  }
}
export const closeAsk = () => { quit?.abort(); set({ ask: null }); };

/* plugins */
/** Publish, then put it into each editor in turn, reporting as each one lands. */
export async function installPack(name: string, flows: string[], skills: string[], targets: string[], on: (target: string, state: 'busy' | 'done' | string) => void) {
  for (const id of flows) if (get().flows[id]) await flush(id);
  const r = await call('POST', '/api/publish', { name, flows, skills, targets });
  for (const t of targets) {
    on(t, 'busy');
    const least = new Promise((ok) => setTimeout(ok, 900)); // let the needle finish
    try { await Promise.all([call('POST', '/api/install', { name, target: t }), least]); on(t, 'done'); } catch (e: any) { on(t, e.message); }
  }
  const s = await call('GET', '/api/state');
  set({ packs: s.packs, flows: byId(s.flows) });
  return r;
}
export async function removePack(name: string, target: string) {
  try { await call('POST', '/api/uninstall', { name, target }); const s = await call('GET', '/api/state'); set({ packs: s.packs }); } catch (e) { oops(e); }
}
