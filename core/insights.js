// What past runs say about a flow. Rules, not a model: free, repeatable, and
// each one points at a change you can accept or ignore.
import { fmt } from './engine.js';

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
export const worked = (u) => u.read + u.wrote;

/** Per-step numbers across runs of the same flow. */
export function stats(runs) {
  const by = {};
  for (const r of runs) {
    const seen = new Set();
    for (const s of r.steps) {
      const b = (by[s.node] ||= { visits: 0, runs: 0, work: [], ms: [], outs: {}, setup: [] });
      b.visits++; seen.add(s.node);
      if (s.out) b.outs[s.out] = (b.outs[s.out] || 0) + 1;
      if (r.source) { b.work.push(worked(s.use)); b.setup.push(s.use.setup); }
      if (s.left) b.ms.push(s.left - s.at);
    }
    for (const id of seen) by[id].runs++;
  }
  for (const b of Object.values(by)) { b.medWork = median(b.work); b.medMs = median(b.ms); b.medSetup = median(b.setup); }
  return by;
}

/** patch: a one-click edit. ask: an instruction for the AI versions panel. */
export function insights(flow, runs) {
  const st = stats(runs), list = [];
  for (const n of flow.nodes) {
    const s = st[n.id];
    if (!s) continue;
    const step = n.kind === 'step';
    if (step && n.budget && s.work.length >= 2 && s.medWork > n.budget * 1.4) {
      list.push({ node: n.id, weight: s.medWork - n.budget, title: `“${n.title}” runs over budget`,
        text: `It usually takes ${fmt(s.medWork)} tokens against a budget of ${fmt(n.budget)}.`,
        ask: `This step usually takes ${fmt(s.medWork)} tokens but its budget is ${fmt(n.budget)}. Narrow its scope so it fits.`,
        patch: n.where === 'here' && s.medWork > 12000 ? { label: 'Run it in a subagent', set: { where: 'fresh' } } : null });
    }
    if (step && n.budget && s.work.length >= 3 && s.medWork && s.medWork < n.budget * 0.35) {
      const to = Math.max(1000, Math.ceil((s.medWork * 1.5) / 1000) * 1000);
      if (to < n.budget) list.push({ node: n.id, weight: 10, title: `“${n.title}” has room to spare`,
        text: `It usually takes ${fmt(s.medWork)} of its ${fmt(n.budget)} tokens.`, patch: { label: `Set the budget to ${fmt(to)}`, set: { budget: to } } });
    }
    if (step && n.where === 'fresh' && s.work.length >= 2 && s.medSetup > s.medWork * 2 && s.medWork < 5000) {
      list.push({ node: n.id, weight: s.medSetup, title: `“${n.title}” is too small for a subagent`,
        text: `Starting the subagent costs ${fmt(s.medSetup)} tokens. The work itself takes ${fmt(s.medWork)}.`, patch: { label: 'Run it in the main thread', set: { where: 'here' } } });
    }
    if (n.kind === 'check' && s.visits >= 3 && (s.outs.fail || 0) / s.visits > 0.5) {
      const feeder = flow.edges.find((e) => e.to === n.id && flow.nodes.find((x) => x.id === e.from)?.kind === 'step')?.from;
      list.push({ node: feeder || n.id, weight: 5000, title: `“${n.title}” fails more often than it passes`,
        text: `It failed ${s.outs.fail} of ${s.visits} times. The step before it may be finishing too early.`,
        ask: feeder && `The check after this step fails ${s.outs.fail} of ${s.visits} times. Make it harder to finish this step too early.` });
    }
    if (step && n.outcomes?.length > 1 && s.runs >= 5) {
      const never = n.outcomes.find((o) => !s.outs[o.id]);
      if (never) list.push({ node: n.id, weight: 5, title: `“${n.title}” never picks “${never.id}”`, text: `Not once in ${s.runs} runs. The branch may not be needed, or its condition may be unclear.` });
    }
  }
  return list.sort((a, b) => b.weight - a.weight);
}
