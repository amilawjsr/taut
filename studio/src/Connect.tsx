import { Icon, Modal } from './bits';
import { Minds } from './Minds';
import { useStore } from './store';

/** Pick who helps. Each one runs on the account you already have. */
export function Connect() {
  const { ai } = useStore(), close = () => useStore.setState({ sheet: null });
  return (
    <Modal label="Connect an AI" onClose={close} wide>
      <div className="modal-top"><h2>Which AI should help you?</h2><button className="icon" aria-label="Close" onClick={close}><Icon name="close" /></button></div>
      <p>Pick a tool you already use. Taut asks it to write skills and workflows for you, on the plan you already have. There is no API key to paste, and you can switch at any time.</p>
      <Minds />
      <div className="choose"><button className="btn weld" onClick={close} disabled={!ai.ready}>{ai.ready ? 'Done' : 'None connected yet'}</button></div>
    </Modal>
  );
}
