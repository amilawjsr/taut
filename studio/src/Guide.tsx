import { useEffect, useState } from 'react';
import { card, fold } from '../../core/engine.js';
import { flows as shipped } from '../../seed/flows.js';
import { skills as seedSkills } from '../../seed/skills.js';
import { Icon } from './bits';
import type { Flow } from './types';
import { Anatomy, callFor, DYE, Lead } from './kit';
import { Mini } from './Mini';
import { go, useStore } from './store';
import { layout } from '../../core/layout.js';
import { Weave } from './Weave';

interface Look { chat: boolean; key: string; open: string; missing: string; note?: string }
/** What differs from editor to editor, in the words each one uses. */
const HOW: Record<string, Look> = {
  claude: { chat: false, key: '/', open: 'Open a terminal in your project and run claude. The Claude desktop app’s Code tab works the same way.', missing: 'Run /reload-plugins, or start a new session. New plugins load when a session starts.' },
  codex: { chat: false, key: '$', open: 'Open your project in Codex, in the app or with codex in a terminal.', missing: 'Restart Codex. In a terminal, /skills lists everything it has found.', note: 'Codex uses a dollar sign for skills, not a slash.' },
  cursor: { chat: true, key: '/', open: 'Open your project in Cursor and start an Agent chat, or run cursor-agent in a terminal.', missing: 'Start a new chat. If it is still missing, restart Cursor.' },
  copilot: { chat: true, key: '/', open: 'In VS Code, open Copilot Chat and pick Agent. In a terminal, run copilot.', missing: 'In the terminal, run /skills reload. In VS Code, reload the window.' },
  grok: { chat: false, key: '/', open: 'Open a terminal in your project and run grok.', missing: 'Start a new session. In Grok, /skills lists everything it has found.' },
  antigravity: { chat: true, key: '/', open: 'Open your project in Antigravity and start a conversation.', missing: 'In the app, look under Plugins, then Skills. In its terminal version, run /skills reload.' },
};
const TASK = 'Parcels of exactly 20 kg are refused';

const SHOTS = [
  { t: 'Open your project', ms: 2600 }, { t: 'Type the command', ms: 3600 }, { t: 'Say what you need', ms: 3600 },
  { t: 'Watch it work', ms: 5200 }, { t: 'Answer when it asks', ms: 4200 },
];

function useTyped(text: string, run: boolean) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!run) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setN(text.length);
    setN(0); const t = setInterval(() => setN((x) => { if (x >= text.length) clearInterval(t); return x + 1; }), 55);
    return () => clearInterval(t);
  }, [text, run]);
  return run ? text.slice(0, n) : text;
}

const first = (() => {
  const flow: any = shipped[0], s: any = fold([{ e: 'start', run: 'k3f9', flow, t: 0 }]); s.seq = 1;
  return card(s, flow.nodes[1], { self: 'taut-run', library: Object.fromEntries(seedSkills.map((k) => [k.id, k])), mode: 'inline' }) as string;
})();

/** A drawing of the editor, not a recording: it shows what you type and what comes back. */
function Screen({ id, shot, pack }: { id: string; shot: number; pack: string }) {
  const h = HOW[id], t = useStore((s) => s.targets.find((x) => x.id === id)!), call = (f: string) => callFor(t.call, pack, f);
  const typedCall = useTyped(call('fix').slice(0, id === 'claude' ? pack.length + 2 : pack.length + 1), shot === 1), typedTask = useTyped(TASK, shot === 2), typedYes = useTyped('It happens for 20.0, not 20', shot === 4);
  const input = shot === 0 ? '' : shot === 1 ? typedCall : shot === 2 ? `${call('fix')} ${typedTask}` : shot === 4 ? typedYes : '';
  return (
    <div className={`screen ${h.chat ? 'chat' : 'term'}`} style={{ ['--c' as any]: `var(${DYE[id]})` }} role="img" aria-label={`Drawing of ${t.name}: ${SHOTS[shot].t}`}>
      <header><i /><i /><i /><span>{t.name}, in parcel</span></header>
      <div className="screen-body">
        {shot >= 3 && <p className="said">{call('fix')} {TASK}</p>}
        {shot === 3 && <><pre>{first.split('\n').slice(0, 5).join('\n')}</pre><p className="line l1">Wrote a test for a 20 kg parcel. It fails: “Too heavy”.</p><p className="line l2">The limit uses ≥ where it should use &gt;. Changed one line.</p><p className="line l3">“All tests” passed.</p></>}
        {shot === 4 && <><p className="ask"><Icon name="gate" size={17} />I could not make it fail in two attempts. What exact weight did you try?</p></>}
        {shot < 3 && <p className="hush">{shot === 0 ? h.open : ' '}</p>}
      </div>
      {shot === 1 && typedCall.length > 2 && <ul className="popup">{shipped.map((f, i) => <li key={f.id} className={i ? '' : 'on'}><b>{call(f.id)}</b><span>{f.about}</span></li>)}</ul>}
      <div className="prompt"><b>{h.chat ? '' : '›'}</b><span>{input || (h.chat ? <em>Ask anything</em> : '')}</span><u /></div>
    </div>
  );
}

const lay = (nodes: any[], edges: string[][]) => layout({ id: 'g', name: '', about: '', version: 1, nodes: nodes.map(([id, kind]) => ({ id, kind, title: '' })), edges: edges.map(([from, out, to], i) => ({ id: `t${i}`, from, out, to })) } as any, 9) as any as Flow;
const LINE = lay([['start', 'start'], ['a', 'step'], ['g', 'gate'], ['b', 'step'], ['c', 'check'], ['end', 'end']], [['start', 'go', 'a'], ['a', 'done', 'g'], ['g', 'approve', 'b'], ['b', 'done', 'c'], ['c', 'pass', 'end'], ['c', 'fail', 'b']]);

const WORDS: [string, string, string, string][] = [
  ['book', '--jade', 'Skill', 'A short note on how you like one kind of work done. “Plan first” is a skill.'],
  ['step', '--sky', 'Step', 'One piece of work in a workflow. A step uses one or more skills.'],
  ['check', '--jade', 'Check', 'A command that must pass, such as your tests. Taut runs it, so the agent cannot skip it.'],
  ['gate', '--weld', 'Gate', 'The agent stops, shows you something, and waits for your answer.'],
  ['tidy', '--sky', 'Workflow', 'Steps, checks and gates joined by a thread, from start to finish.'],
  ['plug', '--madder', 'Plugin', 'The bundle you install in an editor. It holds your workflows, and its name starts every command.'],
];
const DO: { t: string; to: string; go: string; how: string[] }[] = [
  { t: 'Connect your AI', to: '#/', go: 'Open Start', how: ['Pick the tool you already use, such as Claude Code or Codex.', 'If it says “Not set up yet”, click it and follow the lines it shows.', 'Taut uses it to draft skills and workflows. You can also write everything yourself.'] },
  { t: 'Make a few skills', to: '#/skills', go: 'Open Skills', how: ['Describe how you like something done and press “Draft a set of six”. Keep the good ones.', 'Or press “Write a skill” and type it the way you would tell a new teammate.', 'Open any skill to change it. Changes save by themselves.'] },
  { t: 'Stitch them into a workflow', to: '#/new', go: 'Stitch one', how: ['Click skills in the order the work should happen.', 'Keep “Wait for my OK” if you want to see the plan first. Keep “This must pass” to have your tests run.', 'Name it and press “Stitch it together”. It opens on the canvas, where you can change anything.'] },
  { t: 'Try it without spending anything', to: '#/flow/build/rehearse', go: 'Try one now', how: ['Open a workflow and choose “Try it”.', 'Press “Begin”, then play the agent’s part. You see every word it would be told.', 'No AI runs and nothing in your project changes.'] },
  { t: 'Put it in your editor', to: '#/install', go: 'Open Use it', how: ['Tick your workflow, name your plugin, pick your editors and press Install.', 'The page then shows the exact command to type in each one.', 'After you change something, press Update there to send the new version.'] },
];

export function Guide() {
  const { guide, targets, packs, editors } = useStore(), id = HOW[guide] ? guide : 'claude', h = HOW[id], t = targets.find((x) => x.id === id)!;
  const [shot, setShot] = useState(0), [play, setPlay] = useState(true);
  const pack = Object.keys(packs).find((p) => packs[p].installed?.[id]) || 'taut', inIt = !!packs[pack]?.installed?.[id];
  useEffect(() => { setShot(0); if (location.hash.split('/')[2]) document.querySelector('.ineditor')?.scrollIntoView({ block: 'start' }); }, [id]);
  useEffect(() => { if (!play) return; const x = setTimeout(() => setShot((shot + 1) % SHOTS.length), SHOTS[shot].ms); return () => clearTimeout(x); }, [shot, play, id]);
  const text = [h.open, <>Type <kbd>{h.key}</kbd> and the start of <b>{pack}</b>. Your workflows appear; pick one.{h.note && ` ${h.note}`}</>, 'Add the task in your own words and send it. The more exact, the better.', 'It gets one step at a time. Taut runs your tests itself, and only failures reach the agent.', 'At a gate it stops until you reply. Afterwards, open History on the workflow to see the path it took.'];
  return (
    <main className="guide">
      <Lead title="How Taut works">Coding agents are capable, but they skip steps and forget how you like things done. Taut lets you write that down once, and then makes the agent follow it.</Lead>
      <section className="idea"><Mini flow={LINE} height={190} /><ol className="marks"><li>Read and plan</li><li>You say yes</li><li>Write the code</li><li>Tests must pass</li></ol>
        <p>This is a workflow. The agent only sees the step it is on, so it cannot rush ahead. If the tests fail, the red thread takes it back to fix the problem.</p></section>
      <h2>Six words to know</h2>
      <dl className="words">{WORDS.map(([icon, c, t, d]) => <div key={t} style={{ ['--c' as any]: `var(${c})` }}><dt><Icon name={icon} size={22} />{t}</dt><dd>{d}</dd></div>)}</dl>
      <h2>Do it once, start to finish</h2>
      <ol className="doit">{DO.map((d) => <li key={d.t}><div><h3>{d.t}</h3><ul>{d.how.map((h) => <li key={h}>{h}</li>)}</ul></div><a className="btn" href={d.to}>{d.go}<Icon name="go" size={16} /></a></li>)}</ol>
      <h2 className="ineditor">Use it in {t.name}</h2>
      <Anatomy call={t.call} pack={pack} what="fix" task={TASK} />
      <nav className="who" aria-label="Editor">{targets.map((x) => <a key={x.id} href={`#/guide/${x.id}`} aria-current={x.id === id}><Weave text={`${x.name} label`} color={DYE[x.id]} height={14} cell={4} />{x.name}</a>)}</nav>
      {!inIt && <p className="hint">{editors?.find((e) => e.id === id)?.here === false ? `${t.name} is not on this computer yet.` : `Taut is not in ${t.name} yet.`} <button className="btn weld" onClick={() => go('/install')}>Install it</button></p>}
      <div className="walk">
        <Screen id={id} shot={shot} pack={pack} />
        <ol>{SHOTS.map((s, i) => <li key={s.t} className={i === shot ? 'on' : ''}><button onClick={() => { setShot(i); setPlay(false); }}><b>{s.t}</b></button><p>{text[i]}</p></li>)}
          <li className="end"><button className="btn quiet" onClick={() => setPlay(!play)}><Icon name={play ? 'pause' : 'play'} size={15} />{play ? 'Pause' : 'Play'}</button></li></ol>
      </div>
      <section className="lost"><h2>If it does not show up</h2><p>{h.missing}</p></section>
      <section className="lost"><h2>The ready-made workflows</h2><dl>{shipped.map((f) => <div key={f.id}><dt><kbd>{callFor(t.call, 'taut', f.id)}</kbd></dt><dd>{f.about}</dd></div>)}</dl><p className="muted">Your own plugin uses its name instead: <kbd>{callFor(t.call, 'taut-mine', 'fix')}</kbd></p></section>
    </main>
  );
}
