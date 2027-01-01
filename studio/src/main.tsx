import { ReactFlowProvider, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import '@fontsource-variable/familjen-grotesk';
import '@fontsource-variable/spline-sans-mono';
import './styles.css';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { problems } from '../../core/engine.js';
import { Area, Icon, Logo, Safe } from './bits';
import { Canvas } from './Canvas';
import { Compare } from './Compare';
import { Connect } from './Connect';
import { Guide } from './Guide';
import { Home } from './Home';
import { SkillEditor, Skills } from './Skills';
import { Tray } from './Tray';
import { Coach, lessonHere, startLesson } from './Walk';
import { NewWorkflow, Workflows } from './Workflows';
import { Inspector, Summary } from './Inspector';
import { Install } from './Install';
import { Rehearse, useRehearsal } from './Rehearse';
import { RunDetail, RunList, Timeline, useReplay } from './Runs';
import { addNode, approveAll, askAI, boot, duplicate, go, rename, tidy, undo, useStore, type Mode } from './store';
import { flipTheme, useTheme } from './theme';
import type { Flow, Kind } from './types';

const slide = { initial: { opacity: 0, x: 18 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: 18 }, transition: { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] as any } };

function Bar({ flow }: { flow?: Flow }) {
  const { mode, past, future, runs, page, ai } = useStore(), theme = useTheme();
  const [name, setName] = useState(flow?.name || '');
  useEffect(() => setName(flow?.name || ''), [flow?.name]);
  const live = runs.find((r) => r.status === 'running');
  const drafts = flow?.nodes.filter((n) => n.status !== 'approved').length || 0, broken = flow ? problems(flow).filter((p: any) => p.level === 'error').length : 0;
  return (
    <header className="bar">
      <a href="#/" className="brand" title="Start"><Logo /></a>
      {flow && <>
        <input className="flowname" value={name} aria-label="Workflow name" size={Math.max(4, name.length)} onChange={(e) => setName(e.target.value)} onBlur={() => rename(name)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        <nav className="pick modes" aria-label="Mode">{([['design', 'Edit'], ['rehearse', 'Try it'], ['runs', 'History']] as [Mode, string][]).map(([m, t]) => <a key={m} href={`#/flow/${flow.id}/${m}`} aria-current={mode === m}>{t}</a>)}</nav>
      </>}
      {!flow && <nav className="pick modes" aria-label="Taut">{[['#/', 'Start', 'home'], ['#/skills', 'Skills', 'skills skill'], ['#/flows', 'Workflows', 'flows new'], ['#/install', 'Use it', 'install'], ['#/guide', 'Guide', 'guide']].map(([h, t, p]) => <a key={h} href={h} aria-current={p.split(' ').includes(page)}>{t}</a>)}</nav>}
      <span className="grow" />
      {live && <button className="livepill" onClick={() => { useStore.setState({ runId: live.id }); go(`/flow/${live.flow.id}/runs`); }}>{live.waiting ? `${live.flow.name} is waiting for you` : `${live.flow.name} is running`}</button>}
      {!flow && <button className="btn quiet aiwho" onClick={() => useStore.setState({ sheet: 'connect' })}><i className={`dot ${ai.ready ? 'running' : 'left'}`} />{ai.ready ? ai.name || 'Looking for your AI' : 'Connect an AI'}</button>}
      {flow && mode === 'design' && <>
        <button className="icon" aria-label="Undo" disabled={!past.length} onClick={() => undo(1)}><Icon name="undo" /></button>
        <button className="icon" aria-label="Redo" disabled={!future.length} onClick={() => undo(-1)}><Icon name="redo" /></button>
      </>}
      <button className="icon" aria-label="Show me how" title="Show me how this page works" onClick={() => startLesson(lessonHere().id)}><Icon name="help" /></button>
      <button className="icon" aria-label={theme === 'dark' ? 'Use the light theme' : 'Use the dark theme'} onClick={flipTheme}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
      {flow && (broken ? <button className="btn" disabled title="Tie up the loose ends first">{broken} loose {broken === 1 ? 'end' : 'ends'}</button>
        : drafts ? <button className="btn jade" onClick={approveAll}><Icon name="ok" size={16} />{drafts === 1 ? 'Approve the AI’s step' : `Approve the AI’s ${drafts} steps`}</button>
        : <button className="btn weld" onClick={() => go(`/install/${flow.id}`)}><Icon name="plug" size={16} />Use it</button>)}
    </header>
  );
}

function Dock() {
  const rf = useReactFlow(), ai = useStore((s) => s.ai), [ask, setAsk] = useState('');
  const add = (k: Kind) => { const p = rf.screenToFlowPosition({ x: innerWidth / 2 - 100, y: innerHeight / 2 - 40 }); addNode(k, { x: Math.round(p.x), y: Math.round(p.y) }); };
  const send = () => { if (ask.trim()) { askAI({ task: 'edit', ask: ask.trim() }); setAsk(''); } };
  return (
    <div className="panel dock">
      <div className="tools">{([['step', 'Step'], ['check', 'Check'], ['gate', 'Gate'], ['end', 'Finish']] as [Kind, string][]).map(([k, t]) => <button key={k} className={k} onClick={() => add(k)}><Icon name={k} />{t}</button>)}
        <button onClick={tidy} title="Line everything up again"><Icon name="tidy" />Tidy</button></div>
      <form onSubmit={(e) => { e.preventDefault(); send(); }}>
        <Area value={ask} onChange={setAsk} disabled={!ai.ready} placeholder={ai.ready ? 'Describe a change to this workflow' : 'Connect an AI to edit with words'} aria-label="Describe a change" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
        <button className="icon weld" aria-label="Ask for this change" disabled={!ask.trim()}><Icon name="spark" /></button>
      </form>
    </div>
  );
}

function Studio({ flow }: { flow: Flow }) {
  const { mode, sel } = useStore();
  const rehearsal = useRehearsal(flow), replay = useReplay(flow);
  const showing = mode === 'runs' && replay.run ? replay.run.flow : flow;
  const node = flow.nodes.find((n) => n.id === sel);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (useStore.getState().mode !== 'design' || (e.target as HTMLElement).closest('input,textarea,dialog')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && useStore.getState().sel) { e.preventDefault(); duplicate(useStore.getState().sel!); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(e.shiftKey ? -1 : 1); }
    };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, []);
  return (
    <main className={`studio ${mode}`}>
      <Canvas flow={showing} trail={mode === 'rehearse' ? rehearsal.trail : mode === 'runs' ? replay.trail || { now: null, seen: {}, edges: {}, sewing: null, key: 0 } : null} editable={mode === 'design'} />
      <AnimatePresence mode="wait" initial={false}>
        {mode === 'design' && <motion.div key={node ? node.id : 'about'} className="dockside" {...slide}>{node ? <Inspector flow={flow} node={node} /> : <Summary flow={flow} />}</motion.div>}
        {mode === 'rehearse' && <motion.div key="r" className="dockside" {...slide}><Rehearse r={rehearsal} /></motion.div>}
        {mode === 'runs' && replay.run && <motion.div key="d" className="dockside" {...slide}><RunDetail r={replay} flow={flow} /></motion.div>}
      </AnimatePresence>
      {mode === 'design' && <Tray />}
      {mode === 'design' && <Dock />}
      {mode === 'runs' && <RunList r={replay} flow={flow} />}
      {mode === 'runs' && replay.run && <Timeline r={replay} />}
    </main>
  );
}

function App() {
  const { ready, flowId, flows, sheet, toast, ask, page } = useStore(), flowKey = location.hash;
  const [err, setErr] = useState('');
  useEffect(() => { boot().catch((e) => setErr(e.message)); }, []);
  if (err) return <p className="boot">{err}</p>;
  if (!ready) return null;
  const flow = flowId ? flows[flowId] : undefined;
  return (
    <MotionConfig reducedMotion="user">
      <Bar flow={flow} />
      <Safe key={`page ${flowKey.split('/').slice(1, 3).join(' ')}`}>{flow ? <ReactFlowProvider key={flow.id}><Studio flow={flow} /></ReactFlowProvider> : page === 'install' ? <Install key={flowKey} /> : page === 'guide' ? <Guide /> : page === 'skills' ? <Skills /> : page === 'skill' ? <SkillEditor key={useStore.getState().skillId} /> : page === 'flows' ? <Workflows /> : page === 'new' ? <NewWorkflow /> : <Home />}</Safe>
      {ask && <Compare />}
      {sheet === 'connect' && <Connect />}
      <i key={`pull ${flowId || page}`} className="pull" aria-hidden />
      <Safe quiet><Coach /></Safe>
      {toast && <div className="toast" role="status">{toast}</div>}
    </MotionConfig>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
