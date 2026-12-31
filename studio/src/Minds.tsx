import { useState } from 'react';
import { Copy, Icon } from './bits';
import { DYE } from './kit';
import { chooseAI, look, useStore } from './store';
import { Weave } from './Weave';

/** Every AI Taut can borrow, whether it is ready, and the one thing to do when it is not. */
export function Minds() {
  const { editors, ai } = useStore(), [busy, setBusy] = useState(false), [open, setOpen] = useState<string | null>(null);
  const again = async () => { setBusy(true); await look(true); setBusy(false); };
  if (!editors) return <p className="muted" role="status">Looking for the AI tools on this computer…</p>;
  const list = editors.filter((e) => e.designs).map((e) => ({ ...e, ok: e.cli && e.signedIn !== false })).sort((a, b) => +b.ok - +a.ok || +b.cli - +a.cli);
  return (
    <div className="mindset">
      <div className="minds" role="radiogroup" aria-label="AI">
        {list.map((e) => (
          <div key={e.id} className={`mind ${ai.picked && ai.id === e.id ? 'on' : ''} ${e.ok ? '' : 'off'}`}>
            <button role="radio" aria-checked={ai.picked && ai.id === e.id} onClick={() => (e.ok ? (chooseAI(e.id), setOpen(null)) : setOpen(open === e.id ? null : e.id))}>
              <Weave text={`${e.name} label`} color={DYE[e.id]} height={40} cell={4} /><b>{e.name}</b>
              <small>{e.ok ? <><i className="dot running" />{e.signedIn ? 'Ready' : 'Found. Pick it to try'}, uses {e.plan}</> : e.cli ? 'Here, but not signed in' : 'Not set up yet'}</small>
              {ai.picked && ai.id === e.id && <span className="picked"><Icon name="ok" size={15} />Connected</span>}
            </button>
            {!e.ok && open === e.id && <div className="fixit">
              {!e.cli && (e.setup ? <><small>1. Paste this in a terminal</small><Copy text={e.setup} /></> : <small>1. <a className="get" href={e.get} target="_blank" rel="noreferrer">Install {e.name}</a></small>)}
              <small>{e.cli ? 'Paste this in a terminal' : '2. Then sign in'}</small><Copy text={e.login!} />
              <small>{e.cli ? 'Then' : '3. Then'} press “Check again”.</small>
            </div>}
          </div>
        ))}
      </div>
      <button className="btn quiet" disabled={busy} onClick={again}>{busy ? 'Checking…' : 'Check again'}</button>
    </div>
  );
}
