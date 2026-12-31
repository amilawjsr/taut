import { useState } from 'react';
import { ago, Area, Icon, Modal, plural } from './bits';
import { cameWithFlow, Lead, okFlow } from './kit';
import { Mini } from './Mini';
import { askAI, createFlow, deleteFlow, go, stitched, useStore } from './store';
import type { Flow } from './types';

export function Workflows() {
  const { flows, runs } = useStore(), [gone, setGone] = useState<string | null>(null);
  const all = Object.values(flows), mine = all.filter((f) => !cameWithFlow(f)), theirs = all.filter(cameWithFlow);
  const card = (f: Flow) => {
    const ran = runs.filter((r) => r.flow.id === f.id && !r.sample), live = ran.find((r) => r.status === 'running'), n = f.nodes.filter((x) => x.kind !== 'start' && x.kind !== 'end').length;
    return (
      <article key={f.id} className="flowcard">
        <a href={`#/flow/${f.id}`} aria-label={`Open ${f.name}`}><Mini flow={f} /><h2>{f.name}</h2></a><p>{f.about || 'No description yet.'}</p>
        <footer className="num">{plural(n, 'step')}{live ? <button className="livepill" onClick={() => go(`/flow/${f.id}/runs`)}>live now</button> : ran[0] && <span>ran {ago(ran[0].startedAt)}</span>}<span className="grow" />
          <button className="btn quiet" onClick={() => go(okFlow(f) ? `/install/${f.id}` : `/flow/${f.id}`)}>{okFlow(f) ? 'Use it' : 'Finish it'}</button>
          <button className="icon" aria-label={`Duplicate ${f.name}`} title="Duplicate" onClick={() => createFlow({ ...f, name: `${f.name} copy` })}><Icon name="twin" size={16} /></button>
          <button className="icon" aria-label={`Delete ${f.name}`} title="Delete" onClick={() => setGone(f.id)}><Icon name="trash" size={16} /></button></footer>
      </article>
    );
  };
  return (
    <main className="page">
      <Lead title="Workflows" aside={<button className="btn weld large" onClick={() => go('/new')}><Icon name="plus" />New workflow</button>}>
        A workflow is your skills in order. The agent does one step at a time, and Taut makes sure it does not skip any.</Lead>
      <h2 className="shelf-title">Yours</h2>
      <section className="shelf">{mine.map(card)}<button className="flowcard blank" onClick={() => go('/new')}><Icon name="plus" size={28} />{mine.length ? 'New workflow' : 'Stitch your first workflow'}</button></section>
      {!!theirs.length && <><h2 className="shelf-title">Came with Taut</h2><section className="shelf">{theirs.map(card)}</section></>}
      {gone && flows[gone] && <Modal label="Delete workflow" onClose={() => setGone(null)}><h2>Delete {flows[gone].name}?</h2><p>This removes it from Taut for good. Your skills stay, and editors where you installed it keep their copy until you update or remove it.</p><div className="choose"><button className="btn madder" onClick={() => { deleteFlow(gone); setGone(null); }}>Delete it</button><button className="btn quiet" onClick={() => setGone(null)}>Keep it</button></div></Modal>}
    </main>
  );
}

/** Make a workflow: pick skills, put them in order, name it. */
export function NewWorkflow() {
  const { skills, picks, ai, repo } = useStore();
  const [name, setName] = useState(''), [about, setAbout] = useState(''), [ask, setAsk] = useState(true), [test, setTest] = useState(true);
  const [command, setCommand] = useState(repo?.commands.find((c) => /test/.test(c)) || 'npm test'), [q, setQ] = useState('');
  const set = (p: string[]) => useStore.setState({ picks: p }), chosen = picks.map((p) => skills[p]).filter(Boolean);
  const move = (i: number, d: number) => { const p = chosen.map((s) => s.id); [p[i], p[i + d]] = [p[i + d], p[i]]; set(p); };
  const list = Object.values(skills).filter((s) => !picks.includes(s.id) && `${s.name} ${s.about}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  const make = async () => { await createFlow(stitched(name, about, chosen, { ask, command: test ? command : '' })); set([]); };
  const arrange = () => (ai.ready ? askAI({ task: 'flows', ask: about.trim() || name.trim(), use: chosen.map((s) => s.id) }) : useStore.setState({ sheet: 'connect' }));
  return (
    <main className="page">
      <Lead title="New workflow" aside={<button className="btn" onClick={() => createFlow()}>Start from an empty canvas</button>}>Pick skills. They line up in the order the agent will follow.</Lead>
      <div className="stitch">
        <section className="stitch-from"><h2><span className="bead">1</span>Pick skills</h2>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a skill" aria-label="Find a skill" />
          <div className="list">{list.map((s) => <button key={s.id} aria-label={`Add ${s.name}`} onClick={() => set([...picks, s.id])}><Icon name="plus" size={16} /><b>{s.name}</b><small>{s.about}</small></button>)}
            {!list.length && <p className="muted">{q ? 'Nothing matches.' : 'Every skill is in.'}</p>}</div>
          <a className="btn quiet" href="#/skill/new"><Icon name="plus" size={15} />Write a new skill</a></section>
        <section className="stitch-line"><h2><span className="bead">2</span>Put them in order</h2>
          <ol className="chain">
            <li className="cap-start">You type the command and your task</li>
            {!chosen.length && <li className="slot">Pick a skill to begin</li>}
            {chosen.flatMap((s, i) => [
              <li key={s.id} className="link"><b>{s.name}</b><small>{s.about}</small><span className="moves">
                <button className="icon" aria-label={`Move ${s.name} up`} disabled={!i} onClick={() => move(i, -1)}><Icon name="up" size={16} /></button>
                <button className="icon" aria-label={`Move ${s.name} down`} disabled={i === chosen.length - 1} onClick={() => move(i, 1)}><Icon name="down" size={16} /></button>
                <button className="icon" aria-label={`Take out ${s.name}`} onClick={() => set(picks.filter((x) => x !== s.id))}><Icon name="close" size={15} /></button></span></li>,
              ...(i === 0 ? [<li key="ask" className={`link gate ${ask ? '' : 'off'}`}><label><input type="checkbox" checked={ask} onChange={(e) => setAsk(e.target.checked)} /><b>Wait for my OK</b></label><small>The agent shows you what it found or plans, and stops until you answer.</small></li>] : []),
            ])}
            {!!chosen.length && <li className={`link check ${test ? '' : 'off'}`}><label><input type="checkbox" checked={test} onChange={(e) => setTest(e.target.checked)} /><b>This must pass</b></label>
              {test && <input className="mono" value={command} onChange={(e) => setCommand(e.target.value)} aria-label="Command that must pass" />}<small>Taut runs it. If it fails, the agent goes back and fixes the problem.</small></li>}
            <li className="cap-end">The agent reports back</li>
          </ol></section>
        <section className="stitch-name"><h2><span className="bead">3</span>Name it</h2>
          <label className="field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ship a feature" /><small>It becomes the command, so keep it short.</small></label>
          <label className="field"><span>What is it for?</span><Area value={about} onChange={setAbout} rows={2} placeholder="Adds a feature with a plan, tests and a review." /></label>
          <button className="btn weld large" disabled={!chosen.length || !name.trim() || (test && !command.trim())} onClick={make}>Stitch it together</button>
          <button className="btn" disabled={!chosen.length || !(about.trim() || name.trim())} onClick={arrange}><Icon name="spark" size={16} />Let {ai.ready && ai.name ? ai.name : 'AI'} arrange it</button>
          <small>Both open on the canvas, where you can change anything.</small></section>
      </div>
    </main>
  );
}
