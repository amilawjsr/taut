import { Component, useEffect, useRef, useState, type ReactNode } from 'react';

const paths: Record<string, ReactNode> = {
  step: <path d="M4 17 17 4l3 3L7 20H4zM14 7l3 3" />,
  check: <path d="M4 5h16v14H4zM8 10l3 2.5L8 15M13 15h4" />,
  gate: <path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11m0-5.5a1.5 1.5 0 0 1 3 0V11m0-3.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6c-3 0-4-1.5-5.5-4.5L4 13.5c-.6-1.4 1-2.3 2-1l2 2.5" />,
  end: <path d="M5 21V4M5 5h13l-3 4 3 4H5" />,
  spark: <path d="M12 3c.6 5 3.5 8 9 9-5.5 1-8.4 4-9 9-.6-5-3.5-8-9-9 5.5-1 8.4-4 9-9z" />,
  undo: <path d="M9 7 4 12l5 5M4 12h10a5 5 0 0 1 0 10h-2" transform="translate(0 -2)" />,
  redo: <path d="m15 7 5 5-5 5M20 12H10a5 5 0 0 0 0 10h2" transform="translate(0 -2)" />,
  tidy: <path d="M4 6h6v5H4zM14 4h6v5h-6zM14 15h6v5h-6zM10 8.5h4M10 8.5c3 0 1 9 4 9" />,
  play: <path d="M7 4.5v15l12-7.5z" />, pause: <path d="M8 5v14M16 5v14" />,
  close: <path d="m6 6 12 12M18 6 6 18" />, minus: <path d="M5 12h14" />, fit: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />, plug: <path d="M8 3v5M16 3v5M6 8h12v4a6 6 0 0 1-12 0zM12 18v3" />, book: <path d="M12 6c-2-2-5-2-8-2v14c3 0 6 0 8 2 2-2 5-2 8-2V4c-3 0-6 0-8 2zM12 6v14" />, twin: <path d="M8 8h12v12H8zM4 16V4h12" />,
  plus: <path d="M12 5v14M5 12h14" />,
  trash: <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />, ok: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  copy: <path d="M9 9h11v11H9zM5 15H4V4h11v1" />, sun: <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5" />,
  moon: <path d="M20 14A8.5 8.5 0 0 1 10 4a8 8 0 1 0 10 10z" />, folder: <path d="M3 6h7l2 2.5h9V19H3z" />, go: <path d="M5 12h14M13 6l6 6-6 6" />, up: <path d="m6 14 6-6 6 6" />, down: <path d="m6 10 6 6 6-6" />, help: <path d="M9 9a3 3 0 1 1 4.200 2.700c-.8.400-1.200 1-1.200 1.800v.5M12 17.500v.01" />, back: <path d="m14 6-6 6 6 6" />, fork: <path d="M6 4v7a4 4 0 0 0 4 4h8m-4-4 4 4-4 4" />,
};
export const Icon = ({ name, size = 18 }: { name: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{paths[name]}</svg>
);

/** The wordmark: one thread, pulled tight, is the crossbar of both t's. Hover to pluck it. */
export function Logo({ size = 30 }: { size?: number }) {
  const bar = useRef<SVGPathElement>(null);
  const pluck = () => {
    let t = 0;
    const tick = () => { t++; const a = 7 * Math.exp(-t / 16) * Math.sin(t * 1.1); bar.current?.setAttribute('d', `M2 13Q44 ${13 + a} 86 13`); if (t < 80) requestAnimationFrame(tick); };
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) tick();
  };
  return (
    <svg className="logo" height={size} viewBox="0 0 88 42" fill="none" strokeLinecap="round" strokeWidth="4.2" role="img" aria-label="Taut" onPointerEnter={pluck}>
      <g stroke="currentColor"><path d="M10 3v26q0 8 8 8" /><path d="M42 20v17M42 28.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z" /><path d="M51 20v9a8 8 0 0 0 16 0v-9M67 29v8" transform="translate(-1 0)" /><path d="M75 3v26q0 8 8 8" /></g>
      <path ref={bar} d="M2 13Q44 13 86 13" stroke="var(--weld)" />
    </svg>
  );
}

/** A textarea that grows with its text. */
export function Area({ value, onChange, rows = 1, ...p }: { value: string; onChange: (v: string) => void; rows?: number } & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const e = ref.current!; e.style.height = '0'; e.style.height = `${e.scrollHeight + 2}px`; }, [value]);
  return <textarea ref={ref} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} {...p} />;
}

export function Pick<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="pick" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => <button key={v} role="radio" aria-checked={v === value} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  );
}

export function Modal({ children, onClose, label, wide }: { children: ReactNode; onClose: () => void; label: string; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className={wide ? 'modal wide' : 'modal'} aria-label={label} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="modal-in">{children}</div>
    </dialog>
  );
}

export const took = (ms: number) => (ms < 1000 ? `${Math.round(ms)}ms` : ms < 60000 ? `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)}s` : `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s`);
export const ago = (t: number) => { const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); };
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function Copy({ text }: { text: string }) {
  const [ok, setOk] = useState<boolean | null>(null);
  return <div className="copy"><code>{text}</code><button type="button" className="icon" aria-label={ok ? 'Copied' : 'Copy'} title={ok === false ? 'Copying was blocked. Select the text instead.' : 'Copy'} onClick={() => navigator.clipboard.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(null), 1400); }, () => setOk(false))}><Icon name={ok ? 'ok' : ok === false ? 'close' : 'copy'} size={16} /></button></div>;
}

/** A fault in one part stays in that part. `quiet` parts, such as pictures, simply go away. */
export class Safe extends Component<{ children: ReactNode; quiet?: boolean }, { err: string }> {
  state = { err: '' };
  static getDerivedStateFromError(e: any) { return { err: String(e?.message || e) }; }
  render() {
    if (!this.state.err) return this.props.children;
    if (this.props.quiet) return null;
    return <main className="page"><header className="lead"><div><h1>This page has a knot in it</h1><p>Your work is saved. Reload to carry on, or open another page.</p></div></header><p className="muted mono">{this.state.err}</p><p className="choose"><button className="btn weld" onClick={() => location.reload()}>Reload</button></p></main>;
  }
}
