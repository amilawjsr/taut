import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { Icon } from './bits';
import { LESSONS, seen, type Lesson } from './lessons';
import { draw, Ropes } from './rope';
import { go, useStore } from './store';
import { cssVar, useTheme } from './theme';
import { Weave } from './Weave';

/* What has been learned, and where the person is. Kept between visits. */
const KEY = 'taut-walk';
interface Walk { lesson: string | null; at: number; done: string[]; hushed: string[] }
const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } })();
const list = (x: unknown) => (Array.isArray(x) ? x.filter((y) => typeof y === 'string') : []);
export const useWalk = create<Walk>(() => ({ lesson: LESSONS.some((l) => l.id === saved.lesson) ? saved.lesson : null, at: Number.isInteger(saved.at) && saved.at >= 0 ? saved.at : 0, done: list(saved.done), hushed: list(saved.hushed) }));
useWalk.subscribe((s) => localStorage.setItem(KEY, JSON.stringify(s)));

export function startLesson(id: string) {
  const l = LESSONS.find((x) => x.id === id)!;
  useStore.setState({ sheet: null, sel: null });
  useWalk.setState({ lesson: id, at: 0 });
  const to = `#${l.at(useStore.getState())}`; if (location.hash !== to) location.hash = to;
}
export const nextLesson = () => LESSONS.find((l) => !useWalk.getState().done.includes(l.id)) || LESSONS[0];
const place = () => { const s = useStore.getState(); return s.flowId ? s.mode : s.page; };
export const lessonHere = () => LESSONS.find((l) => l.pages.includes(place())) || LESSONS[0];
const leave = () => useWalk.setState({ lesson: null, at: 0 });
const hush = (id: string) => useWalk.setState((w) => ({ hushed: [...new Set([...w.hushed, id])] }));

/** The course as a thread with a bead for each lesson. */
export function Beads({ now }: { now?: string | null }) {
  const done = useWalk((w) => w.done);
  return <ol className="beads" aria-label={`${done.length} of ${LESSONS.length} lessons done`}>{LESSONS.map((l) => <li key={l.id} className={`${done.includes(l.id) ? 'done' : ''} ${now === l.id ? 'now' : ''}`} style={{ '--c': `var(${l.color})` } as CSSProperties}><button title={l.name} aria-label={`Lesson: ${l.name}`} onClick={() => startLesson(l.id)}>{done.includes(l.id) && <Icon name="ok" size={11} />}</button></li>)}</ol>;
}

/** Every lesson, to start from the guide or the start page. */
export function Course() {
  const done = useWalk((w) => w.done), next = nextLesson();
  return (
    <ol className="course">{LESSONS.map((l, i) => (
      <li key={l.id}><button className={`${done.includes(l.id) ? 'done' : ''} ${next.id === l.id && !done.includes(l.id) ? 'next' : ''}`} onClick={() => startLesson(l.id)}>
        <Weave text={l.name} color={l.color} height={26} cell={4} fill={done.includes(l.id) ? 1 : 0.14} />
        <span><b>{i + 1}. {l.name}</b><small>{l.gain}</small></span>
        <em>{done.includes(l.id) ? 'Done. Again?' : `${l.stops.length} steps`}</em></button></li>
    ))}</ol>
  );
}

/** Decide where the card goes: beside the thing it points at, never on top of it. */
function park(box: DOMRect | null, W: number, H: number, corner = false) {
  const vw = innerWidth, vh = innerHeight, gap = 74, edge = 12;
  if (vw < 700) return { left: edge, top: box && box.top + box.height / 2 > vh * 0.55 ? 70 : vh - H - edge };
  if (corner) return { left: vw - W - 24, top: vh - H - 24 };
  if (!box) return { left: (vw - W) / 2, top: Math.max(edge, (vh - H) / 2) };
  const y = (h = 0) => Math.max(edge, Math.min(vh - H - edge, box.top + box.height / 2 - H / 2 + h)), x = Math.max(edge, Math.min(vw - W - edge, box.left + box.width / 2 - W / 2));
  if (vw - box.right > W + gap + edge) return { left: box.right + gap, top: y(34) };
  if (box.left > W + gap + edge) return { left: box.left - gap - W, top: y(34) };
  if (vh - box.bottom > H + gap + edge) return { left: x, top: box.bottom + gap };
  if (box.top > H + gap + edge) return { left: x, top: box.top - gap - H };
  // Too big to stand beside: sit in the corner of it that hides least.
  return { left: vw - W - 24, top: vh - H - 24 };
}

/**
 * The walkthrough. A card tied by a real thread to the thing it is talking
 * about. It waits for you to do each step, or does it with you.
 */
export function Coach() {
  const { lesson, at, done } = useWalk(), l = LESSONS.find((x) => x.id === lesson);
  if (!l) return <Nudge />;
  if (at >= l.stops.length) return <Learned key={l.id} l={l} n={done.length} />;
  return <Card key={`${l.id}.${at}`} l={l} at={at} />;
}

const host = () => [...document.querySelectorAll<HTMLElement>('dialog[open]')].at(-1) || document.body; // a dialog makes everything outside it unreachable

function Card({ l, at }: { l: Lesson; at: number }) {
  const s = useStore(), stop = l.stops[at], theme = useTheme(), last = at === l.stops.length - 1;
  const [was] = useState(() => useStore.getState()), [there, setThere] = useState<boolean | null>(null), [ok, setOk] = useState(false), [open, setOpen] = useState(!stop.need), [busy, setBusy] = useState(false), [going, setGoing] = useState(false), [home, setHome] = useState(host);
  const card = useRef<HTMLDivElement>(null), layer = useRef<HTMLCanvasElement>(null), spot = useRef<HTMLDivElement>(null), over = useRef(false);
  const next = () => { if (over.current) return; over.current = true; if (last) useWalk.setState((w) => ({ at: at + 1, done: [...new Set([...w.done, l.id])] })); else useWalk.setState({ at: at + 1 }); };

  // Look for the thing, and for the moment it has been done.
  useEffect(() => {
    const born = Date.now(); let timer: any, scrolled = false, won = false, sent = false;
    const look = () => {
      const st = useStore.getState(), e = seen(stop.sel);
      setHome(host());
      // A step on another page takes you there once. After that, where you go is up to you.
      if (!e && !sent && Date.now() - born > 350) { sent = true; const to = stop.at?.(st); if (to && !location.hash.startsWith(`#${to}`)) go(to); }
      if (e) { setThere(true); sent = true; } else if (Date.now() - born > 1300) setThere(false);
      if (e && !scrolled) { scrolled = true; const b = e.getBoundingClientRect(); if (b.top < 70 || b.bottom > innerHeight - 20) e.scrollIntoView({ block: b.height > innerHeight * 0.7 ? 'start' : 'center', behavior: 'smooth' }); }
      setOpen(!stop.need || stop.need(st)); setGoing(!!stop.going?.());
      if (!won && stop.when?.(st, was)) { won = true; setOk(true); timer = setTimeout(next, 620); }
    };
    look(); const t = setInterval(look, 120);
    return () => { clearInterval(t); clearTimeout(timer); };
  }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) leave(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);

  // The thread from the card to the thing, sewn afresh at every step.
  useLayoutEffect(() => {
    const el = layer.current!, c = el.getContext('2d')!, ropes = new Ropes(), ink = { shade: cssVar('--shade'), light: cssVar('--glow'), chalk: cssVar('--chalk'), needle: cssVar('--needle') };
    let raf = 0, tied = false, px = NaN, py = NaN; const color = cssVar(l.color);
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const k = card.current, e = seen(stop.sel); if (!k) return;
      const full = e?.getBoundingClientRect() || null, vw = innerWidth, vh = innerHeight;
      // Only the part of it that is on screen counts.
      const b = full && full.bottom > 0 && full.top < vh ? new DOMRect(Math.max(4, full.left), Math.max(4, full.top), Math.min(vw - 4, full.right) - Math.max(4, full.left), Math.min(vh - 4, full.bottom) - Math.max(4, full.top)) : null;
      const W = k.offsetWidth, H = k.offsetHeight, to = park(b, W, H, stop.corner);
      if (Number.isNaN(px)) { px = to.left; py = to.top; } px += (to.left - px) * 0.2; py += (to.top - py) * 0.2;
      if (Math.abs(to.left - px) < 0.4) px = to.left; if (Math.abs(to.top - py) < 0.4) py = to.top;
      k.style.transform = `translate(${px}px,${py}px)`;
      const ring = spot.current!; ring.style.opacity = b ? '1' : '0';
      if (b) { ring.style.transform = `translate(${b.left - 7}px,${b.top - 7}px)`; ring.style.width = `${b.width + 14}px`; ring.style.height = `${b.height + 14}px`; }
      const d = Math.min(2, devicePixelRatio || 1); if (el.width !== Math.round(vw * d) || el.height !== Math.round(vh * d)) { el.width = Math.round(vw * d); el.height = Math.round(vh * d); }
      c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, vw, vh);
      if (!b) { ropes.drop('t'); tied = false; return; }
      // From the nearest edge of the card to the nearest edge of the thing.
      const cx = px + W / 2, cy = py + H / 2, tx = b.left + b.width / 2, ty = b.top + b.height / 2, side = b.left > px + W || b.right < px;
      const ax = side ? (tx > cx ? px + W - 3 : px + 3) : Math.max(px + 30, Math.min(px + W - 30, tx)), ay = side ? py + Math.min(H / 2, 46) : ty > cy ? py + H - 3 : py + 3;
      const bx = side ? (tx > cx ? b.left - 7 : b.right + 7) : Math.max(b.left + 14, Math.min(b.right - 14, cx)), by = side ? Math.max(b.top + 10, Math.min(b.bottom - 10, ay + 18)) : ty > cy ? b.top - 7 : b.bottom + 7;
      ropes.put('t', { ax, ay, bx, by, back: false, lane: 0, look: 'yarn', color, width: 5, selected: false, dim: false });
      if (!tied) { tied = true; ropes.intro('t', 120); }
      ropes.step(); draw(c, ropes, { x: 0, y: 0, zoom: 1 }, ink, now);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [theme, home]);

  const help = async () => { if (busy || stop.going?.()) return; setBusy(true); spot.current?.classList.remove('poke'); void spot.current?.offsetWidth; spot.current?.classList.add('poke'); await stop.doit!(); setBusy(false); };
  const text = typeof stop.text === 'function' ? stop.text(s) : stop.text;
  const route = stop.at?.(s), astray = there === false && route && !location.hash.startsWith(`#${route}`);
  return createPortal(
    <div className="coach" style={{ '--c': `var(${l.color})` } as CSSProperties}>
      <div className="ring" ref={spot} /><canvas ref={layer} aria-hidden />
      <div className={`panel coachcard ${ok ? 'won' : ''}`} ref={card} role="dialog" aria-label={`Walkthrough: ${stop.title}`}>
        <Weave text={l.name} color={l.color} height={12} cell={4} fill={(at + (ok ? 1 : 0)) / l.stops.length} />
        <div className="coach-top"><small>{l.name}, step {at + 1} of {l.stops.length}</small><button className="icon" aria-label="Leave the walkthrough" title="Leave the walkthrough" onClick={leave}><Icon name="close" size={16} /></button></div>
        <div aria-live="polite"><h2>{ok ? 'Done' : stop.title}</h2><p>{astray ? 'That is on another page.' : there === false ? `${text} It is not on screen right now, so you can move on.` : text}</p></div>
        <div className="coach-end">
          {at > 0 && !ok && <button className="btn quiet" onClick={() => useWalk.setState({ at: at - 1 })}>Back</button>}<span className="grow" />
          {astray ? <button className="btn weld" onClick={() => go(route!)}>Take me there</button> : !ok && <>
            {stop.doit && there && <button className="btn" disabled={busy || going} onClick={help}>{going ? 'Playing…' : stop.label || 'Do it for me'}</button>}
            {stop.when && !(stop.need && open) ? <button className="btn quiet" onClick={next}>Skip</button> : <button className="btn weld" disabled={!open || busy} onClick={next}>{last ? 'Finish' : 'Next'}</button>}</>}
          {ok && <span className="tickbig"><Icon name="ok" size={22} /></span>}
        </div>
      </div>
    </div>, home);
}

/** The end of a lesson: what was learned, and the next one. */
function Learned({ l, n }: { l: Lesson; n: number }) {
  const all = n >= LESSONS.length, next = nextLesson();
  useEffect(() => { useStore.setState({ sheet: null }); const k = (e: KeyboardEvent) => e.key === 'Escape' && leave(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  return createPortal(
    <div className="coach learned" style={{ '--c': `var(${l.color})` } as CSSProperties}>
      <div className="panel coachcard end" role="dialog" aria-label={all ? 'Every lesson done' : `${l.name}: done`}>
        <Weave text={all ? 'the whole cloth' : l.name} color={l.color} height={all ? 96 : 54} cell={4} />
        <h2>{all ? 'You know all of Taut' : l.name.replace(/^\w/, (c) => c.toUpperCase())}</h2>
        <p>{all ? 'That was every lesson. Go and make something that works the way you do.' : `Done. ${n} of ${LESSONS.length} lessons finished.`}</p>
        <Beads now={null} />
        <div className="coach-end"><button className="btn quiet" onClick={leave}>{all ? 'Close' : 'Stop here'}</button><span className="grow" />
          {all ? <button className="btn weld" onClick={() => { leave(); go('/'); }}>See your cloth</button> : <button className="btn weld" autoFocus onClick={() => startLesson(next.id)}>Next: {next.name}<Icon name="go" size={16} /></button>}</div>
      </div>
    </div>, document.body);
}

/** The first time on a page, offer to show how it works. Once. */
function Nudge() {
  const { done, hushed } = useWalk(), { page, mode, flowId, sheet, ask } = useStore(), l = lessonHere(), [late, setLate] = useState(false);
  const where = flowId ? mode : page;
  useEffect(() => { setLate(false); const t = setTimeout(() => setLate(true), 1400); return () => clearTimeout(t); }, [where]);
  if (!late || where === 'home' || where === 'guide' || sheet || ask || done.includes(l.id) || hushed.includes(l.id)) return null;
  return (
    <aside className="panel nudge" style={{ '--c': `var(${l.color})` } as CSSProperties} aria-label="Walkthrough">
      <span><b>First time here?</b> I can show you, in {l.stops.length} short steps.</span>
      <button className="btn weld" onClick={() => startLesson(l.id)}>Show me</button><button className="icon" aria-label="Not now" title="Not now" onClick={() => hush(l.id)}><Icon name="close" size={16} /></button>
    </aside>
  );
}
