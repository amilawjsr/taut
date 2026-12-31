import { SIZE, isBack, isReturn } from '../../core/layout.js';
import type { Flow } from './types';

export const threadColor = (flow: Flow, from: string, out: string) => {
  if (out === 'fail' || out === 'changes') return '--madder';
  return KIND_COLOR[flow.nodes.find((n) => n.id === from)?.kind || 'step'];
};
export const KIND_COLOR: Record<string, string> = { start: '--ecru', step: '--sky', check: '--jade', gate: '--weld', end: '--ecru' };

/** A flow at a glance: real positions, real threads. */
export function Mini({ flow, height = 150 }: { flow: Flow; height?: number }) {
  const box = flow.nodes.map((n) => ({ n, x: n.x || 0, y: n.y || 0, w: SIZE[n.kind][0], h: SIZE[n.kind][1] }));
  const x0 = Math.min(...box.map((b) => b.x)) - 60, y0 = Math.min(...box.map((b) => b.y)) - 30;
  const x1 = Math.max(...box.map((b) => b.x + b.w)) + 30, y1 = Math.max(...box.map((b) => b.y + b.h)) + 30;
  const at = (id: string) => box.find((b) => b.n.id === id);
  const back = flow.edges.some((e) => isBack(flow, e)) ? 130 : 0;
  return (
    <svg className="mini" style={{ height }} viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0 + back}`} preserveAspectRatio="xMidYMid meet" aria-hidden>
      {flow.edges.map((e) => {
        const a = at(e.from), b = at(e.to);
        if (!a || !b) return null;
        const ax = a.x + a.w, ay = a.y + a.h / 2, bx = b.x, by = b.y + b.h / 2, h = isBack(flow, e) ? 330 : 40;
        const g = b.y - 46;
        return <path key={e.id} d={isReturn(flow, e) ? `M${ax} ${ay}C${ax + 60} ${ay} ${ax + 60} ${g} ${ax} ${g}L${bx} ${g}C${bx - 60} ${g} ${bx - 60} ${by} ${bx} ${by}` : `M${ax} ${ay}Q${(ax + bx) / 2} ${(ay + by) / 2 + h} ${bx} ${by}`} fill="none" stroke={`var(${threadColor(flow, e.from, e.out)})`} strokeWidth="11" strokeLinecap="round" opacity=".9" />;
      })}
      {box.map(({ n, x, y, w, h }) => n.kind === 'start' || n.kind === 'end'
        ? <circle key={n.id} cx={x + w / 2} cy={y + h / 2} r="34" fill="var(--card)" stroke="var(--ecru)" strokeWidth="11" />
        : <g key={n.id}><rect x={x} y={y} width={w} height={h} rx="20" fill="var(--card)" stroke="var(--edge)" strokeWidth="5" /><rect x={x + 22} y={y + h - 36} width={w - 44} height="14" rx="7" fill={`var(${KIND_COLOR[n.kind]})`} /><rect x={x + 22} y={y + 26} width={w * 0.55} height="15" rx="7" fill="var(--text)" opacity=".6" /></g>)}
    </svg>
  );
}
