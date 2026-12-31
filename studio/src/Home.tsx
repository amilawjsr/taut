import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ago, Area, Icon, Modal } from './bits';
import { cameWith, cameWithFlow } from './kit';
import { Minds } from './Minds';
import { Mini } from './Mini';
import { askAI, call, go, setRepo, useStore } from './store';
import { cssVar, useTheme } from './theme';
import type { Flow } from './types';
import { Weave } from './Weave';
import { layout } from '../../core/layout.js';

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

/** The picture in step 3: the skills from step 2, joined up. */
const SAMPLE = layout({ id: 'x', name: 'x', about: '', version: 1, nodes: [{ id: 'start', kind: 'start', title: '' }, { id: 'a', kind: 'step', title: '' }, { id: 'g', kind: 'gate', title: '' }, { id: 'b', kind: 'step', title: '' }, { id: 'c', kind: 'check', title: '' }, { id: 'end', kind: 'end', title: '' }], edges: [['start', 'go', 'a'], ['a', 'done', 'g'], ['g', 'approve', 'b'], ['b', 'done', 'c'], ['c', 'pass', 'end']].map(([from, out, to], i) => ({ id: `t${i}`, from, out, to })) } as any) as any as Flow;

function Stage({ n, title, done, now, children, picture, action }: { n: number; title: string; done: boolean; now: boolean; children: ReactNode; picture: ReactNode; action: ReactNode }) {
  return (
    <li className={`stage ${done ? 'done' : ''} ${now ? 'now' : ''}`} aria-current={now ? 'step' : undefined}>
      <div className="stage-top"><span className="bead">{done ? <Icon name="ok" size={18} /> : n}</span>{now && <em>Start here</em>}</div>
      <div className="stage-pic" aria-hidden>{picture}</div>
      <h2>{title}</h2><p>{children}</p>{action}
    </li>
  );
}

export function Home() {
  const { flows, skills, runs, ai, repo, packs, targets, editors } = useStore();
  const [goal, setGoal] = useState(''), [where, setWhere] = useState(false), minds = useRef<HTMLElement>(null);
  const mySkills = Object.values(skills).filter((s) => !cameWith(s)), myFlows = Object.values(flows).filter((f) => !cameWithFlow(f));
  const inside = targets.filter((t) => Object.values(packs).some((p: any) => p.installed?.[t.id])).map((t) => t.name);
  const did = [ai.ready && ai.picked, mySkills.length > 0, myFlows.length > 0, inside.length > 0], now = editors ? did.indexOf(false) : -1; // wait to know before pointing anywhere
  const call0 = targets[0]?.call || '/{pack}:{flow}', last = runs.filter((r) => !r.sample)[0];
  const start = () => goal.trim() && (!ai.ready ? useStore.setState({ sheet: 'connect' }) : askAI({ task: 'flows', ask: goal.trim() }));
  return (
    <main className="home">
      <section className="hero"><Strings />
        <div className="hero-in">
          <h1>Teach your coding agent how you work</h1>
          <p>Write short skills. Stitch them into a workflow. Then run the whole thing in Claude Code, Codex or Cursor with one command.</p>
        </div>
      </section>
      <ol className="path" aria-label="How it works">
        <Stage n={1} title="Connect your AI" done={did[0]} now={now === 0}
          picture={<div className="pic-minds">{['--madder', '--jade', '--ecru', '--weld'].map((c, i) => <Weave key={c} text={`mind ${i}`} color={c} height={58} cell={4} />)}</div>}
          action={<button className={now === 0 ? 'btn weld' : 'btn'} onClick={() => (now === 0 ? minds.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) : useStore.setState({ sheet: 'connect' }))}>{did[0] ? `${ai.name} is connected` : editors ? 'Choose one below' : 'Looking for your AI'}</button>}>
          It writes the first draft for you. Taut uses the plan you already pay for, with no API key.</Stage>
        <Stage n={2} title="Make skills" done={did[1]} now={now === 1}
          picture={<div className="pic-skills">{['Plan first', 'Write the code', 'Cold read'].map((t, i) => <span key={t} style={{ ['--i' as any]: i }}><Weave text={t} color="--jade" height={14} cell={3} />{t}</span>)}</div>}
          action={<button className={now === 1 ? 'btn weld' : 'btn'} onClick={() => go('/skills')}>{mySkills.length ? `Open your skills` : 'Make a skill'}</button>}>
          A skill is a short note on how you like one thing done, such as planning, testing or reviewing.</Stage>
        <Stage n={3} title="Stitch a workflow" done={did[2]} now={now === 2}
          picture={<Mini flow={SAMPLE} height={92} />}
          action={<button className={now === 2 ? 'btn weld' : 'btn'} onClick={() => go(myFlows.length ? '/flows' : '/new')}>{myFlows.length ? 'Open your workflows' : 'Stitch one'}</button>}>
          Put skills in order. Add a test that must pass, or a point where the agent waits for you.</Stage>
        <Stage n={4} title="Use it in your editor" done={did[3]} now={now === 3}
          picture={<div className="pic-type"><b>›</b> {call0.replace('{pack}', 'taut-mine').replace('{flow}', 'fix')}<u /></div>}
          action={<button className={now === 3 ? 'btn weld' : 'btn'} onClick={() => go('/install')}>{inside.length ? 'Installed. Manage it' : 'Put it in my editor'}</button>}>
          One click installs it. Then type one command and say what you want done.</Stage>
      </ol>

      {now === 0 && <section className="band" ref={minds}><h2>Which AI should help you?</h2><p>Pick a tool you already use. You can change it later.{editors && !editors.some((e) => e.designs && e.cli && e.signedIn !== false) && ' None is ready on this computer yet, so choose one and follow its steps.'}</p><Minds /></section>}

      <section className="band describe">
        <h2>In a hurry? Describe the job</h2>
        <p>{ai.ready && ai.name ? ai.name : 'Your AI'} writes the skills and stitches the workflow. You check it before anything is used.</p>
        <form onSubmit={(e) => { e.preventDefault(); start(); }}>
          <Area value={goal} onChange={setGoal} rows={2} placeholder="Upgrade a dependency and prove nothing broke" aria-label="Describe the job" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); start(); } }} />
          <div className="hero-row">
            <button type="button" className="btn quiet" onClick={() => setWhere(true)} title="Taut reads its manifest files so workflows use your real commands"><Icon name="folder" size={16} />{repo ? `For ${repo.name}` : 'Choose a project (optional)'}</button>
            <button className="btn weld large" disabled={!goal.trim()}><Icon name="spark" />Build it for me</button>
          </div>
        </form>
        <p className="or">Or skip all of this: <a href="#/install">install four ready-made workflows</a> and try one now. New to this? <a href="#/guide">Read the guide</a>.</p>
      </section>

      {last && <section className="band"><h2>Last run</h2><a className="lastrun" href={`#/flow/${last.flow.id}/runs`} onClick={() => useStore.setState({ runId: last.id })}><b>{last.task || last.flow.name}</b><small>{last.flow.name}, {last.status === 'running' ? 'running now' : ago(last.startedAt)}</small></a></section>}
      {where && <Project onClose={() => setWhere(false)} />}
    </main>
  );
}

export function Project({ onClose }: { onClose: () => void }) {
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
