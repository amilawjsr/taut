import { useState } from 'react';
import { Copy, Icon, Modal } from './bits';
import { DYE } from './Install';
import { chooseAI, look, useStore } from './store';
import { Weave } from './Weave';

/** Pick who designs. Each one runs on the account you already have. */
export function Connect() {
  const { editors, ai } = useStore(), [busy, setBusy] = useState(false), close = () => useStore.setState({ sheet: null });
  const again = async () => { setBusy(true); await look(true); setBusy(false); };
  return (
    <Modal label="Choose an AI" onClose={close}>
      <div className="modal-top"><h2>Who should design with you?</h2><button className="icon" aria-label="Close" onClick={close}><Icon name="close" /></button></div>
      <p>Taut asks the tool you already use, on the plan you already have. There is no API key to paste. You can design with one and install in another.</p>
      <div className="minds" role="radiogroup" aria-label="AI">
        {(editors || []).filter((e) => e.designs).map((e) => {
          const ok = e.cli && e.signedIn !== false;
          return (
            <div key={e.id} className={`mind ${ai.id === e.id ? 'on' : ''}`}>
              <button role="radio" aria-checked={ai.id === e.id} disabled={!ok} onClick={() => chooseAI(e.id)}>
                <Weave text={`${e.name} label`} color={DYE[e.id]} height={44} cell={4} /><b>{e.name}</b>
                <small>{ok ? (e.signedIn ? 'Signed in and ready' : 'Installed. It cannot say whether you are signed in.') : e.cli ? 'Not signed in' : e.here ? 'Its command-line tool is missing' : 'Not on this computer'}</small>
              </button>
              {!ok && (e.cli ? <><small>Run this in a terminal, then check again.</small><Copy text={e.login!} /></> : <a className="get" href={e.get} target="_blank" rel="noreferrer">Get {e.name}</a>)}
            </div>
          );
        })}
      </div>
      <div className="choose"><button className="btn weld" onClick={close} disabled={!ai.ready}>{ai.ready ? `Design with ${ai.name}` : 'None connected yet'}</button><button className="btn quiet" disabled={busy} onClick={again}>{busy ? 'Checking' : 'Check again'}</button></div>
    </Modal>
  );
}
