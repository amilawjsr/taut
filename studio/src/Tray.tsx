import { useEffect, useLayoutEffect, useState } from 'react';
import { Icon } from './bits';
import { cameWith } from './kit';
import { stitchIn, useStore } from './store';

export const SKILL = 'application/x-taut-skill';

/** Skills beside the canvas: click to stitch one in, or drag it where it should go. */
export function Tray() {
  const { skills, tray, flowId, flows } = useStore(), [open, setOpen] = useState(innerWidth > 1120), [q, setQ] = useState('');
  // Arriving from a skill's page with “stitch into this workflow”.
  useEffect(() => { if (tray && skills[tray] && flowId) { useStore.setState({ tray: null }); stitchIn(skills[tray]); } }, [tray, flowId]);
  const list = Object.values(skills).filter((s) => `${s.name} ${s.about}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => +cameWith(a) - +cameWith(b) || a.name.localeCompare(b.name));
  return (
    <aside className={`panel tray ${open ? '' : 'shut-tray'}`} aria-label="Skills">
      <button className="tray-top" aria-expanded={open} onClick={() => setOpen(!open)}><b>Skills</b><Icon name={open ? 'down' : 'go'} size={16} /></button>
      {open && <>
        {list.length + q.length > 8 && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find" aria-label="Find a skill" />}
        <div className="tray-list">{list.map((s) => {
          const inIt = flowId && flows[flowId]?.nodes.some((n) => n.skills?.includes(s.id));
          return <button key={s.id} draggable title={`${s.about}\nClick to stitch it in, or drag it onto the canvas.`} aria-label={`Stitch in ${s.name}`} onDragStart={(e) => { e.dataTransfer.setData(SKILL, s.id); e.dataTransfer.effectAllowed = 'copy'; }} onClick={() => stitchIn(s)}><Icon name="plus" size={14} /><span>{s.name}</span>{inIt && <i title="Already in this workflow" />}</button>;
        })}</div>
        <a className="btn quiet" href="#/skill/new"><Icon name="plus" size={14} />New skill</a></>}
    </aside>
  );
}

const STOPS = [
  { sel: '.tray', title: 'Your skills', text: 'Click a skill to stitch it into the workflow, or drag it exactly where you want it.' },
  { sel: '.react-flow__node', title: 'The steps', text: 'The agent follows the thread from left to right. Drag from a ring to change where a thread goes.' },
  { sel: '.tools', title: 'More than skills', text: 'A Check is a command that must pass, such as your tests. A Gate makes the agent stop and wait for you.' },
  { sel: '.modes', title: 'Try it before you use it', text: '“Try it” walks through the workflow and shows exactly what the agent will be told. It costs nothing.' },
  { sel: '.bar > .btn:last-child', title: 'Then use it', text: 'When you are happy, this puts it in your editor and gives you the command to type.' },
];
const KEY = 'taut-tour';
export const startTour = () => dispatchEvent(new Event(KEY));

/** Five short stops, once, the first time someone sees the canvas. */
export function Tour() {
  const [at, setAt] = useState(() => (localStorage.getItem(KEY) ? -1 : 0)), [box, setBox] = useState<DOMRect | null>(null);
  const stops = STOPS.filter((s) => at < 0 || document.querySelector(s.sel)), s = at >= 0 ? stops[at] : null;
  const end = () => { localStorage.setItem(KEY, 'done'); setAt(-1); };
  useEffect(() => { const f = () => setAt(0); addEventListener(KEY, f); return () => removeEventListener(KEY, f); }, []);
  useLayoutEffect(() => {
    if (at < 0) return;
    const look = () => { const e = s && document.querySelector(s.sel); setBox(e ? e.getBoundingClientRect() : null); };
    look(); const t = setInterval(look, 200); addEventListener('resize', look);
    return () => { clearInterval(t); removeEventListener('resize', look); };
  }, [at, s?.sel]);
  useEffect(() => { if (at < 0) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && end(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [at]);
  if (!s || !box) return null;
  const W = Math.min(320, innerWidth - 24), H = 190;
  const right = box.right + W + 24 < innerWidth, below = box.bottom + H < innerHeight;
  const place = right && box.height > 90 ? { left: box.right + 16, top: Math.max(12, Math.min(box.top, innerHeight - H - 12)) } : { left: Math.max(12, Math.min(box.left, innerWidth - W - 12)), top: below ? box.bottom + 16 : Math.max(12, box.top - H - 4) };
  return (
    <div className="tour">
      <div className="spot" style={{ left: box.left - 6, top: box.top - 6, width: box.width + 12, height: box.height + 12 }} />
      <div className="panel stop" role="dialog" aria-label={s.title} style={{ ...place, width: W }}>
        <h2>{s.title}</h2><p>{s.text}</p>
        <div className="stop-end"><small className="num">{at + 1} of {stops.length}</small><button className="btn quiet" onClick={end}>Skip</button><button className="btn weld" autoFocus onClick={() => (at + 1 < stops.length ? setAt(at + 1) : end())}>{at + 1 < stops.length ? 'Next' : 'Got it'}</button></div>
      </div>
    </div>
  );
}
