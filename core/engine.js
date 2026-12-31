// The flow engine. Pure functions, no I/O: the runtime inside every published
// plugin and the studio's rehearsal both use this file, so what you rehearse
// is what the agent gets.

/** Rough token count. Good to about ±15% for English and code. */
export const tokens = (text) => Math.ceil((text || '').length / 4);

export const KINDS = ['start', 'step', 'check', 'gate', 'end'];
export const TIERS = {
  light: { claude: 'haiku', other: 'a small, fast model' },
  standard: { claude: 'sonnet', other: 'a mid-size model' },
  deep: { claude: 'opus', other: 'your most capable model' },
};
export const DEFAULT_TRIES = 3;

const DEFAULT_OUT = [{ id: 'done', when: '' }];

/** The named exits a node has. */
export function outs(node) {
  if (node.kind === 'start') return [{ id: 'go', when: '' }];
  if (node.kind === 'check') return [{ id: 'pass', when: '' }, { id: 'fail', when: '' }];
  if (node.kind === 'gate') return [{ id: 'approve', when: '' }, { id: 'changes', when: '' }];
  if (node.kind === 'end') return [];
  return node.outcomes?.length ? node.outcomes : DEFAULT_OUT;
}

export const nodeOf = (flow, id) => flow.nodes.find((n) => n.id === id);
export const edgeFrom = (flow, id, out) => flow.edges.find((e) => e.from === id && e.out === out);

/** Problems that would stop a run, in plain language. */
export function problems(flow) {
  const list = [];
  const add = (node, text, level = 'error') => list.push({ node, text, level });
  const starts = flow.nodes.filter((n) => n.kind === 'start');
  if (starts.length !== 1) add(null, 'A flow needs exactly one start.');
  if (!flow.nodes.some((n) => n.kind === 'end')) add(null, 'Add a finish so the agent knows when to stop.');
  const ids = new Set();
  for (const n of flow.nodes) {
    if (!/^[a-z][a-z0-9-]{0,39}$/.test(n.id)) add(n.id, `“${n.id}” is not a valid step id.`);
    if (ids.has(n.id)) add(n.id, `Two steps share the id “${n.id}”.`);
    ids.add(n.id);
    if (n.kind === 'step' && !n.goal?.trim()) add(n.id, `“${n.title}” has no goal.`);
    if (n.kind === 'check' && !n.command?.trim()) add(n.id, `“${n.title}” has no command to run.`);
    for (const o of outs(n)) {
      if (!/^[a-z][a-z0-9-]{0,23}$/.test(o.id)) add(n.id, `“${o.id}” is not a valid outcome name. Use lowercase letters, digits and dashes.`);
      if (!edgeFrom(flow, n.id, o.id)) {
        const what = o.id === 'done' || o.id === 'go' ? 'leads nowhere' : `has no thread for “${o.id}”`;
        add(n.id, `“${n.title}” ${what}.`);
      }
    }
  }
  for (const e of flow.edges) {
    if (!ids.has(e.from) || !ids.has(e.to)) add(null, 'A thread is tied to a step that no longer exists.');
  }
  if (starts.length === 1) {
    const seen = new Set([starts[0].id]);
    const queue = [starts[0].id];
    while (queue.length) {
      const id = queue.pop();
      for (const e of flow.edges) if (e.from === id && !seen.has(e.to)) { seen.add(e.to); queue.push(e.to); }
    }
    for (const n of flow.nodes) if (!seen.has(n.id)) add(n.id, `Nothing leads to “${n.title}”.`, 'warn');
  }
  return list;
}

/** Fold a run's event log into its current state. */
export function fold(events) {
  const s = {
    id: null, flow: null, status: 'running', seq: 0, node: null, open: false, out: null,
    visits: {}, notes: [], sent: [], failures: [], path: [], extra: 0, nudged: 0, human: 0, enteredAt: 0,
  };
  for (const ev of events) {
    s.last = ev.t;
    switch (ev.e) {
      case 'start':
        Object.assign(s, { id: ev.run, flow: ev.flow, cwd: ev.cwd, session: ev.session, host: ev.host, startedAt: ev.t });
        break;
      case 'enter':
        s.seq = ev.seq; s.node = ev.node; s.open = true; s.out = null; s.enteredAt = ev.t;
        s.visits[ev.node] = (s.visits[ev.node] || 0) + 1;
        s.path.push({ seq: ev.seq, node: ev.node, at: ev.t, card: ev.card || 0, out: null });
        for (const k of ev.skills || []) if (!s.sent.includes(k)) s.sent.push(k);
        if (seenByMain(nodeOf(s.flow, ev.node))) s.notes.forEach((n) => { if (n.seq < ev.seq) n.seen = true; });
        break;
      case 'leave': {
        const p = s.path[s.path.length - 1];
        s.open = false; s.out = ev.out;
        if (p) { p.out = ev.out; p.left = ev.t; p.note = ev.note; }
        const node = nodeOf(s.flow, ev.node);
        if (node?.kind === 'check') {
          if (p) { p.ms = ev.ms; p.code = ev.code; }
          if (ev.out === 'fail') s.failures.push({ title: node.title, command: node.command, code: ev.code, tail: ev.tail });
          else s.failures = [];
        } else {
          s.failures = [];
          if (ev.note) s.notes.push({ seq: s.seq, node: ev.node, title: node?.title || ev.node, text: ev.note, gate: node?.kind === 'gate', seen: node?.where !== 'fresh' });
        }
        break;
      }
      case 'human': s.human = ev.t; break;
      case 'nudge': s.nudged = s.seq; break;
      case 'allow': s.extra += DEFAULT_TRIES; s.status = 'running'; break;
      case 'end': s.status = ev.status; s.endedAt = ev.t; break;
    }
  }
  return s;
}

/** Fresh steps and checks happen out of the main agent's sight. */
const seenByMain = (node) => !!node && node.kind !== 'check' && node.where !== 'fresh';

/** Where a run goes after its current node was left. */
export function route(state) {
  const { flow } = state;
  const edge = edgeFrom(flow, state.node, state.out);
  if (!edge) return { dead: true };
  const to = nodeOf(flow, edge.to);
  const limit = (to.tries || flow.tries || DEFAULT_TRIES) + state.extra;
  if (to.kind !== 'end' && (state.visits[to.id] || 0) >= limit) return { stuck: to };
  return { to };
}

const clean = (s) => (s || '').trim().replace(/\n{2,}/g, '\n');
const latestNote = (state, id) => [...state.notes].reverse().find((n) => n.node === id);

/** Hand-offs this card must spell out because its reader has not seen them. */
function handoffs(state, node, mode) {
  if (mode !== 'inside') return state.notes.filter((n) => !n.seen);
  const last = state.notes.at(-1);
  const picked = node.reads ? node.reads.map((id) => latestNote(state, id)).filter(Boolean) : last ? [last] : [];
  if (last?.gate && !picked.includes(last)) picked.push(last);
  return picked;
}

/**
 * The text an agent sees for one node. This is the whole prompt surface of Taut.
 * mode 'inline'  the main agent does the step itself
 *      'fork'    the main agent hands the step to a subagent
 *      'inside'  the subagent's own card, with the hand-offs it cannot see
 * @param {any} state @param {any} node
 * @param {{ self?: string, host?: string, library?: any, mode?: 'inline' | 'fork' | 'inside' }} [options]
 */
export function card(state, node, { self = 'taut', host = 'claude', library = {}, mode } = {}) {
  const at = `${state.id}.${state.seq}`;
  const head = `[${at}] ${node.title}`;
  const L = [];
  const told = handoffs(state, node, mode).map((n) => `From “${n.title}”: ${n.text}`);

  if (node.kind === 'end') {
    return `[${state.id}] Finished.\n${told.length ? told.join('\n') + '\n' : ''}${clean(node.report) || 'Tell the user what changed and how it was checked, in a few lines.'}`;
  }

  if (node.kind === 'gate') {
    L.push(head, ...told, `Show the user: ${clean(node.show) || 'what you are about to do, in a few lines'}`);
    L.push('Ask them to approve or say what to change, then wait for their answer. Do not answer for them.');
    L.push(`Then: ${self} done ${at} approve`, `or:   ${self} done ${at} changes - <<'E'\n<what they want changed>\nE`);
    return L.join('\n');
  }

  mode ||= node.where === 'fresh' ? 'fork' : 'inline';
  if (mode === 'fork') {
    const tier = TIERS[node.tier || 'standard'];
    const model = host === 'claude' ? `model ${tier.claude}` : tier.other;
    return `${head}\nHand this to one new subagent (${model}). Its prompt, exactly:\n` +
      `"Task: <exactly what the user typed>. Run \`${self} card ${at}\` and do what it says."\n` +
      `Do not do the step yourself. When it returns: ${self} next ${state.id}\n` +
      `(No subagents here? Run ${self} card ${at} and do it yourself.)`;
  }

  L.push(head, `Goal: ${clean(node.goal)}`);
  for (const f of state.failures) L.push(`“${f.title}” failed (${f.code === 'timeout' ? 'timed out' : `exit ${f.code}`}): ${f.command}\n${f.tail || '(no output)'}`);
  L.push(...told);
  for (const r of node.rules || []) if (r.trim()) L.push(`- ${r.trim()}`);
  for (const id of newSkills(state, node, mode)) if (library[id]) L.push(`${library[id].name}: ${clean(library[id].body)}`);
  if (node.done?.trim()) L.push(`Done when: ${clean(node.done)}`);
  if (node.budget) L.push(`Aim to stay under ${fmt(node.budget)} tokens.`);

  const list = outs(node);
  const quiet = mode === 'inside' ? ' -q' : '';
  const pick = list.length > 1 ? ' <outcome>' : list[0].id === 'done' ? '' : ` ${list[0].id}`;
  const cmd = `${self} done ${at}${pick}${quiet}`;
  if (node.handoff?.trim()) L.push(`Then: ${cmd} - <<'E'\n<${clean(node.handoff)}; at most ${node.words || 80} words>\nE`);
  else L.push(`Then: ${cmd}`);
  if (list.length > 1) L.push('Outcomes: ' + list.map((o) => (o.when ? `${o.id} (${clean(o.when)})` : o.id)).join('; '));
  const next = list.length === 1 && nodeOf(state.flow, edgeFrom(state.flow, node.id, list[0].id)?.to);
  if (next?.kind === 'check' && (next.timeout || 100) > 100) L.push(`That command also runs “${next.title}”. Allow it ${next.timeout + 10} seconds.`);
  if (mode === 'inside') L.push('After that, reply “done” and nothing else.');
  return L.join('\n');
}

/** Skills this card must carry. The main thread never receives the same one twice. */
export function newSkills(state, node, mode) {
  const all = node.skills || [];
  return mode === 'inside' ? all : all.filter((k) => !state.sent.includes(k));
}

export const fmt = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${+(n / 1000).toFixed(n < 10000 ? 1 : 0)}k` : `${Math.round(n)}`);

/** Instruction text one pass through each node costs, plus its working budget. */
export function estimate(flow, library = {}) {
  const s = fold([{ e: 'start', run: 'aaaa', flow, t: 0 }]);
  let instructions = 0, budget = 0;
  const per = {};
  for (const n of flow.nodes) {
    let t = 0;
    if (n.kind === 'step') {
      t = n.where === 'fresh'
        ? tokens(card(s, n, { library, mode: 'fork' })) + tokens(card(s, n, { library, mode: 'inside' }))
        : tokens(card(s, n, { library, mode: 'inline' }));
      if (n.where !== 'fresh') s.sent.push(...(n.skills || []));
      budget += n.budget || 0;
    } else if (n.kind === 'gate' || n.kind === 'end') t = tokens(card(s, n, { library }));
    per[n.id] = t;
    instructions += t;
  }
  return { instructions, budget, per };
}

/** Keep the part of a command's output that explains the failure. */
export function digest(raw, max = 1600) {
  const lines = raw.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean);
  const dedup = lines.filter((l, i) => l !== lines[i - 1]);
  const hot = /\b(error|fail(ed|ure)?|assert\w*|expected|received|actual|exception|panic|traceback|cannot|not ok|undefined)\b|✖|✗|●/i;
  const keep = new Set();
  dedup.forEach((l, i) => { if (hot.test(l)) for (let k = i - 1; k <= i + 2; k++) keep.add(k); });
  for (let i = Math.max(0, dedup.length - 8); i < dedup.length; i++) keep.add(i);
  const picked = [...keep].filter((i) => i >= 0 && i < dedup.length).sort((a, b) => a - b);
  let out = '', prev = -1;
  for (const i of picked) {
    const line = (prev >= 0 && i > prev + 1 ? '…\n' : '') + dedup[i].slice(0, 240) + '\n';
    if (out.length + line.length > max) { out += `… (${dedup.length - i} more lines)`; break; }
    out += line; prev = i;
  }
  return out.trim();
}
