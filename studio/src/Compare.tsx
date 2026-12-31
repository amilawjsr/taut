import { useEffect, useRef, useState } from 'react';
import { card, estimate, fmt, fold, tokens } from '../../core/engine.js';
import { Icon, Modal, plural } from './bits';
import { keep, useLib } from './Inspector';
import { Mini } from './Mini';
import { askAI, closeAsk, edit, go, keepFlow, patch, say, saveSkill, useStore, type Ask } from './store';
import type { Flow, FlowNode } from './types';
import { draft } from './Weave';

/** The wait: cloth woven row by row, a new pattern each time. */
function Loom({ since, text }: { since: number; text: string }) {
  const ref = useRef<HTMLCanvasElement>(null), [s, setS] = useState(0);
  useEffect(() => { const t = setInterval(() => setS(Math.floor((Date.now() - since) / 1000)), 250); return () => clearInterval(t); }, [since]);
  useEffect(() => {
    const el = ref.current!, c = el.getContext('2d')!, css = getComputedStyle(el), v = (n: string) => css.getPropertyValue(n).trim();
    const W = 640, H = 220, cell = 5, dpr = Math.min(2, devicePixelRatio || 1); el.width = W * dpr; el.height = H * dpr;
    const dyes = ['--sky', '--jade', '--weld', '--madder'].map(v), warp = v('--warp');
    let raf = 0, row = 0; const cols = W / cell, rows = H / cell;
    const up = (y: number) => draft(text + Math.floor(y / 11));
    const tick = () => {
      raf = requestAnimationFrame(tick); row += 0.9;
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
      const top = Math.max(0, Math.floor(row / cols) - rows * 0.72), full = Math.floor(row / cols);
      c.fillStyle = warp; c.globalAlpha = 0.35; for (let x = 0; x < cols; x++) c.fillRect(x * cell + 1.8, 0, 1.4, H); c.globalAlpha = 1;
      const shift = Math.floor(top);
      for (let y = shift; y <= full; y++) {
        const f = up(y), dye = dyes[Math.floor(y / 11) % dyes.length], end = y === full ? row % cols : cols, ry = H - (y - shift + 1) * cell;
        for (let k = 0; k < end; k++) { const x = y % 2 ? cols - 1 - k : k, t = f(x, y); c.fillStyle = t ? warp : dye; if (t) c.fillRect(x * cell + 0.7, ry, cell - 1.4, cell); else c.fillRect(x * cell, ry + 0.7, cell, cell - 1.4); }
        if (y === full) { const x = (y % 2 ? cols - end : end) * cell; c.fillStyle = v('--needle'); c.beginPath(); c.ellipse(x, ry + cell / 2, 26, 5, 0, 0, 7); c.fill(); }
      }
      row += cols / 9;
    };
    tick(); if (matchMedia('(prefers-reduced-motion: reduce)').matches) cancelAnimationFrame(raf);
    return () => cancelAnimationFrame(raf);
  }, [text]);
  return <div className="loom"><canvas ref={ref} aria-hidden /><p role="status">Working on it. <span className="num">{s}s</span></p><small>Usually under a minute.</small></div>;
}

const TITLE: Record<Ask['task'], string> = { flows: 'Pick a workflow', edit: 'Pick a change', step: 'Pick a version', skill: 'Pick a version', skills: 'Keep the skills you like' };

export function Compare() {
  const a = useStore((s) => s.ask), flow = useStore((s) => (s.flowId ? s.flows[s.flowId] : null)), ai = useStore((s) => s.ai);
  const [more, setMore] = useState('');
  if (!a) return null;
  const again = (ask: string) => askAI({ task: a.task, ask, node: a.node, skill: a.skill, use: a.use });
  const node = flow?.nodes.find((n) => n.id === a.node);
  return (
    <Modal label={TITLE[a.task]} onClose={closeAsk} wide>
      <div className="modal-top"><h2>{a.state === 'ready' ? TITLE[a.task] : a.state === 'busy' ? (a.task === 'flows' ? 'Designing two workflows' : a.task === 'skills' ? 'Writing six skills' : 'Writing versions') : 'That did not work'}</h2><button className="icon" aria-label="Close" onClick={closeAsk}><Icon name="close" /></button></div>
      {a.state === 'busy' && <><Loom since={a.since} text={a.ask + a.since} /><button className="btn" onClick={closeAsk}>Cancel</button></>}
      {a.state === 'error' && <><p className="warn">{a.error}</p><button className="btn weld" onClick={() => again(a.ask)}>Try again</button></>}
      {a.state === 'ready' && <>
        <div className={`options ${a.task}`}>
          {a.task === 'step' && node && <StepOption flow={flow!} node={node} now />}
          {a.task === 'skill' && !!a.skill?.body && <article className="option now"><p className="angle">What you have now</p><h3>{a.skill.name}</h3><p>{a.skill.about}</p><p className="body">{a.skill.body}</p><p className="num">About {tokens(a.skill.body)} tokens</p></article>}
          {a.task === 'skills' ? <SkillSet options={a.options!} /> : a.options!.map((o, i) => a.task === 'skill' ? <SkillOption key={i} o={o} was={a.skill} />
            : a.task === 'step' ? <StepOption key={i} flow={flow!} node={{ ...node!, rules: [], done: '', handoff: '', skills: [], ...o.step }} was={node} angle={o.angle} />
            : <FlowOption key={i} o={o} was={a.task === 'edit' ? flow : null} />)}
        </div>
        <form className="again" onSubmit={(e) => { e.preventDefault(); again(more ? `${a.ask}\n${more}` : a.ask); setMore(''); }}>
          <input value={more} onChange={(e) => setMore(e.target.value)} placeholder="Not quite? Say what is missing." aria-label="Refine the request" />
          <button className="btn"><Icon name="spark" size={16} />Try again</button>
          {a.used && <small className="num">{ai.name} read {fmt(a.used.read)} and wrote {fmt(a.used.wrote)} tokens for this</small>}
        </form>
      </>}
    </Modal>
  );
}

function FlowOption({ o, was }: { o: { angle: string; flow: Flow; skills?: any[] }; was: Flow | null }) {
  const have = useLib(), lib = { ...have, ...Object.fromEntries((o.skills || []).map((s) => [s.id, s])) }, e = estimate(o.flow, lib), n = (k: string) => o.flow.nodes.filter((x) => x.kind === k).length;
  const old = was && new Set(was.nodes.map((x) => x.id));
  const use = () => {
    if (!was) keepFlow(o.flow, o.skills); else { edit((f) => ({ ...f, about: o.flow.about, nodes: o.flow.nodes, edges: o.flow.edges })); useStore.setState((s) => ({ fit: s.fit + 1, sel: null })); }
    closeAsk();
  };
  return (
    <article className="option">
      <Mini flow={o.flow} height={170} />
      <h3>{was ? o.angle : o.flow.name}</h3>{!was && <p>{o.angle}</p>}
      <ol>{o.flow.nodes.filter((x) => x.kind !== 'start').map((x) => <li key={x.id} className={`${x.kind} ${was && x.status === 'draft' ? 'new' : ''}`}>{x.title}{was && x.status === 'draft' && <em>{old!.has(x.id) ? 'changed' : 'new'}</em>}</li>)}</ol>
      {!!o.skills?.length && <p><b>Writes {plural(o.skills.length, 'new skill')}:</b> {o.skills.map((s) => s.name).join(', ')}</p>}
      {!!o.flow.issues?.length && <p className="warn">{o.flow.issues[0]}</p>}
      <p className="num">{plural(n('step'), 'step')}, {plural(n('check'), 'check')}, {plural(n('gate'), 'gate')}<br />≈{fmt(e.instructions)} tokens of instructions</p>
      <button className="btn weld" onClick={use}>Use this one</button>
    </article>
  );
}

function StepOption({ flow, node, was, angle, now }: { flow: Flow; node: FlowNode; was?: FlowNode; angle?: string; now?: boolean }) {
  const lib = useLib(), skills = useStore((s) => s.skills);
  const cost = (n: FlowNode) => { const s: any = fold([{ e: 'start', run: 'k3f9', flow, t: 0 }]); return tokens(card(s, n, { library: lib, mode: n.where === 'fresh' ? 'inside' : 'inline' })); };
  const c = cost(node), d = was ? c - cost(was) : 0;
  const use = () => { patch(node.id, { ...keep(node), history: [...(was!.history || []).slice(-9), { at: Date.now(), step: keep(was!) }] }); closeAsk(); };
  return (
    <article className={`option ${now ? 'now' : ''}`}>
      <p className="angle">{now ? 'What you have now' : angle}</p><h3>{node.title}</h3><p>{node.goal}</p>
      {!!node.rules?.length && <ul>{node.rules.map((r) => <li key={r}>{r}</li>)}</ul>}
      {node.done && <p><b>Done when</b> {node.done}</p>}{node.handoff && <p><b>Hands on</b> {node.handoff}</p>}
      <p className="num">{node.where === 'fresh' ? `Subagent, ${node.tier}` : 'Main thread'}, {fmt(node.budget || 0)} budget{!!node.skills?.length && <><br />{node.skills.map((k) => skills[k]?.name || k).join(', ')}</>}<br />Card ≈{c} tokens{was && d !== 0 && <b className={d < 0 ? 'good' : ''}> ({d > 0 ? '+' : '−'}{Math.abs(d)})</b>}</p>
      {!now && <button className="btn weld" onClick={use}>Use this one</button>}
    </article>
  );
}

/** Six at once: keep the ones you like, in order, ready to stitch. */
function SkillSet({ options }: { options: any[] }) {
  const [on, setOn] = useState<boolean[]>(options.map(() => true)), n = on.filter(Boolean).length, [busy, setBusy] = useState(false);
  const keepThem = async (stitch: boolean) => {
    setBusy(true); const ids: string[] = [];
    for (const [i, o] of options.entries()) if (on[i]) { const k = await saveSkill({ id: '', ...o.skill }); if (k) ids.push(k.id); }
    closeAsk(); useStore.setState({ picks: ids }); say(`Saved ${plural(ids.length, 'skill')}.`); go(stitch ? '/new' : '/skills');
  };
  return <div className="skillset">
    <div className="set">{options.map((o, i) => <label key={i} className={on[i] ? 'on' : ''}><input type="checkbox" checked={on[i]} onChange={() => setOn(on.map((v, j) => (j === i ? !v : v)))} /><b>{o.skill.name}</b><small>{o.skill.about}</small><p>{o.skill.body}</p></label>)}</div>
    <div className="choose"><button className="btn weld" disabled={!n || busy} onClick={() => keepThem(true)}>Keep {n} and stitch them</button><button className="btn" disabled={!n || busy} onClick={() => keepThem(false)}>Just keep {n}</button></div>
  </div>;
}

function SkillOption({ o, was }: { o: any; was?: any }) {
  const use = async () => { closeAsk(); const k = await saveSkill({ id: was?.id || '', ...o.skill }); if (k) { say(`Saved “${k.name}”.`); go(`/skill/${k.id}`); } };
  return <article className="option"><p className="angle">{o.angle}</p><h3>{o.skill.name}</h3><p>{o.skill.about}</p><p className="body">{o.skill.body}</p><p className="num">≈{tokens(o.skill.body)} tokens each time it is delivered</p><button className="btn weld" onClick={use}>Use this one</button></article>;
}
