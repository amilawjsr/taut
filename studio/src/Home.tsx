import { useEffect, useRef, useState } from 'react';
import { estimate, fmt, tokens } from '../../core/engine.js';
import { worked } from '../../core/insights.js';
import { ago, Area, Icon, Modal, plural } from './bits';
import { useLib } from './Inspector';
import { Mini } from './Mini';
import { askAI, call, createFlow, deleteFlow, deleteSkill, go, saveSkill, setRepo, useStore } from './store';
import { cssVar, useTheme } from './theme';
import type { Skill } from './types';
import { Weave } from './Weave';

/** A wall of warp threads. Run the pointer across and they ring like strings. */
function Strings() {
  const ref = useRef<HTMLCanvasElement>(null), theme = useTheme();
  useEffect(() => {
    const el = ref.current!, c = el.getContext('2d')!, box = el.parentElement!;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // A stripe order, like a warping plan: repeats, with accents.
    const plan = 'eeeesseeejjeeessssssweeeemmmeeesseejjjjeewweeesss';
    const dye: Record<string, string> = { e: cssVar('--string'), s: cssVar('--sky'), j: cssVar('--jade'), w: cssVar('--weld'), m: cssVar('--madder') };
    const GAP = 13; let W = 0, H = 0, raf = 0, last = -1, amp = new Float32Array(0), y0 = new Float32Array(0), t0 = new Float32Array(0), on = true;
    const size = () => { W = box.clientWidth; H = box.clientHeight; const d = Math.min(2, devicePixelRatio || 1); el.width = W * d; el.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); const n = Math.ceil(W / GAP) + 1; amp = new Float32Array(n); y0 = new Float32Array(n).fill(0.5); t0 = new Float32Array(n); on = true; };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!on) return;
      on = false; c.clearRect(0, 0, W, H); c.lineWidth = 1.7;
      for (let i = 0; i < amp.length; i++) {
        const age = (now - t0[i]) / 1000, a = amp[i] * Math.exp(-age * 2.3), x = i * GAP + 6;
        const k = plan[i % plan.length]; c.strokeStyle = dye[k]; c.globalAlpha = (k === 'e' ? 0.26 : 0.55) + Math.min(0.45, Math.abs(a) / 14);
        c.beginPath(); c.moveTo(x, 0);
        if (Math.abs(a) > 0.12) { on = true; const dx = a * Math.cos(age * (30 + (i % 7) * 2.2)), y = y0[i] * H; c.quadraticCurveTo(x + dx * 1.6, y, x, H); } else c.lineTo(x, H);
        c.stroke();
      }
      c.globalAlpha = 1;
    };
    const move = (e: PointerEvent) => {
      const b = el.getBoundingClientRect(), x = e.clientX - b.left, y = (e.clientY - b.top) / b.height;
      if (last >= 0 && y > 0 && y < 1) { const a = Math.min(last, x), z = Math.max(last, x), v = Math.min(15, 3 + (z - a) * 0.5) * Math.sign(x - last || 1); for (let i = Math.max(0, Math.ceil((a - 6) / GAP)); i * GAP + 6 <= z && i < amp.length; i++) { amp[i] = v; y0[i] = y; t0[i] = performance.now(); on = true; } }
      last = x;
    };
    size(); const ro = new ResizeObserver(size); ro.observe(box);
    if (!calm) { box.addEventListener('pointermove', move); const n = performance.now(); for (let i = 0; i < amp.length; i++) { amp[i] = 12; y0[i] = 0.4; t0[i] = n + i * 7; } }
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); box.removeEventListener('pointermove', move); };
  }, [theme]);
  return <canvas ref={ref} className="strings" aria-hidden />;
}

const IDEAS = ['Upgrade a dependency and prove nothing broke', 'Turn a bug report into a tested fix', 'Add an endpoint, with tests and a review', 'Find and remove dead code safely'];

export function Home() {
  const { flows, runs, page, ai, repo, packs, targets } = useStore();
  const inside = targets.filter((t) => Object.values(packs).some((p: any) => p.installed?.[t.id])).map((t) => t.name);
  const lib = useLib();
  const [goal, setGoal] = useState(''), [where, setWhere] = useState(false), [gone, setGone] = useState<string | null>(null);
  const start = () => goal.trim() && (!ai.ready ? useStore.setState({ sheet: 'connect' }) : askAI({ task: 'flows', ask: goal.trim() }));
  return (
    <main className="home">
      <section className="hero"><Strings />
        <div className="hero-in">
          <h1>What should your agent do well?</h1>
          <form onSubmit={(e) => { e.preventDefault(); start(); }}>
            <Area value={goal} onChange={setGoal} rows={2} autoFocus placeholder={IDEAS[0]} aria-label="Your goal" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); start(); } }} />
            <div className="hero-row">
              <button type="button" className="btn quiet" onClick={() => setWhere(true)} title="Taut reads its manifest files so flows use your real commands"><Icon name="folder" size={16} />{repo ? repo.name : 'Choose a project'}</button>
              <button className="btn weld large" disabled={!goal.trim()}><Icon name="spark" />Design it</button>
            </div>
          </form>
          <div className="ideas">{IDEAS.map((i) => <button key={i} onClick={() => setGoal(i)}>{i}</button>)}</div>
        </div>
      </section>
      <div className="setup">
        <button onClick={() => useStore.setState({ sheet: 'connect' })}><Icon name="spark" size={22} /><span><b>{ai.ready ? (ai.name ? `Designing with ${ai.name}` : 'Looking for your AI') : 'Connect an AI'}</b><small>{ai.ready ? 'On the account you already have' : 'Claude Code, Codex, Cursor or Copilot. No API key.'}</small></span></button>
        <button onClick={() => go('/install')}><Icon name="plug" size={22} /><span><b>{inside.length ? `Installed in ${inside.length > 2 ? `${inside.length} editors` : inside.join(' and ')}` : 'Install Taut in your editor'}</b><small>{inside.length ? 'Add another, or make your own version' : 'Four ready-made flows, one click'}</small></span></button>
        <button onClick={() => go('/guide')}><Icon name="book" size={22} /><span><b>See how to use it</b><small>A short walk-through for each editor</small></span></button>
      </div>
      <h2 className="shelf-title">{page === 'skills' ? 'Skills' : 'Your flows'}</h2>
      {page === 'skills' ? <Skills /> : (
        <section className="shelf">
          {Object.values(flows).map((f) => {
            const mine = runs.filter((r) => r.flow.id === f.id && !r.sample), live = mine.find((r) => r.status === 'running'), e = estimate(f, lib);
            const n = f.nodes.filter((x) => x.kind !== 'start' && x.kind !== 'end').length;
            return (
              <article key={f.id} className="flowcard">
                <a href={`#/flow/${f.id}`} aria-label={`Open ${f.name}`}><Mini flow={f} /><h2>{f.name}</h2></a>
                <p>{f.about || 'No description yet.'}</p>
                <footer className="num">{plural(n, 'step')}, ≈{fmt(e.instructions)} tokens
                  {live ? <button className="livepill" onClick={() => go(`/flow/${f.id}/runs`)}>live now</button> : mine[0] ? <span title="Work tokens in the last run">last run {mine[0].source ? fmt(worked(mine[0].total)) : ago(mine[0].startedAt)}</span> : null}
                  <button className="icon" style={{ marginLeft: 'auto' }} aria-label={`Duplicate ${f.name}`} title="Duplicate" onClick={() => createFlow({ ...f, name: `${f.name} copy` })}><Icon name="twin" size={16} /></button>
                  <button className="icon" aria-label={`Delete ${f.name}`} onClick={() => setGone(f.id)}><Icon name="trash" size={16} /></button>
                </footer>
              </article>
            );
          })}
          <button className="flowcard blank" onClick={() => createFlow()}><Icon name="plus" size={28} />Start from an empty canvas</button>
        </section>
      )}
      {where && <Project onClose={() => setWhere(false)} />}
      {gone && flows[gone] && <Modal label="Delete flow" onClose={() => setGone(null)}><h2>Delete {flows[gone].name}?</h2><p>This removes the flow from the studio for good. Plugins you already published keep their copy.</p><div className="choose"><button className="btn madder" onClick={() => { deleteFlow(gone); setGone(null); }}>Delete it</button><button className="btn quiet" onClick={() => setGone(null)}>Keep it</button></div></Modal>}
    </main>
  );
}

function Project({ onClose }: { onClose: () => void }) {
  const repo = useStore((s) => s.repo), [dir, setDir] = useState(repo?.dir || ''), [err, setErr] = useState('');
  return (
    <Modal label="Choose a project" onClose={onClose}>
      <h2>Which project is this for?</h2>
      <p>Taut looks at files such as package.json to learn your test and lint commands. It does not read your code.</p>
      <form onSubmit={(e) => { e.preventDefault(); setRepo(dir).then(onClose, (x) => setErr(x.message)); }}>
        <button type="button" className="btn" onClick={() => call('POST', '/api/pick', {}).then((r) => r.dir && setDir(r.dir), (x) => setErr(x.message))}><Icon name="folder" size={16} />Browse</button>
        <label className="field"><span>Or type its full path</span><input className="mono" value={dir} onChange={(e) => setDir(e.target.value)} placeholder="/Users/you/code/shop" autoFocus /></label>
        {err && <p className="warn">{err}</p>}
        {repo && <p className="muted">{repo.stack.join(', ')}. Found: {repo.commands.join(', ') || 'no commands'}.</p>}
        <div className="choose"><button className="btn weld">Use this project</button>{repo && <button type="button" className="btn quiet" onClick={() => setRepo('').then(onClose)}>No project</button>}</div>
      </form>
    </Modal>
  );
}

function Skills() {
  const { skills, flows, ai } = useStore();
  const [open, setOpen] = useState<Skill | null>(null), [ask, setAsk] = useState('');
  const uses = (id: string) => Object.values(flows).filter((f) => f.nodes.some((n) => n.skills?.includes(id))).map((f) => f.name);
  return <>
    <form className="skillask" onSubmit={(e) => { e.preventDefault(); if (ask.trim()) askAI({ task: 'skill', ask, skill: null }); }}>
      <input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Describe know-how worth reusing: how you write migrations, how you name things" aria-label="Describe a skill" />
      <button className="btn weld" disabled={!ai.ready || !ask.trim()}><Icon name="spark" size={16} />Draft it</button>
      <button type="button" className="btn quiet" onClick={() => setOpen({ id: '', name: '', about: '', body: '' })}>Write it myself</button>
    </form>
    <section className="shelf skills">
      {Object.values(skills).map((s) => { const u = uses(s.id); return (
        <button key={s.id} className="skillcard" onClick={() => setOpen(s)}><Weave text={s.body} color="--jade" height={44} cell={4} /><h2>{s.name}</h2><p>{s.about}</p><footer className="num">≈{tokens(s.body)} tokens{u.length ? `, used in ${u.join(', ')}` : ''}</footer></button>
      ); })}
    </section>
    {open && <Modal label="Skill" onClose={() => setOpen(null)}>
      <div className="modal-top"><h2>{open.id ? 'Edit skill' : 'New skill'}</h2><button className="icon" aria-label="Close" onClick={() => setOpen(null)}><Icon name="close" /></button></div>
      <label className="field"><span>Name</span><input value={open.name} onChange={(e) => setOpen({ ...open, name: e.target.value })} /></label>
      <label className="field"><span>What it is for</span><input value={open.about} onChange={(e) => setOpen({ ...open, about: e.target.value })} /></label>
      <label className="field"><span>What the agent is told</span><Area value={open.body} onChange={(body) => setOpen({ ...open, body })} rows={5} /><small className="num">≈{tokens(open.body)} tokens. Within a run it is sent once, however many steps use it.</small></label>
      <div className="choose">
        <button className="btn weld" disabled={!open.name.trim() || !open.body.trim()} onClick={() => saveSkill(open).then(() => setOpen(null))}>Save</button>
        {open.id && ai.ready && <button className="btn" onClick={() => { askAI({ task: 'skill', ask: '', skill: open }); setOpen(null); }}><Icon name="spark" size={15} />Improve it</button>}
        {open.id && !uses(open.id).length && <button className="btn quiet" onClick={() => { deleteSkill(open.id); setOpen(null); }}>Delete</button>}
      </div>
    </Modal>}
  </>;
}
