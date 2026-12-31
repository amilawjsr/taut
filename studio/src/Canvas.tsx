import { createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { EdgeLabelRenderer, Handle, Position, NodeChangeset, ReactFlow, useReactFlow, useReactFlowStoreApi, type EdgeProps, type NodeProps } from '@xyflow/react';
import { fmt, outs } from '../../core/engine.js';
import { isBack, isReturn, SIZE } from '../../core/layout.js';
import { Icon } from './bits';
import { Cloth, ripple } from './Cloth';
import { KIND_COLOR, threadColor } from './Mini';
import { draw, Ropes, SEW, still, type Look } from './rope';
import { SKILL } from './Tray';
import { addNode, attach, connect, stepFor, duplicate, edit, insertNode, removeEdge, removeNode, useStore } from './store';
import { cssVar, useTheme } from './theme';
import type { Flow, FlowNode, Kind } from './types';
import { Weave } from './Weave';

/** What a run (real or rehearsed) has done so far, as the canvas shows it. */
export interface Trail {
  now: string | null; seen: Record<string, { visits: number; used: number; ms: number; failed?: boolean }>;
  edges: Record<string, { count: number; width: number }>; sewing: string | null; key: number; live?: boolean; tokens?: boolean;
}
const Ctx = createContext<{ flow: Flow; trail: Trail | null; ropes: Ropes; edit: boolean; more: (edge: string, e: React.MouseEvent) => void }>(null as any);

const nodeText = (n: FlowNode) => [n.title, n.goal, n.done, ...(n.rules || []), n.where, n.tier].join('|');

const FlowNodeView = memo(function FlowNodeView({ id, selected }: NodeProps) {
  const { flow, trail, edit } = useContext(Ctx);
  const skills = useStore((s) => s.skills);
  const n = flow.nodes.find((x) => x.id === id);
  if (!n) return null;
  const seen = trail?.seen[id], here = trail?.now === id;
  const exits = outs(n), [w, h] = SIZE[n.kind];
  const cls = ['node', n.kind, selected && 'sel', n.status !== 'approved' && !trail && 'draft', trail && !seen && 'unseen', here && 'here', here && trail?.live && 'live'].filter(Boolean).join(' ');
  const size = { width: w, height: h };
  const ports = <>
    {n.kind !== 'start' && <Handle type="target" position={Position.Left} isConnectable={edit} />}
    {n.kind !== 'end' && exits.map((o, i) => <Handle key={o.id} id={o.id} type="source" position={Position.Right} isConnectable={edit} style={{ top: `${((i + 1) / (exits.length + 1)) * 100}%`, ['--c' as any]: `var(${threadColor(flow, id, o.id)})` }} />)}
  </>;

  if (n.kind === 'start' || n.kind === 'end') return (
    <div className={cls} style={size}>
      <svg viewBox="0 0 112 112" aria-hidden>
        {n.kind === 'start' ? <>
          <circle cx="56" cy="50" r="38" className="disc" />
          {[31, 26.5, 22, 17.5].map((r, i) => <circle key={r} cx="56" cy="50" r={r} className="wound" style={{ opacity: 1 - i * 0.14 }} />)}
          <circle cx="56" cy="50" r="8" className="hole" /><path d="M56 19Q92 22 112 56" className="wound" />
        </> : <>
          <circle cx="56" cy="50" r="38" className="disc" />
          <path className="wound knot" d="M0 56Q22 54 36 47c12-6 26-20 34-9 7 10-7 22-18 20-13-2-14-22 0-27 13-4 27 8 23 24-3 11-15 17-24 14" />
        </>}
      </svg>
      <span className="cap">{n.kind === 'start' ? flow.name : n.title}</span>
      {ports}
    </div>
  );

  const used = seen?.used || 0;
  const fill = trail ? (n.budget && trail.tokens ? used / n.budget : seen ? 1 : 0) : 1;
  return (
    <div className={cls} style={size}>
      {n.status !== 'approved' && !trail && <svg className="baste" aria-hidden><rect x="1.500" y="1.500" width={w - 3} height={h - 3} rx="13" /></svg>}
      <header>{n.kind === 'gate' && <Icon name="gate" size={17} />}<b>{n.title}</b>{seen && seen.visits > 1 && <span className="times">×{seen.visits}</span>}</header>
      {n.kind === 'step' && <>
        <p>{n.goal || <i>No goal yet</i>}</p>
        <footer>
          {trail?.tokens && seen
            ? <span className={used > (n.budget || Infinity) ? 'num over' : 'num'}>{fmt(used)}{n.budget ? ` of ${fmt(n.budget)}` : ''} tokens</span>
            : <><span title={n.where === 'fresh' ? `Runs in a new subagent (${n.tier})` : 'Runs in the main thread'}>{n.where === 'fresh' ? <><Icon name="fork" size={13} />subagent</>  : 'main thread'}</span></>}
          {!trail && !!n.skills?.length && <span className="has" title={`Uses ${n.skills.map((k) => skills[k]?.name || k).join(', ')}`}><Icon name="book" size={13} />{skills[n.skills[0]]?.name || n.skills[0]}{n.skills.length > 1 ? ` +${n.skills.length - 1}` : ''}</span>}
        </footer>
        <Weave text={nodeText(n)} color="--sky" fill={fill} />
      </>}
      {n.kind === 'check' && <>
        <code>{n.command || 'no command yet'}</code>
        <footer>{seen ? <span className={seen.failed ? 'num over' : 'num good'}>{seen.failed ? 'failed' : here ? 'running' : 'passed'}</span> : <span>0 tokens when it passes</span>}</footer>
      </>}
      {n.kind === 'gate' && <><p>{n.show || <i>Nothing to show yet</i>}</p><footer><span>{here ? 'waiting for you' : 'you decide'}</span></footer></>}
      {ports}
    </div>
  );
});

function Thread({ id, source, target, sourceX, sourceY, targetX, targetY, sourceHandleId, selected }: EdgeProps) {
  const { flow, trail, ropes, edit, more } = useContext(Ctx);
  const theme = useTheme();
  const label = useRef<HTMLDivElement>(null);
  const back = isBack(flow, { from: source, to: target });
  const row = isReturn(flow, { from: source, to: target });
  const target_ = flow.nodes.find((n) => n.id === target);
  // Neighbouring threads take slightly different lanes.
  const lane = flow.edges.findIndex((e) => e.id === id) % 3;
  const gutter = row && target_ ? targetY - SIZE[target_.kind][1] / 2 - 30 - lane * 13 : null;
  const t = trail?.edges[id];
  const look: Look = !trail ? 'yarn' : trail.sewing === id ? 'sewing' : t ? 'taut' : 'chalk';
  useLayoutEffect(() => {
    ropes.put(id, {
      ax: sourceX, ay: sourceY, bx: targetX, by: targetY, back, gutter, lane, look, selected: !!selected, key: trail?.key || 0,
      color: cssVar(threadColor(flow, source, sourceHandleId || '')), width: t?.width || 5, dim: false, label: label.current,
    });
  });
  useEffect(() => () => ropes.drop(id), [id, ropes]);
  const node = flow.nodes.find((n) => n.id === source), many = node && outs(node).length > 1;
  const D = Math.max(110, Math.hypot(targetX - sourceX, targetY - sourceY)), h = (back ? 128 : 12) + D * 0.07;
  return <>
    <path d={gutter != null ? `M${sourceX} ${sourceY}C${sourceX + 50} ${sourceY} ${sourceX + 50} ${gutter} ${sourceX} ${gutter}L${targetX} ${gutter}C${targetX - 50} ${gutter} ${targetX - 50} ${targetY} ${targetX} ${targetY}` : `M${sourceX} ${sourceY}Q${(sourceX + targetX) / 2} ${(sourceY + targetY) / 2 + h * 2} ${targetX} ${targetY}`} fill="none" stroke="transparent" strokeWidth={24} className="react-flow__edge-interaction" data-theme={theme} />
    <EdgeLabelRenderer>
      <div ref={label} className={`tag ${selected ? 'sel' : ''} ${many || selected ? '' : 'bare'} ${look === 'chalk' ? 'faint' : ''}`} style={{ ['--c' as any]: `var(${threadColor(flow, source, sourceHandleId || '')})` }}>
        {many && sourceHandleId}{selected && edit && <button aria-label="Add a step here" title="Add a step here" onClick={(e) => more(id, e)}><Icon name="plus" size={14} /></button>}{selected && edit && <button title="Cut this thread" aria-label="Cut this thread" onClick={() => removeEdge(id)}><Icon name="close" size={12} /></button>}
      </div>
    </EdgeLabelRenderer>
  </>;
}

/** Everything thread-shaped is drawn here, under the nodes. */
function ThreadLayer({ ropes }: { ropes: Ropes }) {
  const ref = useRef<HTMLCanvasElement>(null), { viewportStore } = useReactFlowStoreApi(), theme = useTheme();
  useEffect(() => {
    const el = ref.current!, c = el.getContext('2d')!;
    const ink = { shade: cssVar('--shade'), light: cssVar('--glow'), chalk: cssVar('--chalk'), needle: cssVar('--needle') };
    let raf = 0, seen = '', moving = true;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const { transform: [x, y, zoom], width, height } = viewportStore.getState();
      const key = `${x},${y},${zoom},${width},${height}`;
      const busy = ropes.step();
      if (!busy && !ropes.awake && !moving && key === seen) return;
      ropes.awake = false; seen = key;
      const dpr = Math.min(2, devicePixelRatio || 1);
      if (el.width !== Math.round(width * dpr) || el.height !== Math.round(height * dpr)) { el.width = Math.round(width * dpr); el.height = Math.round(height * dpr); }
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, width, height);
      moving = draw(c, ropes, { x, y, zoom }, ink, now);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [viewportStore, ropes, theme]);
  return <canvas ref={ref} className="threads" aria-hidden />;
}

function Ground({ flow }: { flow: Flow }) {
  const { viewportStore } = useReactFlowStoreApi(), rf = useReactFlow();
  return <Cloth view={() => { const [x, y, zoom] = viewportStore.getState().transform; return { x, y, zoom }; }}
    boxes={() => rf.getNodes().map((n) => { const w = (n.width || 0) / 2, h = (n.height || 0) / 2, k = flow.nodes.find((x) => x.id === n.id)?.kind, round = k === 'start' || k === 'end'; return [n.position.x + w, n.position.y + h - (round ? 6 : 0), round ? 38 : w, round ? 38 : h]; })} />;
}

/** When each node lands and each thread is sewn, walking out from the start. */
function choreograph(flow: Flow) {
  const depth: Record<string, number> = {}, line = [flow.nodes.find((n) => n.kind === 'start')?.id || ''];
  depth[line[0]] = 0;
  for (const id of line) for (const e of flow.edges) if (e.from === id && depth[e.to] === undefined) { depth[e.to] = depth[id] + 1; line.push(e.to); }
  const beat = Math.min(170, 1300 / Math.max(1, ...Object.values(depth)));
  return Object.fromEntries(flow.nodes.map((n) => [n.id, Math.round((depth[n.id] ?? 0) * beat)]));
}

const KINDS: [Kind, string, string][] = [['step', 'Step', 'The agent does something'], ['check', 'Check', 'A command must pass'], ['gate', 'Gate', 'You decide'], ['end', 'Finish', 'The run ends here']];
function KindMenu({ at, onPick, onClose, inside }: { at: { x: number; y: number }; onPick: (k: Kind) => void; onClose: () => void; inside: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector('button')?.focus(); const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  return <><div className="shut" onPointerDown={onClose} /><div ref={ref} className="panel kinds" role="menu" aria-label="Add" style={{ left: Math.min(at.x, innerWidth - 250), top: Math.min(at.y, innerHeight - 250) }}>
    {KINDS.filter(([k]) => !inside || k !== 'end').map(([k, t, d]) => <button key={k} role="menuitem" className={k} onClick={() => onPick(k)}><Icon name={k} /><b>{t}</b><small>{d}</small></button>)}
  </div></>;
}

const skillsNow = () => useStore.getState().skills;
const nodeTypes = { n: FlowNodeView }, edgeTypes = { t: Thread };

/** Keep the flow clear of the panels that float over the cloth. */
const room = (mode: string, side = true): any => innerWidth < 860 ? { top: '80px', bottom: '46%', x: '16px' }
  : { top: '96px', right: mode === 'design' && !side ? '342px' : '412px', left: mode === 'runs' ? '366px' : mode === 'design' && innerWidth > 1120 ? '304px' : '92px', bottom: mode === 'rehearse' ? '50px' : mode === 'design' ? '236px' : '190px' };

export function Canvas({ flow, trail, editable }: { flow: Flow; trail: Trail | null; editable: boolean }) {
  const [ropes] = useState(() => new Ropes());
  const sel = useStore((s) => s.sel), fit = useStore((s) => s.fit), mode = useStore((s) => s.mode);
  const [intro, setIntro] = useState<Record<string, number> | null>(() => (still ? null : choreograph(flow)));
  const [menu, setMenu] = useState<{ x: number; y: number; edge?: string; from?: { node: string; out: string }; at?: { x: number; y: number } } | null>(null);
  // Opening a flow lays it out by hand: nodes land, then the needle joins them.
  useEffect(() => {
    if (!intro) return;
    const LEAD = 60, timers = flow.nodes.map((n) => setTimeout(() => ripple((n.x || 0) + SIZE[n.kind][0] / 2, (n.y || 0) + SIZE[n.kind][1] / 2, 0.4), LEAD + intro[n.id] + 330));
    for (const e of flow.edges) ropes.intro(e.id, LEAD + Math.max(intro[e.from], intro[e.to]) + 260);
    timers.push(setTimeout(() => setIntro(null), LEAD + Math.max(...Object.values(intro)) + 260 + SEW));
    return () => timers.forEach(clearTimeout);
  }, []);
  const lean = useRef({ x: 0, a: 0 });
  const tilt = (id: string, a: number | null) => { const n = document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(id)}"] .node`); if (n && !still) { n.style.rotate = a ? `${a}deg` : ''; n.classList.toggle('held', a != null); } };
  const rf = useReactFlow(), from = useRef<{ node: string; out: string } | null>(null);
  const shape = useCallback((f: Flow) => f.nodes.map((n) => ({
    id: n.id, type: 'n', position: { x: n.x || 0, y: n.y || 0 }, width: SIZE[n.kind][0], height: SIZE[n.kind][1], data: {}, deletable: n.kind !== 'start', ariaLabel: `${n.kind}: ${n.title}`,
  })), []);
  const [nodes, setNodes] = useState<any[]>(() => shape(flow));
  const [cut, setCut] = useState<string | null>(null);
  useEffect(() => { setNodes(shape(flow)); }, [flow, shape]);
  useEffect(() => { setCut(null); }, [flow.id, mode]);
  const edges = useMemo(() => flow.edges.map((e) => ({ id: e.id, type: 't', source: e.from, sourceHandle: e.out, target: e.to, selected: e.id === cut })), [flow.edges, cut]);
  // The whole node slides, ports and all, so its threads are measured where they will end up.
  const shown = useMemo(() => nodes.map((n) => ({ ...n, selected: n.id === sel, ...(intro && { className: 'enter', style: { ['--wait']: `${60 + (intro[n.id] || 0)}ms` } }) })), [nodes, sel, intro]);
  const fitted = useRef(false);
  useEffect(() => { if (!fitted.current) { fitted.current = true; return; } const t = setTimeout(() => rf.fitView({ padding: room(mode, !!useStore.getState().sel), duration: 500, maxZoom: 1.05 }), 60); return () => clearTimeout(t); }, [fit, flow.id, mode, rf]);
  // A step opened under the panel slides out from behind it.
  useEffect(() => {
    const n = sel && innerWidth > 860 && flow.nodes.find((x) => x.id === sel); if (!n) return;
    const v = rf.getViewport(), over = ((n.x || 0) + SIZE[n.kind][0]) * v.zoom + v.x - (innerWidth - 412);
    if (over > 0) rf.setViewport({ ...v, x: v.x - over }, { duration: 320 });
  }, [sel, rf]);

  return (
    <Ctx.Provider value={useMemo(() => ({ flow, trail, ropes, edit: editable, more: (edge: string, e: React.MouseEvent) => setMenu({ x: e.clientX, y: e.clientY + 12, edge }) }), [flow, trail, ropes, editable])}>
      <ReactFlow
        fitView fitViewOptions={{ padding: room(mode, !!sel), maxZoom: 1.05 }}
        nodes={shown} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} minZoom={0.2} maxZoom={1.8} panOnScroll zoomOnDoubleClick={false}
        nodesDraggable={editable} nodesConnectable={editable} edgesFocusable={editable} connectionRadius={36}
        deleteKeyCode={editable ? ['Backspace', 'Delete'] : null}
        onNodesChange={(all) => {
          const ch: any[] = [...all], moved = ch.filter((c) => c.type === 'position' || c.type === 'dimensions');
          if (moved.length) setNodes((ns) => { const set = new NodeChangeset(); set.add(moved); return set.applyTo(ns); });
          for (const c of ch) if (c.type === 'remove') removeNode(c.id); else if (c.type === 'select' && c.selected) { useStore.setState({ sel: c.id }); setCut(null); }
        }}
        onNodeDragStart={(e: any, n) => { lean.current = { x: e.clientX, a: 0 }; tilt(n.id, 0); }}
        onNodeDrag={(e: any, n) => { const l = lean.current; l.a = Math.max(-7, Math.min(7, l.a * 0.8 + (e.clientX - l.x) * 0.22)); l.x = e.clientX; tilt(n.id, l.a); }}
        onNodeDragStop={(_, n, moved) => { tilt(n.id, null); ripple(n.position.x + (n.width || 0) / 2, n.position.y + (n.height || 0) / 2, 0.8); edit((f) => ({ ...f, nodes: f.nodes.map((n) => { const m = moved.find((x) => x.id === n.id); return m ? { ...n, x: Math.round(m.position.x), y: Math.round(m.position.y) } : n; }) })); }}
        onEdgesChange={(ch) => { for (const c of ch) if (c.type === 'remove') removeEdge(c.id); }}
        onEdgeClick={(_, e) => { if (editable) { setCut(e.id); useStore.setState({ sel: null }); } }}
        onPaneClick={(e) => { const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }); ripple(p.x, p.y, 0.6); setCut(null); useStore.setState({ sel: null }); }}
        onConnectStart={(_, p) => { from.current = p.handleType === 'source' ? { node: p.nodeId!, out: p.handleId! } : null; }}
        onConnect={(c) => { connect(c.source!, c.sourceHandle!, c.target!); from.current = null; }}
        onConnectEnd={(ev: any, st) => {
          // Dropping a thread on empty cloth asks what should come next.
          if (!st.isValid && from.current && !st.toNode) { const p = rf.screenToFlowPosition({ x: ev.clientX, y: ev.clientY }); setMenu({ x: ev.clientX, y: ev.clientY, from: from.current, at: { x: p.x, y: p.y - 56 } }); }
          from.current = null;
        }}
        onDragOver={(e) => { if (editable && e.dataTransfer.types.includes(SKILL)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }}
        onDrop={(e) => {
          const s = skillsNow()[e.dataTransfer.getData(SKILL)]; if (!s || !editable) return;
          e.preventDefault();
          const on = (e.target as HTMLElement).closest?.('.react-flow__node')?.getAttribute('data-id'), p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
          if (on && flow.nodes.find((n) => n.id === on)?.kind === 'step') { attach(on, s.id); useStore.setState({ sel: on }); } else addNode('step', { x: Math.round(p.x - 124), y: Math.round(p.y - 74) }, undefined, stepFor(s));
          ripple(p.x, p.y, 0.8);
        }}
        connectionLineStyle={{ stroke: 'var(--weld)', strokeWidth: 4, strokeLinecap: 'round' }}
      >
        <Ground flow={flow} /><ThreadLayer ropes={ropes} />
      </ReactFlow>
      <div className="panel zoom">
        <button className="icon" aria-label="Zoom in" onClick={() => rf.zoomIn({ duration: 200 })}><Icon name="plus" /></button>
        <button className="icon" aria-label="Zoom out" onClick={() => rf.zoomOut({ duration: 200 })}><Icon name="minus" /></button>
        <button className="icon" aria-label="Show everything" onClick={() => useStore.setState((s) => ({ fit: s.fit + 1 }))}><Icon name="fit" /></button>
      </div>
      {menu && <KindMenu at={menu} inside={!!menu.edge} onClose={() => setMenu(null)} onPick={(k) => { if (menu.edge) insertNode(k, menu.edge); else addNode(k, menu.at!, menu.from); setMenu(null); setCut(null); }} />}
    </Ctx.Provider>
  );
}
export { duplicate, KIND_COLOR };
