import { useEffect, useRef, useState } from 'react';
import { tokens } from '../../core/engine.js';
import { Area, Icon, Modal, plural } from './bits';
import { cameWith, Lead } from './kit';
import { askAI, deleteSkill, go, say, saveSkill, useStore } from './store';
import type { Flow, Skill } from './types';
import { Weave } from './Weave';

const usedIn = (flows: Record<string, Flow>, id: string) => Object.values(flows).filter((f) => f.nodes.some((n) => n.skills?.includes(id)));
const needAI = (go: () => void) => (useStore.getState().ai.ready ? go() : useStore.setState({ sheet: 'connect' }));

export function Skills() {
  const { skills, flows, ai, picks } = useStore(), [ask, setAsk] = useState('');
  const list = Object.values(skills).sort((a, b) => +cameWith(a) - +cameWith(b) || a.name.localeCompare(b.name));
  const mine = list.filter((s) => !cameWith(s)), theirs = list.filter(cameWith);
  const pick = (id: string) => useStore.setState({ picks: picks.includes(id) ? picks.filter((x) => x !== id) : [...picks, id] });
  const draft = (task: 'skill' | 'skills') => needAI(() => askAI({ task, ask: ask.trim(), skill: null }));
  const card = (s: Skill) => {
    const u = usedIn(flows, s.id), at = picks.indexOf(s.id);
    return (
      <article key={s.id} className={`skillcard ${at >= 0 ? 'on' : ''}`}>
        <a href={`#/skill/${s.id}`} aria-label={`Edit ${s.name}`}><Weave text={s.body} color="--jade" height={34} cell={4} /><h2>{s.name}</h2><p>{s.about}</p></a>
        <footer><span>{u.length ? `In ${u.length === 1 ? u[0].name : plural(u.length, 'workflow')}` : 'Not in a workflow yet'}</span>
          <button className="pickit" aria-pressed={at >= 0} aria-label={`Pick ${s.name}`} onClick={() => pick(s.id)}>{at >= 0 ? <><b>{at + 1}</b>Picked</> : <><Icon name="plus" size={14} />Pick</>}</button></footer>
      </article>
    );
  };
  return (
    <main className="page">
      <Lead title="Skills" aside={<button className="btn weld large" onClick={() => go('/skill/new')}><Icon name="plus" />Write a skill</button>}>
        A skill is a short note that tells your agent how to do one kind of work your way. Write each one once, then use it in any workflow.</Lead>
      <section className="band describe tight">
        <h2>Let {ai.ready && ai.name ? ai.name : 'your AI'} write them</h2>
        <form onSubmit={(e) => { e.preventDefault(); if (ask.trim()) draft('skill'); }}>
          <Area value={ask} onChange={setAsk} rows={2} placeholder="How we ship a database change: plan it, write the migration, test it both ways, review it" aria-label="Describe a skill" />
          <div className="hero-row end">
            <button type="submit" className="btn" disabled={!ask.trim()}><Icon name="spark" size={16} />Draft one skill</button>
            <button type="button" className="btn weld" disabled={!ask.trim()} onClick={() => draft('skills')}><Icon name="spark" size={16} />Draft a set of six</button>
          </div>
        </form>
      </section>
      <h2 className="shelf-title">Yours</h2>
      {mine.length ? <section className="shelf skills">{mine.map(card)}</section> : <p className="empty">You have not made any yet. Write one, let AI draft some, or open one below and make it your own.</p>}
      {!!theirs.length && <><h2 className="shelf-title">Came with Taut</h2><section className="shelf skills">{theirs.map(card)}</section></>}
      {!!picks.length && <div className="panel pickbar" role="status"><span><b>{plural(picks.length, 'skill')}</b> picked, in this order: {picks.map((p) => skills[p]?.name).filter(Boolean).join(', ')}</span>
        <button className="btn quiet" onClick={() => useStore.setState({ picks: [] })}>Clear</button><button className="btn weld" onClick={() => go('/new')}>Stitch into a workflow<Icon name="go" size={16} /></button></div>}
    </main>
  );
}

const HELP: [string, string][] = [['Make it shorter', 'Say the same in half the words.'], ['Make it stricter', 'Make it firmer: turn soft advice into clear limits, and say what counts as done.'], ['Add an example', 'Add one short, concrete example of doing it well.'], ['Fit my project', 'Make it specific to the stack and commands of my project.']];
const START = { id: '', name: '', about: '', body: '' };

/** A page to write one skill: the text, help from an AI, and what the agent will read. */
export function SkillEditor() {
  const { skills, flows, ai, skillId } = useStore(), saved = skillId && skillId !== 'new' ? skills[skillId] : null;
  const [s, setS] = useState<Skill>(saved || START), [state, setState] = useState<'' | 'saving' | 'saved'>(''), [ask, setAsk] = useState(''), [gone, setGone] = useState(false), [into, setInto] = useState(false);
  const timer = useRef<any>(null), latest = useRef(s); latest.current = s;
  const u = saved ? usedIn(flows, saved.id) : [], fresh = !saved;
  // An AI version, or another page, can change the skill underneath.
  useEffect(() => { if (saved && (saved.id !== latest.current.id || (!timer.current && saved.body !== latest.current.body))) { clearTimeout(timer.current); setS(saved); } }, [saved]);
  useEffect(() => { if (skillId === 'new') setS(START); setState(''); }, [skillId]);
  // The last words typed before the window closes are saved too.
  useEffect(() => {
    const last = () => { const k = latest.current; if (timer.current && k.id && k.name.trim() && k.body.trim()) fetch('/api/skill', { method: 'PUT', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(k) }); };
    addEventListener('pagehide', last); return () => removeEventListener('pagehide', last);
  }, []);
  useEffect(() => () => { if (timer.current && latest.current.id && latest.current.name.trim() && latest.current.body.trim()) { clearTimeout(timer.current); saveSkill(latest.current); } }, []);
  const change = (p: Partial<Skill>) => {
    const next = { ...s, ...p }; setS(next);
    if (!next.id || !next.name.trim() || !next.body.trim()) return;
    setState('saving'); clearTimeout(timer.current);
    timer.current = setTimeout(async () => { timer.current = null; if (await saveSkill(latest.current)) setState('saved'); }, 500);
  };
  const make = async () => { const k = await saveSkill(s); if (k) { say(`Saved “${k.name}”.`); go(`/skill/${k.id}`); } };
  const help = (text: string) => needAI(() => askAI({ task: 'skill', ask: text, skill: s.body.trim() ? s : null }));
  const ready = !!s.name.trim() && !!s.body.trim();
  if (skillId && skillId !== 'new' && !saved) return <main className="page"><Lead title="This skill is gone">It may have been deleted. <a href="#/skills">See all skills</a></Lead></main>;
  return (
    <main className="editorpage">
      <nav className="shelfside" aria-label="Skills">
        <a className="back" href="#/skills"><Icon name="back" size={16} />All skills</a>
        <a href="#/skill/new" aria-current={fresh}><Icon name="plus" size={14} />New skill</a>
        {Object.values(skills).sort((a, b) => +cameWith(a) - +cameWith(b) || a.name.localeCompare(b.name)).map((k) => <a key={k.id} href={`#/skill/${k.id}`} aria-current={k.id === skillId}>{k.name}</a>)}
      </nav>
      <section className="sheet">
        <div className="sheet-top"><Weave text={s.body || 'new'} color="--jade" height={16} cell={4} /></div>
        <label className="field"><span>Name</span><input className="bigname" value={s.name} onChange={(e) => change({ name: e.target.value })} placeholder="Safe migrations" autoFocus={fresh} /></label>
        <label className="field"><span>What it is for</span><input value={s.about} onChange={(e) => change({ about: e.target.value })} placeholder="Changes the database without downtime." /><small>One line. You see it when you pick skills, and it shows next to the command.</small></label>
        <label className="field"><span>What the agent should do</span><Area className="body" value={s.body} onChange={(body) => change({ body })} rows={9} placeholder={'Write it the way you would tell a new teammate. For example:\n\nAdd the new column as optional first. Fill it in batches of 1,000. Only then make it required.\nNever rename a column in one step. Stop and ask if a table has more than a million rows.'} />
          <small className="num">{s.body.trim() ? `About ${tokens(s.body)} tokens each time it is used.` : 'Say what a good result looks like and what to avoid.'} Leave out what any good engineer does anyway.</small></label>
        <div className="sheet-end">
          {fresh ? <button className="btn weld large" disabled={!ready} onClick={make}>Save skill</button> : <span className="muted" role="status">{!ready ? 'Needs a name and some text' : state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : 'Changes save by themselves'}</span>}
          {!fresh && <button className="btn quiet" onClick={() => setGone(true)}><Icon name="trash" size={16} />Delete</button>}
        </div>
      </section>
      <aside className="aids">
        <section className="panel aid"><h2><Icon name="spark" />Get help from {ai.ready && ai.name ? ai.name : 'your AI'}</h2>
          {s.body.trim() ? <div className="chips">{HELP.map(([t, a]) => <button key={t} onClick={() => help(a)}>{t}</button>)}</div> : <p className="muted">Say what you want it to cover. You get two versions to choose from.</p>}
          <form onSubmit={(e) => { e.preventDefault(); if (ask.trim()) { help(ask.trim()); setAsk(''); } }}><Area value={ask} onChange={setAsk} rows={2} placeholder={s.body.trim() ? 'Or say what to change' : 'How we write database migrations safely'} aria-label="Ask for help with this skill" /><button className="btn weld" disabled={!ask.trim()}>{s.body.trim() ? 'Rewrite it' : 'Draft it'}</button></form>
        </section>
        {!fresh && <section className="panel aid"><h2><Icon name="step" />Use it</h2>
          <button className="btn weld" disabled={!ready} onClick={() => setInto(true)}>Stitch into a workflow</button>
          <button className="btn" disabled={!ready} onClick={() => go(`/install/skill/${s.id}`)}>Give it its own command</button>
          <p className="muted">{u.length ? <>Used in {u.map((f, i) => <span key={f.id}>{i ? ', ' : ''}<a href={`#/flow/${f.id}`}>{f.name}</a></span>)}. A change here reaches your editor the next time you press Update.</> : 'Not in a workflow yet.'}</p>
        </section>}
      </aside>
      {gone && saved && <Modal label="Delete skill" onClose={() => setGone(false)}><h2>Delete {saved.name}?</h2><p>{u.length ? `It is used in ${u.map((f) => f.name).join(', ')}. Those steps stay, but lose this know-how.` : 'It is not used in any workflow.'} This cannot be undone.</p><div className="choose"><button className="btn madder" onClick={() => { clearTimeout(timer.current); timer.current = null; deleteSkill(saved.id); go('/skills'); }}>Delete it</button><button className="btn quiet" onClick={() => setGone(false)}>Keep it</button></div></Modal>}
      {into && saved && <Modal label="Stitch into a workflow" onClose={() => setInto(false)}><h2>Where should “{saved.name}” go?</h2>
        <div className="list"><button onClick={() => { useStore.setState({ picks: [saved.id] }); go('/new'); }}><Icon name="plus" size={16} /><b>A new workflow</b></button>
          {Object.values(flows).map((f) => <button key={f.id} onClick={() => { useStore.setState({ tray: saved.id }); go(`/flow/${f.id}`); }}><Icon name="tidy" size={16} /><b>{f.name}</b><small>{f.about}</small></button>)}</div></Modal>}
    </main>
  );
}
