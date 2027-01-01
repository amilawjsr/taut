import { cameWithFlow } from './kit';
import { go, stitchIn, undo, useStore } from './store';

type S = ReturnType<typeof useStore.getState>;
/** One thing to do. The card points at `sel` and waits for `when`, or for Next. */
export interface Stop {
  sel: string; title: string; text: string | ((s: S) => string);
  /** True once the person has done it. `was` is the moment this stop opened. */
  when?: (s: S, was: S) => boolean;
  /** Next stays closed until this is true: for things only the person can decide. */
  need?: (s: S) => boolean;
  /** What “Do it for me” does. Left out where the choice changes something outside Taut. */
  doit?: () => unknown; label?: string;
  /** True while it is under way by itself, so nobody is offered to start it twice. */
  going?: () => boolean;
  /** Where to be, when the thing pointed at is on another page. */
  at?: (s: S) => string;
  /** Sit in the corner, where the card would hide what the text is about. */
  corner?: boolean;
}
export interface Lesson { id: string; name: string; gain: string; color: string; pages: string[]; at: (s: S) => string; stops: Stop[] }

export const seen = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].find((e) => e.getClientRects().length > 0) || null;
const press = (sel: string) => seen(sel)?.click();
const field = (sel: string) => (seen(sel) as HTMLInputElement | null)?.value.trim() || '';
/** Type into a field a letter at a time, the way a person would. */
export async function type(sel: string, text: string) {
  const e = seen(sel) as HTMLInputElement | null; if (!e) return;
  const put = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value')!.set!, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  e.focus({ preventScroll: true });
  const jump = calm ? text.length : Math.max(1, Math.ceil(text.length / 45));
  for (let i = jump; ; i += jump) { put.call(e, text.slice(0, i)); e.dispatchEvent(new Event('input', { bubbles: true })); if (i >= text.length || !e.isConnected) break; await new Promise((r) => setTimeout(r, 26)); }
}
const mine = (s: S) => { const all = Object.values(s.flows); return (all.filter((f) => !cameWithFlow(f)).at(-1) || s.flows.build || all[0])?.id; };
const open = (s: S, mode = '') => (mine(s) ? `/flow/${s.flowId || mine(s)}${mode}` : '/new');
const editor = (s: S) => Object.values(s.packs).flatMap((p: any) => Object.keys(p.installed || {}))[0] || 'claude';
const addPick = (id: string) => () => { const s = useStore.getState(), k = s.skills[id] ? id : Object.keys(s.skills).find((x) => !s.picks.includes(x)); if (k && !s.picks.includes(k)) useStore.setState({ picks: [...s.picks, k] }); };

export const LESSONS: Lesson[] = [
  { id: 'connect', name: 'Connect your AI', gain: 'It drafts skills and workflows for you.', color: '--madder', pages: ['home'], at: () => '/', stops: [
    { sel: '.aiwho', at: () => '/', title: 'Open your AI tools', text: 'Taut borrows the AI you already pay for. Press this to see what it found on your computer.', when: (s) => s.sheet === 'connect', doit: () => useStore.setState({ sheet: 'connect' }) },
    { sel: '.modal .minds', title: 'Choose one', text: 'A green dot means it is ready, so just click it. Any other one shows you the lines to paste in a terminal first.', when: (s, was) => s.ai.picked && s.ai.id !== was.ai.id, need: (s) => s.ai.ready },
    { sel: '.modal .choose .btn', title: 'That is all', text: (s) => `${s.ai.ready && s.ai.name ? `${s.ai.name} now helps you write.` : 'You can come back to this whenever you like.'} There is no API key, and you can switch at any time.`, when: (s) => !s.sheet, doit: () => useStore.setState({ sheet: null }), label: 'Close it' },
  ] },
  { id: 'skill', name: 'Make a skill', gain: 'One note on how you like one thing done.', color: '--jade', pages: ['skills', 'skill'], at: () => '/skill/new', stops: [
    { sel: '.sheet .bigname', at: () => '/skill/new', title: 'Name it', text: 'Two or three words, such as “Small steps”. This is how you find it later.', need: () => !!field('.sheet .bigname'), doit: () => type('.sheet .bigname', 'Small steps'), label: 'Use an example' },
    { sel: '.sheet .field:nth-of-type(2) input, .sheet .field:nth-child(3) input', at: () => '/skill/new', title: 'Say what it is for', text: 'One plain line. You read this when you choose skills for a workflow.', need: () => !!field('.sheet .field:nth-child(3) input'), doit: () => type('.sheet .field:nth-child(3) input', 'Keeps every change easy to review.'), label: 'Use an example' },
    { sel: '.sheet textarea.body', at: () => '/skill/new', title: 'Tell your agent what to do', text: 'Write it the way you would tell a new teammate. Short and exact beats long and polite.', need: () => !!field('.sheet textarea.body'), doit: () => type('.sheet textarea.body', 'Change one thing at a time and keep the tests passing after each change. Do not rename or reformat code you were not asked to touch. If a change grows past 200 lines, stop and split it.'), label: 'Use an example' },
    { sel: '.sheet-end .btn.weld', at: () => '/skill/new', title: 'Save it', text: 'After this, changes save by themselves.', when: (s, was) => s.page === 'skill' && !!s.skillId && s.skillId !== 'new' && Object.keys(s.skills).length > Object.keys(was.skills).length, doit: () => press('.sheet-end .btn.weld'), label: 'Save it for me' },
    { sel: '.aid', at: () => '/skills', title: 'Ask your AI to improve it', text: 'Press one of these for two new versions beside your own. You choose which to keep.' },
  ] },
  { id: 'stitch', name: 'Stitch a workflow', gain: 'Your skills in order, with a test that must pass.', color: '--sky', pages: ['flows', 'new'], at: () => '/new', stops: [
    { sel: '.stitch-from .list', at: () => '/new', title: 'What happens first?', text: 'Click a skill. “Plan first” is a good start.', when: (s, was) => s.picks.length > was.picks.length, need: (s) => s.picks.length > 0, doit: addPick('plan-first'), label: 'Pick it for me' },
    { sel: '.stitch-from .list', at: () => '/new', title: 'And after that?', text: 'Click another one. Each skill becomes a step, and the agent only sees the step it is on.', when: (s, was) => s.picks.length > was.picks.length, need: (s) => s.picks.length > 1, doit: addPick('write-the-code'), label: 'Pick it for me' },
    { sel: '.chain .gate', at: () => '/new', title: 'You stay in charge', text: 'Here the agent shows you its plan and waits. Untick it if you would rather not be asked.' },
    { sel: '.chain .check', at: () => '/new', title: 'Proof, not promises', text: 'Taut runs this command itself. If it fails, the agent goes back and fixes the problem. Put your own test command here.' },
    { sel: '.stitch-name .field:first-of-type', at: () => '/new', title: 'Name it', text: 'This becomes the command you type, so keep it short.', need: () => !!field('.stitch-name input'), doit: () => type('.stitch-name input', 'Ship it'), label: 'Use an example' },
    { sel: '.stitch-name .btn.weld', at: () => '/new', title: 'Pull the thread', text: 'Press this and watch your workflow being sewn together.', when: (s) => !!s.flowId, doit: () => press('.stitch-name .btn.weld'), label: 'Do it for me' },
  ] },
  { id: 'canvas', name: 'Change it on the canvas', gain: 'Move, add and rewire anything.', color: '--ecru', pages: ['design'], at: (s) => open(s), stops: [
    { sel: '.react-flow__node:has(.start)', at: open, corner: true, title: 'Follow the thread', text: 'Work runs from here to the finish. A red thread goes back to fix something. Drag any card to move it.' },
    { sel: '.react-flow__node:has(.node.step)', at: open, corner: true, title: 'Open a step', text: 'Click this card to see what the agent will do there.', when: (s) => !!s.sel && s.flows[s.flowId!]?.nodes.find((n) => n.id === s.sel)?.kind === 'step', doit: () => { const s = useStore.getState(), n = s.flows[s.flowId!]?.nodes.find((x) => x.kind === 'step'); if (n) useStore.setState({ sel: n.id }); }, label: 'Open it for me' },
    { sel: '.side .field textarea', at: open, title: 'The goal matters most', text: 'One sentence saying what must be true when the step is over. Below it, your AI can write three other versions.' },
    { sel: '.tray', at: open, title: 'Add another skill', text: 'Click a skill to stitch it in after the open step, or drag it onto the canvas.', when: (s, was) => (s.flows[s.flowId!]?.nodes.length || 0) > (was.flows[was.flowId!]?.nodes.length || 0), doit: () => { const s = useStore.getState(), k = s.skills['cold-read'] || Object.values(s.skills)[0]; if (k) stitchIn(k); }, label: 'Add one for me' },
    { sel: '.bar [aria-label=Undo]', at: open, title: 'Nothing is final', text: 'Undo takes back anything you do here, one change at a time. Try it now.', when: (s, was) => s.future.length > was.future.length, need: () => true, doit: () => undo(1), label: 'Undo it for me' },
    { sel: '.dock .tools', at: open, title: 'More than skills', text: 'A Check is a command that must pass. A Gate makes the agent stop and wait for you. Click one to add it.' },
  ] },
  { id: 'try', name: 'Try it for free', gain: 'See every word your agent will be told.', color: '--weld', pages: ['rehearse'], at: (s) => open(s, '/rehearse'), stops: [
    { sel: '.side .choose .btn.weld', at: (s) => open(s, '/rehearse'), title: 'You play the agent', text: 'Press this to begin. No AI runs, nothing in your project changes and it costs nothing.', when: () => !!seen('.side pre'), doit: () => press('.side .choose .btn.weld'), label: 'Begin for me' },
    { sel: '.side pre', at: (s) => open(s, '/rehearse'), title: 'This is the whole instruction', text: 'Your agent sees this card and nothing about later steps. That is why it cannot rush ahead.' },
    { sel: '.side .choose .btn.quiet', at: (s) => open(s, '/rehearse'), corner: true, going: () => seen('.side .choose .btn.quiet')?.innerText.trim() === 'Pause', title: 'Watch it run to the end', text: 'Press “Play it through” and follow the needle. You can also choose “It fails” to see what happens then.', when: () => /end of the workflow/.test(seen('.side')?.innerText || ''), doit: () => press('.side .choose .btn.quiet'), label: 'Play it for me' },
  ] },
  { id: 'install', name: 'Put it in your editor', gain: 'One click, and it is a command you can type.', color: '--sky', pages: ['install'], at: (s) => (mine(s) && !cameWithFlow(s.flows[mine(s)]) ? `/install/${mine(s)}` : '/install'), stops: [
    { sel: '.packed .rows', at: () => '/install', title: 'What goes in', text: 'The ticked workflows travel together as one plugin. Its name comes first in every command.' },
    { sel: '.editors', at: () => '/install', title: 'Choose your editors', text: 'Click each editor you use. The ones on this computer are ready.', need: () => !!seen('.editor-pick[aria-checked=true]') },
    { sel: '.packed > .btn.weld', at: () => '/install', title: 'Sew it in', text: 'This is the one step that changes something outside Taut, so it is yours to press. “Remove” takes it out again.', when: (s, was) => JSON.stringify(Object.values(s.packs).map((p: any) => p.installed)) !== JSON.stringify(Object.values(was.packs).map((p: any) => p.installed)), need: () => true },
    { sel: '.youtype', at: () => '/install', title: 'What you will type', text: 'Your plugin, then the workflow, then what you want done. After installing, you can copy it from here.' },
  ] },
  { id: 'run', name: 'Run it and look back', gain: 'What to type, and where to see what happened.', color: '--jade', pages: ['guide', 'runs'], at: (s) => `/guide/${editor(s)}`, stops: [
    { sel: '.walk .screen', at: (s) => `/guide/${editor(s)}`, title: 'In your editor', text: 'Type the command, then your task in plain words. This drawing shows each moment. Pick your editor above it.' },
    { sel: '.timeline .round', at: () => '/flow/build/runs', title: 'Replay a run', text: 'Every run is kept on your computer. Press this to watch a recorded one, step by step.', when: () => !!seen('.timeline .round[aria-label=Pause]'), doit: () => press('.timeline .round'), label: 'Play it for me' },
    { sel: '.timeline .strip', at: () => '/flow/build/runs', title: 'Where the effort went', text: 'Each piece is one step. The wider it is, the more tokens it took. Click one to see what was passed on.' },
  ] },
];
