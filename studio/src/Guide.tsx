import { useEffect, useState } from 'react';
import { card, fold } from '../../core/engine.js';
import { flows as shipped } from '../../seed/flows.js';
import { skills as seedSkills } from '../../seed/skills.js';
import { Icon } from './bits';
import { callFor, DYE } from './Install';
import { go, useStore } from './store';
import { Weave } from './Weave';

interface Look { chat: boolean; key: string; open: string; missing: string; note?: string }
/** What differs from editor to editor, in the words each one uses. */
const HOW: Record<string, Look> = {
  claude: { chat: false, key: '/', open: 'Open a terminal in your project and run claude. The Claude desktop app’s Code tab works the same way.', missing: 'Run /reload-plugins, or start a new session. New plugins load when a session starts.' },
  codex: { chat: false, key: '$', open: 'Open your project in Codex, in the app or with codex in a terminal.', missing: 'Restart Codex. In a terminal, /skills lists everything it has found.', note: 'Codex uses a dollar sign for skills, not a slash.' },
  cursor: { chat: true, key: '/', open: 'Open your project in Cursor and start an Agent chat, or run cursor-agent in a terminal.', missing: 'Start a new chat. If it is still missing, restart Cursor.' },
  copilot: { chat: true, key: '/', open: 'In VS Code, open Copilot Chat and pick Agent. In a terminal, run copilot.', missing: 'In the terminal, run /skills reload. In VS Code, reload the window.' },
  antigravity: { chat: true, key: '/', open: 'Open your project in Antigravity and start a conversation.', missing: 'In the app, look under Plugins, then Skills. In its terminal version, run /skills reload.' },
};
const TASK = 'Parcels of exactly 20 kg are refused';

const SHOTS = [
  { t: 'Open your project', ms: 2600 }, { t: 'Call a flow', ms: 3600 }, { t: 'Say what you need', ms: 3600 },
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

export function Guide() {
  const { guide, targets, packs, editors } = useStore(), id = HOW[guide] ? guide : 'claude', h = HOW[id], t = targets.find((x) => x.id === id)!;
  const [shot, setShot] = useState(0), [play, setPlay] = useState(true);
  const pack = Object.keys(packs).find((p) => packs[p].installed?.[id]) || 'taut', inIt = !!packs[pack]?.installed?.[id];
  useEffect(() => setShot(0), [id]);
  useEffect(() => { if (!play) return; const x = setTimeout(() => setShot((shot + 1) % SHOTS.length), SHOTS[shot].ms); return () => clearTimeout(x); }, [shot, play, id]);
  const text = [h.open, <>Type <kbd>{h.key}</kbd> and the start of <b>{pack}</b>. Your flows appear; pick one.{h.note && ` ${h.note}`}</>, 'Add the task in your own words and send it. The more exact, the better.', 'It gets one step at a time. Taut runs your tests itself, and only failures reach the agent.', 'At a gate it stops until you reply. Then open Runs here to see the path it took.'];
  return (
    <main className="guide">
      <h1>Using Taut in {t.name}</h1>
      <nav className="who" aria-label="Editor">{targets.map((x) => <a key={x.id} href={`#/guide/${x.id}`} aria-current={x.id === id}><Weave text={`${x.name} label`} color={DYE[x.id]} height={14} cell={4} />{x.name}</a>)}</nav>
      {!inIt && <p className="hint">{editors?.find((e) => e.id === id)?.here === false ? `${t.name} is not on this computer yet.` : `Taut is not in ${t.name} yet.`} <button className="btn weld" onClick={() => go('/install')}>Install it</button></p>}
      <div className="walk">
        <Screen id={id} shot={shot} pack={pack} />
        <ol>{SHOTS.map((s, i) => <li key={s.t} className={i === shot ? 'on' : ''}><button onClick={() => { setShot(i); setPlay(false); }}><b>{s.t}</b></button><p>{text[i]}</p></li>)}
          <li className="end"><button className="btn quiet" onClick={() => setPlay(!play)}><Icon name={play ? 'pause' : 'play'} size={15} />{play ? 'Pause' : 'Play'}</button></li></ol>
      </div>
      <section className="lost"><h2>If it does not show up</h2><p>{h.missing}</p></section>
      <section className="lost"><h2>What you can type</h2><dl>{shipped.map((f) => <div key={f.id}><dt><kbd>{callFor(t.call, 'taut', f.id)}</kbd></dt><dd>{f.about}</dd></div>)}</dl><p className="muted">Flows in your own version use its name instead: <kbd>{callFor(t.call, 'taut-mine', 'fix')}</kbd></p></section>
    </main>
  );
}
