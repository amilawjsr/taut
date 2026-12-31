import { useEffect, useMemo, useState } from 'react';
import { fmt } from '../../core/engine.js';
import { insights, stats, worked } from '../../core/insights.js';
import type { Trail } from './Canvas';
import { ago, Icon, plural, took } from './bits';
import { KIND_COLOR } from './Mini';
import { askAI, patch, useStore } from './store';
import type { Flow, Run, Visit } from './types';
import { Weave } from './Weave';

const STATUS: Record<Run['status'], string> = { running: 'Live', finished: 'Finished', stuck: 'Stopped for you', stopped: 'Stopped', left: 'Left open' };
const kindOf = (run: Run, id: string) => run.flow.nodes.find((n) => n.id === id);
const spent = (v: Visit) => (v.left || v.at) - v.at;

export function useReplay(flow: Flow | null) {
  const runs = useStore((s) => s.runs), runId = useStore((s) => s.runId);
  const mine = useMemo(() => runs.filter((r) => r.flow.id === flow?.id), [runs, flow?.id]);
  const run = mine.find((r) => r.id === runId) || mine[0] || null;
  const end = (run?.steps.length || 1) - 1;
  const [at, setAt] = useState(end), [playing, setPlaying] = useState(false), [sew, setSew] = useState(false);
  useEffect(() => { setAt(end); setPlaying(false); setSew(false); }, [run?.id]);
  // A live run pulls the view along with it.
  useEffect(() => { if (run?.status === 'running' && !playing) { setAt(end); setSew(true); } }, [end]);
  useEffect(() => {
    if (!playing) return;
    if (at >= end) return setPlaying(false);
    const t = setTimeout(() => { setSew(true); setAt(at + 1); }, at === 0 ? 300 : 1150);
    return () => clearTimeout(t);
  }, [playing, at, end]);

  const trail: Trail | null = useMemo(() => {
    if (!run) return null;
    const seen: Trail['seen'] = {}, edges: Trail['edges'] = {}; let sewing: string | null = null;
    const most = Math.max(1, ...run.steps.map((s) => worked(s.use)));
    run.steps.slice(0, at + 1).forEach((p, i) => {
      const w = seen[p.node];
      seen[p.node] = { visits: (w?.visits || 0) + 1, used: (w?.used || 0) + worked(p.use), ms: (w?.ms || 0) + spent(p), failed: p.out === 'fail' };
      const prev = run.steps[i - 1], e = prev && run.flow.edges.find((x) => x.from === prev.node && x.out === prev.out);
      if (e) { edges[e.id] = { count: (edges[e.id]?.count || 0) + 1, width: Math.max(edges[e.id]?.width || 0, 4 + 9 * Math.sqrt(worked(prev.use) / most)) }; if (i === at && sew) sewing = e.id; }
    });
    return { now: run.steps[at]?.node, seen, edges, sewing, key: at + 1, live: run.status === 'running' && at === end, tokens: !!run.source };
  }, [run, at, sew, end]);

  return { mine, run, at, trail, playing, seek: (i: number) => { setPlaying(false); setSew(i === at + 1); setAt(i); }, play: () => { if (playing) return setPlaying(false); if (at >= end) { setSew(false); setAt(0); } setPlaying(true); } };
}
type Replay = ReturnType<typeof useReplay>;

export function RunList({ r, flow }: { r: Replay; flow: Flow }) {
  return (
    <nav className="panel runlist" aria-label="Runs">
      {r.mine.map((x) => (
        <button key={x.id} className={x === r.run ? 'on' : ''} aria-current={x === r.run} onClick={() => useStore.setState({ runId: x.id, sel: null })}>
          <b>{x.task || `Run ${x.id}`}</b>
          <span><i className={`dot ${x.waiting ? 'waiting' : x.status}`} />{x.waiting ? 'Waiting for you' : STATUS[x.status]}{x.sample ? ', sample' : `, ${ago(x.startedAt)}`}{x.source && <em className="num">{fmt(worked(x.total))}</em>}</span>
        </button>
      ))}
      {!r.mine.some((x) => !x.sample) && <p className="muted">{r.mine.length ? 'This one is a recording that ships with Taut. ' : ''}Your own runs of {flow.name} appear here as they happen, once you have published it and used it in your editor.</p>}
    </nav>
  );
}

/** The run as a strip of cloth: each step as wide as what it cost. */
export function Timeline({ r }: { r: Replay }) {
  const [by, setBy] = useState<'tokens' | 'time'>('tokens');
  const run = r.run!;
  const tokensKnown = !!run.source, use = tokensKnown ? by : 'time';
  const size = (v: Visit) => (use === 'tokens' ? worked(v.use) : spent(v));
  return (
    <section className="panel timeline" aria-label="Timeline">
      <button className="round" aria-label={r.playing ? 'Pause' : 'Replay this run'} onClick={r.play}><Icon name={r.playing ? 'pause' : 'play'} size={20} /></button>
      <div className="strip">
        {run.steps.map((v, i) => {
          const n = kindOf(run, v.node)!;
          return (
            <button key={v.seq} style={{ flexGrow: Math.max(0.001, size(v)), ['--c' as any]: `var(${v.out === 'fail' ? '--madder' : KIND_COLOR[n.kind]})` }} className={`${i <= r.at ? 'in' : ''} ${i === r.at ? 'on' : ''}`}
              title={`${n.title}: ${n.kind === 'check' ? (v.out === 'fail' ? 'failed' : 'passed') : tokensKnown ? `${fmt(worked(v.use))} tokens` : ''} ${v.left ? took(spent(v)) : ''}`} onClick={() => { r.seek(i); useStore.setState({ sel: v.node }); }}>
              <span>{n.title}</span>
              {n.kind === 'step' ? <Weave text={n.title + n.goal} color="--sky" fill={i <= r.at ? 1 : 0} height={30} /> : <i />}
            </button>
          );
        })}
      </div>
      {tokensKnown && <div className="pick small" role="radiogroup" aria-label="Width shows">{(['tokens', 'time'] as const).map((k) => <button key={k} role="radio" aria-checked={by === k} onClick={() => setBy(k)}>{k}</button>)}</div>}
    </section>
  );
}

const PARTS: [keyof Run['total'], string, string, string][] = [
  ['read', 'New reading', '--sky', 'Files, command output and cards the model had not seen'],
  ['wrote', 'Writing', '--weld', 'Everything the model wrote, thinking included'],
];

export function RunDetail({ r, flow }: { r: Replay; flow: Flow }) {
  const sel = useStore((s) => s.sel), ai = useStore((s) => s.ai), run = r.run!;
  const real = r.mine.filter((x) => !x.sample), tips = useMemo(() => insights(flow, real), [flow, real]);
  const versions = useMemo(() => Object.entries(Object.groupBy(real, (x) => x.flow.version) as Record<string, Run[]>).map(([v, list]) => {
    const work = list!.filter((x) => x.source).map((x) => worked(x.total)).sort((a, b) => a - b);
    return { v, n: list!.length, done: list!.filter((x) => x.status === 'finished').length, mid: work[work.length >> 1] || 0 };
  }).reverse(), [real]);
  const node = sel && kindOf(run, sel), visits = run.steps.filter((v) => v.node === sel);

  if (node && visits.length) {
    const st = stats(real)[node.id];
    return (
      <aside className="panel side" aria-label={node.title}>
        <div className="side-top"><h2>{node.title}</h2><button className="icon" aria-label="Back to the run" onClick={() => useStore.setState({ sel: null })}><Icon name="close" /></button></div>
        {visits.map((v, i) => (
          <section key={v.seq} className="visit">
            {visits.length > 1 && <h3>Pass {i + 1}</h3>}
            {node.kind === 'step' && run.source && <Split use={v.use} />}
            <dl className="facts">
              {node.kind === 'check' && <div><dt>Result</dt><dd className={v.out === 'fail' ? 'over' : 'good'}>{v.out === 'fail' ? `Failed (${v.code === 'timeout' ? 'timed out' : `exit ${v.code}`})` : v.out ? 'Passed' : 'Running'}</dd></div>}
              {v.out && v.out !== 'done' && node.kind !== 'check' && <div><dt>Went to</dt><dd>{v.out}</dd></div>}
              {!!v.left && <div><dt>Took</dt><dd className="num">{took(spent(v))}</dd></div>}
              {!!v.card && <div><dt>Taut’s instructions</dt><dd className="num">{v.card} tokens</dd></div>}
              {!!v.models?.length && <div><dt>Model</dt><dd>{v.models.join(', ')}</dd></div>}
            </dl>
            {v.note && <><h3>Handed on</h3><p className="note">{v.note}</p></>}
          </section>
        ))}
        {st?.runs > 1 && <p className="muted num">Across {st.runs} runs: usually {fmt(st.medWork)} tokens and {took(st.medMs)}.</p>}
      </aside>
    );
  }
  return (
    <aside className="panel side" aria-label="Run details">
      <div className="side-top"><h2>{run.task || `Run ${run.id}`}</h2></div>
      <p className="muted">{run.waiting ? 'Waiting for your answer in the editor' : STATUS[run.status]}{run.endedAt ? ` in ${took(run.endedAt - run.startedAt)}` : ''}, version {run.flow.version}{run.sample ? '. A recorded sample.' : ''}</p>
      {run.source ? <>
        <p className="big"><b>{fmt(worked(run.total))}</b> tokens of work</p>
        <Split use={run.total} />
        <dl className="facts">
          <div title="Text the model had already seen, read again from cache at a much lower price"><dt>Re-read from cache</dt><dd className="num">{fmt(run.total.reread)}</dd></div>
          <div><dt>Taut’s instructions, all of them</dt><dd className="num">{fmt(run.instructions)}</dd></div>
        </dl>
      </> : <p className="muted">This editor does not write token counts Taut can read, so you see steps and timing only.</p>}
      <table><tbody>{[...new Set(run.steps.map((s) => s.node))].map((id) => {
        const n = kindOf(run, id)!, v = run.steps.filter((s) => s.node === id);
        if (n.kind === 'start') return null;
        return <tr key={id} onClick={() => useStore.setState({ sel: id })}><td><button>{n.title}</button>{v.length > 1 && <span className="times">×{v.length}</span>}</td><td className="num">{n.kind === 'check' ? (v.at(-1)!.out === 'fail' ? 'failed' : v.at(-1)!.out ? 'passed' : '') : run.source ? fmt(v.reduce((a, s) => a + worked(s.use), 0)) : ''}</td><td className="num">{v.some((s) => s.left) ? took(v.reduce((a, s) => a + spent(s), 0)) : ''}</td></tr>;
      })}</tbody></table>
      {!!tips.length && <><h3>What the runs suggest</h3>{tips.slice(0, 4).map((t: any) => (
        <div className="tip" key={t.title}><b>{t.title}</b><p>{t.text}</p><div>
          {t.patch && <button className="btn" onClick={() => { patch(t.node, t.patch.set); useStore.setState({ sel: t.node, mode: 'design' }); location.hash = `/flow/${flow.id}/design`; }}>{t.patch.label}</button>}
          {t.ask && ai.ready && flow.nodes.find((n) => n.id === t.node)?.kind === 'step' && <button className="btn weld" onClick={() => askAI({ task: 'step', node: t.node, ask: t.ask })}><Icon name="spark" size={15} />Rewrite it</button>}
        </div></div>
      ))}</>}
      {versions.length > 1 && <><h3>By version</h3><table><tbody>{versions.map((v) => <tr key={v.v}><td>Version {v.v}</td><td className="num">{v.done} of {plural(v.n, 'run')} finished</td><td className="num">{v.mid ? fmt(v.mid) : ''}</td></tr>)}</tbody></table></>}
    </aside>
  );
}

function Split({ use }: { use: Run['total'] }) {
  const all = PARTS.reduce((a, [k]) => a + use[k], 0) || 1;
  return <div className="split"><div aria-hidden>{PARTS.map(([k, , c]) => use[k] > 0 && <i key={k} style={{ flexGrow: use[k] / all, background: `var(${c})` }} />)}</div>
    <ul>{PARTS.map(([k, name, c, why]) => <li key={k} title={why}><i style={{ background: `var(${c})` }} />{name}<span className="num">{fmt(use[k])}</span></li>)}
      {use.setup > 0 && <li className="aside" title="The editor’s own prompt and tools. Paid once for the conversation and once for each subagent.">Editor start-up, on top<span className="num">{fmt(use.setup)}</span></li>}</ul></div>;
}
