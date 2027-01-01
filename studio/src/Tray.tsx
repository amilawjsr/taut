import { useEffect, useState } from 'react';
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
