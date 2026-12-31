import { useState } from 'react';
import { problems } from '../../core/engine.js';
import { Icon, Modal } from './bits';
import { call, flush, say, slug, useStore } from './store';

const Copy = ({ text }: { text: string }) => {
  const [ok, setOk] = useState(false);
  return <div className="copy"><code>{text}</code><button className="icon" aria-label="Copy" onClick={() => navigator.clipboard.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 1400); }, () => say('The browser blocked copying. Select the text instead.'))}><Icon name={ok ? 'ok' : 'copy'} size={16} /></button></div>;
};

export function Publish() {
  const { flows, flowId, targets, packs, home } = useStore();
  const close = () => useStore.setState({ sheet: null });
  const ready = (id: string) => { const f = flows[id]; return problems(f).every((p: any) => p.level !== 'error') && f.nodes.every((n) => n.status === 'approved'); };
  const old = Object.entries(packs).find(([, p]) => p.flows.includes(flowId))?.[0] || Object.keys(packs)[0];
  const [name, setName] = useState(old || 'taut');
  const [on, setOn] = useState<string[]>(() => [...new Set([flowId!, ...(packs[old!]?.flows || [])])].filter((id) => flows[id] && ready(id)));
  const [to, setTo] = useState<string[]>(packs[old!]?.targets || ['claude']);
  const [done, setDone] = useState<any>(null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const flip = (l: string[], x: string) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
  const checks = on.flatMap((id) => flows[id].nodes.filter((n) => n.kind === 'check').map((n) => n.command));
  const send = async () => {
    setBusy(true); setErr('');
    try {
      for (const id of on) await flush(id);
      const r = await call('POST', '/api/publish', { name, flows: on, targets: to });
      const s = await call('GET', '/api/state');
      useStore.setState({ packs: s.packs, flows: Object.fromEntries(s.flows.map((f: any) => [f.id, f])) });
      setDone(r);
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <Modal label="Publish" onClose={close}>
      <div className="modal-top"><h2>{done ? `${done.name} is ready` : 'Publish a plugin'}</h2><button className="icon" aria-label="Close" onClick={close}><Icon name="close" /></button></div>
      {!done ? <>
        <label className="field"><span>Plugin name</span><input value={name} onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))} onBlur={() => setName(slug(name))} /></label>
        <div className="field"><span>Flows in it</span><div className="rows">{Object.values(flows).map((f) => {
          const ok = ready(f.id);
          return <label key={f.id} className={ok ? '' : 'off'}><input type="checkbox" checked={on.includes(f.id)} disabled={!ok} onChange={() => setOn(flip(on, f.id))} /><b>{f.name}</b><small>{ok ? f.about : 'Has drafts or loose threads'}</small></label>;
        })}</div></div>
        <div className="field"><span>For</span><div className="chips">{targets.map((t) => <button key={t.id} aria-pressed={to.includes(t.id)} onClick={() => setTo(flip(to, t.id))}>{t.name}</button>)}</div></div>
        {!!checks.length && <div className="field"><span>Commands it will run without asking</span><p className="muted mono">{[...new Set(checks)].join('\n')}</p></div>}
        {err && <p className="warn">{err}</p>}
        <button className="btn weld large" disabled={busy || !on.length || !to.length} onClick={send}>{busy ? 'Publishing' : 'Publish'}</button>
      </> : <>
        <p>Install it once. After that, publishing again updates your flows here at their next run, with nothing to reinstall.</p>
        {done.out.map((o: any) => (
          <section className="target" key={o.target}>
            <h3>{o.name}</h3>
            {o.target !== 'claude' && <p className="muted">Run this in the project where you want to use it.</p>}
            {o.install.map((c: string) => <Copy key={c} text={c} />)}
            {o.try && <details className="sees"><summary>Try it without installing</summary><Copy text={o.try} /></details>}
            <p>Then type {o.call.map((c: string, i: number) => <span key={c}>{i > 0 && ' or '}<kbd>{c}</kbd></span>)} and your task.{o.idle > 0 && <small> This editor may list the flows in every session, about {o.idle} tokens.</small>}</p>
          </section>
        ))}
        <p className="muted">Files are in {home}/plugins/{done.name}. A new flow, or a new name, needs a reinstall.</p>
        <button className="btn weld" onClick={close}>Done</button>
      </>}
    </Modal>
  );
}
