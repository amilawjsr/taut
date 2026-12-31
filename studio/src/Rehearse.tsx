import { useEffect, useMemo, useState } from 'react';
import { card, fmt, fold, newSkills, nodeOf, outs, route, tokens } from '../../core/engine.js';
import type { Trail } from './Canvas';
import { Icon } from './bits';
import { useLib } from './Inspector';
import type { Flow } from './types';

const SEQ_MS = 1150;
const begin = (flow: Flow) => [{ e: 'start', run: 'k3f9', flow, t: 0 }, { e: 'enter', seq: 0, node: flow.nodes.find((n) => n.kind === 'start')?.id, t: 0 }];

/** Walk the flow with the real engine and no AI. */
export function useRehearsal(flow: Flow) {
  const lib = useLib();
  const [events, setEvents] = useState<any[]>(() => begin(flow)), [auto, setAuto] = useState(false);
  useEffect(() => { setEvents(begin(flow)); setAuto(false); }, [flow]);
  const s: any = useMemo(() => fold(events), [events]);
  const node = nodeOf(flow, s.node);

  const take = (out: string) => {
    const left = [...events, { e: 'leave', node: node.id, out, t: 1, note: node.handoff || out === 'changes' ? `<${node.handoff || 'what you want changed'}>` : '', code: 1, tail: out === 'fail' ? '<the lines that explain the failure>' : '' }];
    const st: any = fold(left), r: any = route(st);
    if (r.dead) return setEvents([...left, { e: 'end', status: 'dead', t: 1 }]);
    if (r.stuck) return setEvents([...left, { e: 'end', status: 'stuck', t: 1 }]);
    const inline = r.to.kind === 'step' && r.to.where !== 'fresh', at = { ...st, seq: st.seq + 1 };
    const text = r.to.kind === 'check' ? '' : card(at, r.to, { library: lib });
    const inside = r.to.where === 'fresh' ? card(at, r.to, { library: lib, mode: 'inside' }) : '';
    setEvents([...left, { e: 'enter', seq: at.seq, node: r.to.id, t: 1, card: tokens(text) + tokens(inside), skills: inline ? newSkills(st, r.to, 'inline') : [] }, ...(r.to.kind === 'end' ? [{ e: 'end', status: 'finished', t: 1 }] : [])]);
  };
  useEffect(() => {
    if (!auto) return;
    if (s.status !== 'running') return setAuto(false);
    const t = setTimeout(() => { const o = outs(node); take(o[0].id); }, events.length === 2 ? 250 : SEQ_MS);
    return () => clearTimeout(t);
  }, [auto, events]);

  // The card as it was when the step opened: replay up to, not past, its enter event.
  const shown = useMemo(() => {
    if (!node || node.kind === 'start' || node.kind === 'check') return null;
    const cut = events.map((e) => e.e).lastIndexOf('enter');
    const st: any = { ...(fold(events.slice(0, cut)) as any), seq: s.seq };
    return { main: card(st, node, { library: lib }), inside: node.where === 'fresh' ? card(st, node, { library: lib, mode: 'inside' }) : null };
  }, [events, lib]);

  const trail: Trail = useMemo(() => {
    const seen: Trail['seen'] = {}, edges: Trail['edges'] = {}; let sewing = null;
    s.path.forEach((p: any, i: number) => {
      const was = seen[p.node]; seen[p.node] = { visits: (was?.visits || 0) + 1, used: 0, ms: 0, failed: p.out === 'fail' };
      const prev = s.path[i - 1], e = prev && flow.edges.find((x) => x.from === prev.node && x.out === prev.out);
      if (e) { edges[e.id] = { count: (edges[e.id]?.count || 0) + 1, width: 6 }; if (i === s.path.length - 1) sewing = e.id; }
    });
    return { now: s.node, seen, edges, sewing, key: s.path.length };
  }, [s, flow]);

  return { s, node, take, trail, shown, auto, setAuto, reset: () => { setEvents(begin(flow)); setAuto(false); }, told: s.path.reduce((a: number, p: any) => a + p.card, 0), budget: s.path.reduce((a: number, p: any) => a + (nodeOf(flow, p.node)?.budget || 0), 0) };
}

const NAME: Record<string, string> = { go: 'Begin', done: 'Done', pass: 'It passes', fail: 'It fails', approve: 'Approve', changes: 'Ask for changes' };

export function Rehearse({ r }: { r: ReturnType<typeof useRehearsal> }) {
  const { s, node, shown } = r;
  return (
    <aside className="panel side" aria-label="Rehearsal">
      <div className="side-top"><h2>{node?.title}</h2></div>
      <p className="muted">{node?.kind === 'start' ? 'Walk through it yourself and see what the agent would be told. Nothing runs, and it costs nothing.'
        : s.status === 'finished' ? 'That is the end of the workflow.' : s.status === 'stuck' ? 'The loop limit was reached. In a real run the agent would now stop and ask you.' : s.status === 'dead' ? 'This exit is not tied to anything.'
        : node?.kind === 'check' ? 'Taut would run this command here.' : node?.kind === 'gate' ? 'The run would wait for you here.' : 'This is everything the agent would be told.'}</p>
      {node?.kind === 'check' && <pre>{node.command}</pre>}
      {shown && <pre>{shown.main}</pre>}
      {shown?.inside && <><h3>What the subagent gets</h3><pre>{shown.inside}</pre></>}
      <div className="choose">
        {s.status === 'running' && node && outs(node).map((o: any, i: number) => <button key={o.id} className={`btn ${i ? '' : 'weld'}`} onClick={() => { r.setAuto(false); r.take(o.id); }}>{NAME[o.id] || o.id}</button>)}
        {s.status === 'running' && <button className="btn quiet" onClick={() => r.setAuto(!r.auto)}><Icon name={r.auto ? 'pause' : 'play'} size={15} />{r.auto ? 'Pause' : 'Play it through'}</button>}
        {(s.status !== 'running' || s.path.length > 1) && <button className="btn quiet" onClick={r.reset}>Start over</button>}
      </div>
      <dl className="facts">
        <div><dt>Told to the agent so far</dt><dd className="num">≈{fmt(r.told)} tokens</dd></div>
        <div><dt>Budget used so far</dt><dd className="num">{fmt(r.budget)}</dd></div>
      </dl>
    </aside>
  );
}
