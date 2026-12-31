import { useMemo, useState } from 'react';
import { card, estimate, fmt, fold, outs, problems, tokens } from '../../core/engine.js';
import { Area, Icon, Pick } from './bits';
import { askAI, duplicate, patch, removeNode, setOutcomes, slug, useStore } from './store';
import type { Flow, FlowNode } from './types';

const WHAT = { start: 'Where every run begins.', step: 'The agent does this part, using the skills you give it.', check: 'Taut runs this command itself. If it fails, the agent has to fix it.', gate: 'The agent stops here until you answer.', end: 'The agent reports back and the run closes.' };
export const useLib = () => { const skills = useStore((s) => s.skills); return skills as any; };

const Field = ({ label, hint, children }: { label: string; hint?: string; children: any }) => (
  <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
);

export function Inspector({ flow, node }: { flow: Flow; node: FlowNode }) {
  const { ai, repo, skills } = useStore();
  const lib = useLib();
  const [ask, setAsk] = useState('');
  const set = (k: keyof FlowNode) => (v: any) => patch(node.id, { [k]: v }, k);
  const before = useMemo(() => {
    const seen = new Set<string>(), walk = (id: string) => { for (const e of flow.edges) if (e.to === id && !seen.has(e.from)) { seen.add(e.from); walk(e.from); } };
    walk(node.id); seen.delete(node.id);
    return flow.nodes.filter((n) => seen.has(n.id) && n.kind === 'step' && n.handoff);
  }, [flow, node.id]);
  const seenText = useMemo(() => {
    if (node.kind === 'start' || node.kind === 'check') return '';
    const s: any = fold([{ e: 'start', run: 'k3f9', flow, t: 0 }]); s.seq = 2;
    return card(s, node, { library: lib, mode: node.kind === 'step' ? (node.where === 'fresh' ? 'inside' : 'inline') : undefined });
  }, [node, flow, lib]);
  const issues = problems(flow).filter((p: any) => p.node === node.id);

  return (
    <aside className="panel side" key={node.id} aria-label={`Edit ${node.title}`}>
      <div className="side-top">
        <input className="title" value={node.title} onChange={(e) => set('title')(e.target.value)} aria-label="Title" />
        <button className="icon" aria-label="Close panel" onClick={() => useStore.setState({ sel: null })}><Icon name="close" /></button>
      </div>
      <p className="muted">{WHAT[node.kind]}</p>
      {issues.map((p: any) => <p key={p.text} className="warn">{p.text}</p>)}

      {node.kind === 'step' && <>
        <div className="field"><span>Skills it uses</span><div className="chips">{(node.skills || []).map((id) => <span key={id} className="chip"><a href={`#/skill/${id}`} title="Edit this skill">{skills[id]?.name || id}</a><button aria-label={`Take out ${skills[id]?.name || id}`} onClick={() => set('skills')(node.skills!.filter((x) => x !== id))}><Icon name="close" size={12} /></button></span>)}
          <select aria-label="Add a skill" value="" onChange={(e) => set('skills')([...(node.skills || []), e.target.value])}><option value="">Add a skill…</option>{Object.values(skills).filter((k) => !node.skills?.includes(k.id)).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select></div></div>
        <Field label="Goal" hint="What must be true when this step is over."><Area value={node.goal || ''} onChange={set('goal')} rows={3} placeholder="The change works and nothing else moved." /></Field>
        <form className="ai" onSubmit={(e) => { e.preventDefault(); askAI({ task: 'step', node: node.id, ask }); }}>
          <Area value={ask} onChange={setAsk} placeholder="What should be better? Leave empty for three fresh takes." aria-label="Instruction for the AI" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); askAI({ task: 'step', node: node.id, ask }); } }} />
          <button className="btn weld" disabled={!ai.ready || !node.goal?.trim()} title={ai.ready ? '' : 'Connect an AI first'}><Icon name="spark" size={16} />Get three versions</button>
        </form>
        <details className="finer"><summary>Finer control</summary><div>
        <Field label="Rules" hint="One per line. Only what the agent would not do unasked."><Area value={(node.rules || []).join('\n')} onChange={(v) => set('rules')(v ? v.split('\n') : [])} rows={2} /></Field>
        <Field label="Done when"><Area value={node.done || ''} onChange={set('done')} placeholder="Something you could see or run" /></Field>
        <Field label="Hands on" hint="What later steps need to know. Leave empty if nothing."><Area value={node.handoff || ''} onChange={set('handoff')} /></Field>
        <div className="field"><span>Runs in</span>
          <Pick label="Runs in" value={node.where || 'here'} options={[['here', 'Main thread'], ['fresh', 'New subagent']]} onChange={set('where')} />
          <small>{node.where === 'fresh' ? 'It sees only its own card. What it reads never fills the main conversation, but starting it has a cost.' : 'It remembers everything so far.'}</small>
        </div>
        {node.where === 'fresh' && <>
          <div className="field"><span>Model</span><Pick label="Model" value={node.tier || 'standard'} options={[['light', 'Light'], ['standard', 'Standard'], ['deep', 'Deep']]} onChange={set('tier')} /></div>
          {!!before.length && <div className="field"><span>Gets the hand-off from</span><div className="chips">{before.map((b) => {
            const on = (node.reads || []).includes(b.id);
            return <button key={b.id} aria-pressed={on} onClick={() => set('reads')(on ? node.reads!.filter((r) => r !== b.id) : [...(node.reads || []), b.id])}>{b.title}</button>;
          })}</div></div>}
        </>}
        <div className="field"><span>Budget <b className="num">{fmt(node.budget || 0)} tokens</b></span>
          <input type="range" min={1000} max={60000} step={1000} value={node.budget || 0} onChange={(e) => set('budget')(+e.target.value)} aria-label="Budget in tokens" />
          <small>New reading plus writing. The agent is told; it is a target, not a cut-off.</small>
        </div>
        <Outcomes node={node} />
        </div></details>
      </>}

      {node.kind === 'check' && <>
        <Field label="Command"><Area className="mono" value={node.command || ''} onChange={set('command')} placeholder="npm test" /></Field>
        {!!repo?.commands.length && <div className="field"><span>Found in {repo.name}</span><div className="chips mono">{repo.commands.map((c) => <button key={c} aria-pressed={c === node.command} onClick={() => set('command')(c)}>{c}</button>)}</div></div>}
        <Field label="Give up after (seconds)"><input type="number" min={5} max={3600} value={node.timeout || 100} onChange={(e) => set('timeout')(Math.max(5, +e.target.value || 100))} /></Field>
        <p className="muted">It runs in the project folder with your own permissions, without asking first. Only approve commands you would type yourself.</p>
      </>}
      {node.kind === 'gate' && <Field label="Show me"><Area value={node.show || ''} onChange={set('show')} rows={3} placeholder="the plan, in under 15 lines" /></Field>}
      {node.kind === 'end' && <Field label="Report"><Area value={node.report || ''} onChange={set('report')} rows={3} placeholder="Tell the user what changed and how it was checked." /></Field>}

      {seenText && <details className="sees"><summary>What the agent sees <span className="num">≈{fmt(tokens(seenText))} tokens</span></summary><pre>{seenText}</pre></details>}
      {!!node.history?.length && <details className="sees"><summary>Earlier versions <span className="num">{node.history.length}</span></summary>
        {[...node.history].reverse().map((h) => <div className="past" key={h.at}><p>{h.step.goal}</p><button className="btn" onClick={() => patch(node.id, { ...h.step, history: [...node.history!.filter((x) => x !== h), { at: Date.now(), step: keep(node) }] })}>Bring back</button></div>)}
      </details>}

      {node.kind !== 'start' && <div className="side-end">
        {node.status === 'approved' ? <span className="ok"><Icon name="ok" size={16} />Ready</span>
          : <button className="btn jade" disabled={issues.some((p: any) => p.level === 'error' && !/leads|thread/.test(p.text))} onClick={() => patch(node.id, { status: 'approved' })}><Icon name="ok" size={16} />Looks good</button>}
        <button className="icon" style={{ marginLeft: 'auto' }} aria-label={`Duplicate ${node.title}`} title="Duplicate" onClick={() => duplicate(node.id)}><Icon name="twin" /></button>
        <button className="icon" aria-label={`Delete ${node.title}`} title="Delete" onClick={() => removeNode(node.id)}><Icon name="trash" /></button>
      </div>}
    </aside>
  );
}
export const keep = ({ title, goal, rules, done, handoff, words, budget, where, tier, skills }: FlowNode) => ({ title, goal, rules, done, handoff, words, budget, where, tier, skills });

function Outcomes({ node }: { node: FlowNode }) {
  const list = node.outcomes || [];
  if (!list.length) return <div className="field"><span>Outcomes</span><button className="btn quiet" onClick={() => setOutcomes(node.id, [{ id: 'done', when: '' }, { id: 'other', when: '' }])}><Icon name="plus" size={15} />Let this step choose a path</button></div>;
  return (
    <div className="field"><span>Outcomes</span>
      {list.map((o, i) => <div className="outcome" key={i}>
        <input value={o.id} aria-label="Outcome name" onChange={(e) => { const id = slug(e.target.value || 'x'); if (!list.some((x, j) => j !== i && x.id === id)) setOutcomes(node.id, list.map((x, j) => (j === i ? { ...x, id } : x))); }} />
        <Area value={o.when} aria-label="When to pick it" placeholder="when…" onChange={(when) => setOutcomes(node.id, list.map((x, j) => (j === i ? { ...x, when } : x)))} />
        <button className="icon" aria-label={`Remove ${o.id}`} onClick={() => setOutcomes(node.id, list.length === 2 ? undefined : list.filter((_, j) => j !== i))}><Icon name="close" size={14} /></button>
      </div>)}
      <button className="btn quiet" onClick={() => setOutcomes(node.id, [...list, { id: `other-${list.length}`, when: '' }])}><Icon name="plus" size={15} />Add an outcome</button>
    </div>
  );
}

/** Shown when nothing is selected. */
export function Summary({ flow }: { flow: Flow }) {
  const lib = useLib(), e = estimate(flow, lib), list = problems(flow);
  const drafts = flow.nodes.filter((n) => n.status !== 'approved');
  return (
    <aside className="panel side brief" aria-label="About this workflow">
      <Field label="What is it for?"><Area value={flow.about} onChange={(about) => useStoreEdit(about)} placeholder="One line. It becomes the command’s description." /></Field>
      <dl className="facts">
        <div><dt>What the agent is told, in all</dt><dd className="num">≈{fmt(e.instructions)} tokens</dd></div>
        <div><dt>While you are not using it</dt><dd className="num">0 tokens</dd></div>
        <div><dt>Budget for one clean pass</dt><dd className="num">{fmt(e.budget)}</dd></div>
      </dl>
      {flow.nodes.length <= 2 && <p className="tipbox"><b>Start with a skill.</b> Click one on the left to stitch it between Start and Finish.</p>}
      {list.map((p: any, i: number) => <button key={i} className="warn" onClick={() => p.node && useStore.setState({ sel: p.node })}>{p.text}</button>)}
      {!!drafts.length && <p className="muted">AI wrote the {drafts.length === 1 ? 'step' : `${drafts.length} steps`} with a dashed outline. Click each one to check it, then approve.</p>}
    </aside>
  );
}
import { edit } from './store';
const useStoreEdit = (about: string) => edit((f) => ({ ...f, about }), 'about');
export { outs };
