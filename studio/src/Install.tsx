import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flows as shipped } from '../../seed/flows.js';
import { Copy, Icon } from './bits';
import { Anatomy, callFor, DYE, okFlow } from './kit';
import { Cloth, ripple } from './Cloth';
import { draw, Ropes, type Look } from './rope';
import { go, installPack, removePack, slug, useStore } from './store';
import { cssVar, useTheme } from './theme';
import type { Flow } from './types';
import { Weave } from './Weave';

const STANDARD = 'taut';

/** The spool the threads come from, wound with one band per flow. */
function Spool({ name, bands }: { name: string; bands: string[] }) {
  return (
    <svg viewBox="0 0 220 250" className="spool" aria-hidden>
      <ellipse cx="110" cy="222" rx="86" ry="15" className="spool-wood low" /><path d="M24 209v13a86 15 0 0 0 172 0v-13" className="spool-wood" /><ellipse cx="110" cy="209" rx="86" ry="15" className="spool-wood top" />
      {Array.from({ length: 24 }, (_, i) => { const y = 200 - i * 6.6, w = 60 + Math.sin((i / 23) * Math.PI) * 13; return <path key={i} d={`M${110 - w} ${y}q${w} 17 ${w * 2} 0`} fill="none" strokeWidth="7.4" strokeLinecap="round" stroke={`var(${bands[Math.floor((i / 24) * bands.length)] || '--edge'})`} />; })}
      <path d="M24 37v9a86 15 0 0 0 172 0v-9" className="spool-wood" /><ellipse cx="110" cy="37" rx="86" ry="15" className="spool-wood top" /><ellipse cx="110" cy="36" rx="20" ry="4.500" className="spool-hole" />
      <g className="spool-tag"><rect x="28" y="106" width="164" height="42" rx="8" /><text x="110" y="134" textAnchor="middle" textLength={name.length > 13 ? 146 : undefined} lengthAdjust="spacingAndGlyphs">{name}</text></g>
    </svg>
  );
}

export function Install() {
  const { flows, skills, packs, targets, editors } = useStore(), theme = useTheme();
  const mine = Object.keys(packs).filter((p) => p !== STANDARD);
  const [, , one, two] = location.hash.split('/'), want = one !== 'skill' ? one : undefined, wantSkill = one === 'skill' && skills[two] ? two : undefined;
  const ends = !!((want && flows[want]) || wantSkill); // someone came here with one thing to install
  const [pack, setPack] = useState<string>(() => (ends ? mine.find((p) => (want ? packs[p].flows.includes(want) : packs[p].skills?.includes(wantSkill))) || mine[0] || '' : STANDARD));
  const fresh = !packs[pack] && pack !== STANDARD;
  const [suffix, setSuffix] = useState('mine');
  const standard = pack === STANDARD, name = fresh ? `taut-${suffix}` : pack;
  const [on, setOn] = useState<string[]>([]), [solo, setSolo] = useState<string[]>([]), [to, setTo] = useState<string[] | null>(null);
  const [state, setState] = useState<Record<string, string>>({}), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const typed = useRef<HTMLElement>(null), isIn = Object.values(state).some((x) => x === 'done');
  useEffect(() => { if (isIn) typed.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [isIn]);
  const landed = useRef(false); // a new plugin keeps what its first install said
  useEffect(() => { if (landed.current) { landed.current = false; return; } setOn([...new Set([...(packs[pack]?.flows || []), ...(want ? [want] : [])])].filter((id) => flows[id] && okFlow(flows[id]))); setSolo([...new Set([...(packs[pack]?.skills || []), ...(wantSkill ? [wantSkill] : [])])].filter((id) => skills[id])); setState({}); setErr(''); setTo(null); }, [pack]);

  const list: Flow[] = standard ? (shipped as any) : Object.values(flows);
  const inside = standard ? list.map((f) => f.id) : on, chosen = list.filter((f) => inside.includes(f.id));
  const has = packs[name]?.installed || {}, here = (id: string) => editors?.find((e) => e.id === id)?.here;
  const picked = to ?? targets.filter((t) => (Object.keys(has).length ? has[t.id] : here(t.id) && t.id === (targets.find((x) => here(x.id))?.id))).map((t) => t.id);
  const sent = picked.length ? picked : [];
  const alone = standard ? [] : Object.values(skills).filter((k) => solo.includes(k.id)), first = chosen[0]?.id || alone[0]?.id || 'fix', firstKind = chosen.length || !alone.length ? 'workflow' : 'skill';
  const checks = [...new Set(chosen.flatMap((f) => f.nodes.filter((n) => n.kind === 'check').map((n) => n.command)))];
  const clash = fresh && !!packs[name];

  const send = async () => {
    setBusy(true); setErr('');
    try {
      await installPack(name, inside, standard ? [] : solo, sent, (t, s) => { setState((x) => ({ ...x, [t]: s })); if (s === 'done') { const r = tiles.current[t]?.getBoundingClientRect(), b = stage.current!.getBoundingClientRect(); if (r) ripple(r.left - b.left + 20, r.top - b.top + r.height / 2, 1.3); } });
      if (fresh) { landed.current = true; setPack(name); }
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };

  /* threads from the spool to each editor */
  const stage = useRef<HTMLDivElement>(null), layer = useRef<HTMLCanvasElement>(null), spool = useRef<HTMLDivElement>(null), tiles = useRef<Record<string, HTMLElement | null>>({});
  const [ropes] = useState(() => new Ropes());
  const looks = useMemo(() => Object.fromEntries(targets.map((t) => [t.id, (state[t.id] === 'busy' ? 'sewing' : has[t.id] || state[t.id] === 'done' ? 'taut' : sent.includes(t.id) ? 'yarn' : 'chalk') as Look])), [targets, state, has, sent.join()]);
  const place = () => {
    const b = stage.current?.getBoundingClientRect(), s = spool.current?.getBoundingClientRect();
    if (!b || !s) return;
    targets.forEach((t, i) => {
      const r = tiles.current[t.id]?.getBoundingClientRect(); if (!r) return;
      const down = r.top > s.bottom; // narrow screens stack the editors under the spool
      ropes.put(t.id, { ax: s.left - b.left + s.width * (down ? 0.5 : 0.8), ay: s.top - b.top + s.height * (down ? 0.86 : 0.26 + i * 0.12), bx: r.left - b.left + 6, by: r.top - b.top + r.height / 2, back: false, lane: i, look: looks[t.id], color: cssVar(DYE[t.id]), width: 6, selected: false, dim: false });
    });
  };
  useLayoutEffect(place);
  useEffect(() => { const ro = new ResizeObserver(place); ro.observe(stage.current!); return () => ro.disconnect(); }, [looks]);
  useEffect(() => {
    const el = layer.current!, c = el.getContext('2d')!, ink = { shade: cssVar('--shade'), light: cssVar('--glow'), chalk: cssVar('--chalk'), needle: cssVar('--needle') };
    let raf = 0, moving = true;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const busy = ropes.step(); if (!busy && !ropes.awake && !moving) return;
      ropes.awake = false;
      const w = el.clientWidth, h = el.clientHeight, d = Math.min(2, devicePixelRatio || 1);
      if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d); }
      c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
      moving = draw(c, ropes, { x: 0, y: 0, zoom: 1 }, ink, now);
    };
    ropes.awake = true; raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [ropes, theme]);
  const boxes = () => { const b = stage.current?.getBoundingClientRect(); return b ? Object.values(tiles.current).filter(Boolean).map((e) => { const r = e!.getBoundingClientRect(); return [r.left - b.left + r.width / 2, r.top - b.top + r.height / 2, r.width / 2, r.height / 2]; }) : []; };

  const flip = (id: string) => setTo(sent.includes(id) ? sent.filter((x) => x !== id) : [...sent, id]);
  const update = Object.keys(has).length > 0;
  return (
    <main className="install" ref={stage}>
      <Cloth view={() => ({ x: 0, y: 0, zoom: 1 })} boxes={boxes} />
      <canvas ref={layer} className="threads" aria-hidden />
      <section className="panel packed">
        <h1>Put it in your editor</h1>
        <p className="muted">Everything you install together is a <b>plugin</b>. Its name comes first in every command.</p>
        <h2 className="part"><span className="bead">1</span>What goes in?</h2>
        <div className="chips" role="group" aria-label="Which plugin">
          <button aria-pressed={standard} onClick={() => setPack(STANDARD)}>Ready-made workflows</button>
          {mine.map((p) => <button key={p} aria-pressed={pack === p} onClick={() => setPack(p)}>{p}</button>)}
          <button aria-pressed={fresh} onClick={() => setPack('')}><Icon name="plus" size={14} />My own plugin</button>
        </div>
        {fresh && <label className="field"><span>Name your plugin</span><span className="prefixed"><b>taut-</b><input value={suffix} onChange={(e) => setSuffix(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 24))} onBlur={() => setSuffix(slug(suffix))} /></span>{clash && <small className="warn">You already have a {name}. Pick another name.</small>}</label>}
        <div className="rows">{standard
          ? list.map((f) => <div key={f.id} className="fixed"><Icon name="ok" size={16} /><b>{f.name}</b><small>{f.about}</small></div>)
          : list.map((f) => { const ok = okFlow(f); return <label key={f.id} className={ok ? '' : 'off'}><input type="checkbox" checked={on.includes(f.id)} disabled={!ok} onChange={() => setOn(on.includes(f.id) ? on.filter((x) => x !== f.id) : [...on, f.id])} /><b>{f.name}</b><small>{ok ? f.about : <>Not finished yet. <a href={`#/flow/${f.id}`}>Open it</a></>}</small></label>; })}</div>
        {!standard && !!Object.keys(skills).length && <details className="sees" open={!!solo.length}><summary>Skills with their own command <span className="num">{solo.length || 'none'}</span></summary><p className="muted">Workflows already carry the skills they use. Tick one here only if you also want to call it by itself.</p>
          <div className="rows">{Object.values(skills).map((k) => { const twice = inside.includes(k.id); return <label key={k.id} className={twice ? 'off' : ''}><input type="checkbox" checked={solo.includes(k.id)} disabled={twice} onChange={() => setSolo(solo.includes(k.id) ? solo.filter((x) => x !== k.id) : [...solo, k.id])} /><b>{k.name}</b></label>; })}</div></details>}
        {!!checks.length && <details className="sees"><summary>Commands it runs without asking <span className="num">{checks.length} {checks.length === 1 ? 'command' : 'commands'}</span></summary><pre>{checks.join('\n')}</pre></details>}
        {err && <p className="warn" role="alert">{err}</p>}
        <h2 className="part"><span className="bead">2</span>Pick your editors, then</h2>
        <button className="btn weld large" disabled={busy || !(inside.length || alone.length) || !sent.length || clash || !name.replace('taut-', '')} onClick={send}>
          {busy ? 'Installing…' : !sent.length ? 'Pick an editor' : `${update ? 'Update' : 'Install'} in ${sent.length === 1 ? targets.find((t) => t.id === sent[0])?.name : `${sent.length} editors`}`}</button>
        {sent[0] && <section className="youtype" ref={typed}><h2 className="part"><span className="bead">3</span>{sent.some((t) => has[t]) ? 'Now type this' : 'Then you type this'}</h2>
          <Anatomy call={targets.find((t) => t.id === sent[0])!.call} pack={name} what={first} kind={firstKind} task={first === 'fix' ? 'the login button does nothing' : first === 'orient' ? 'how does billing work?' : 'let people reset their password'} />
          {sent.some((t) => has[t]) && <div className="chips all">{[...chosen, ...alone].map((f) => <Copy key={f.id} text={callFor(targets.find((t) => t.id === sent[0])!.call, name, f.id)} />)}</div>}</section>}
      </section>
      <div className="spoolbox" ref={spool}><Spool name={name} bands={chosen.length ? chosen.map((_, i) => ['--sky', '--jade', '--weld', '--madder', '--ecru'][i % 5]) : ['--edge']} /></div>
      <section className="editors" aria-label="Editors">
        {targets.map((t) => {
          const s = state[t.id], done = has[t.id] || s === 'done', bad = s && s !== 'busy' && s !== 'done';
          return (
            <article key={t.id} ref={(e) => { tiles.current[t.id] = e; }} className={`panel editor ${sent.includes(t.id) ? 'on' : ''} ${done ? 'in' : ''}`}>
              <button className="editor-pick" role="checkbox" aria-checked={sent.includes(t.id)} disabled={busy || here(t.id) === false} onClick={() => flip(t.id)}>
                <Weave text={`${t.name} label`} color={DYE[t.id]} height={52} cell={4} />
                <b>{t.name}</b><small>{s === 'busy' ? 'Installing…' : done ? 'Installed' : editors === null ? 'Looking' : here(t.id) ? 'On this computer' : 'Not on this computer'}</small>
                <i className="tick">{sent.includes(t.id) && <Icon name="ok" size={16} />}</i>
              </button>
              {bad && <p className="warn">{s}</p>}
              {done && <div className="after"><kbd>{callFor(t.call, name, first)}</kbd><button className="btn quiet" onClick={() => go(`/guide/${t.id}`)}>How to use it</button><button className="btn quiet" onClick={() => { setState((x) => ({ ...x, [t.id]: '' })); removePack(name, t.id); }}>Remove</button></div>}
              {here(t.id) === false && !done && <a className="get" href={editors?.find((e) => e.id === t.id)?.get} target="_blank" rel="noreferrer">Get {t.name}</a>}
            </article>
          );
        })}
      </section>
    </main>
  );
}
