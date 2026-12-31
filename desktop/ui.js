// Clicks through every screen like a person would, and fails on any error: npx electron ui.js
// Uses a throwaway home and a stand-in AI, so it needs no accounts and touches no editors.
import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'taut-ui-'));
Object.assign(process.env, { HOME: home, USERPROFILE: home, TAUT_HOME: path.join(home, '.taut') });
fs.mkdirSync(path.join(home, '.codex')); // Codex is "here"
const project = path.join(home, 'shop'); fs.mkdirSync(project); fs.writeFileSync(path.join(project, 'package.json'), '{"scripts":{"test":"node --test"}}');
app.setPath('userData', path.join(home, 'electron'));

const flow = (name) => ({ name, about: 'Made by the stand-in.', nodes: [{ id: 'start', kind: 'start', title: 'Start' }, { id: 'work', kind: 'step', title: 'Do the work', goal: 'It works.', done: 'Seen.' }, { id: 'end', kind: 'end', title: 'Finish', report: 'What changed.' }], edges: [{ from: 'start', out: 'go', to: 'work' }, { from: 'work', out: 'done', to: 'end' }] });
const answers = { flows: { options: [{ angle: 'Lean.', flow: flow('Upgrade') }, { angle: 'Careful.', flow: flow('Prove') }] }, skill: { options: [{ angle: 'Short.', skill: { name: 'House style', about: 'How we name things.', body: 'Use plain names.' } }] } };
const fake = path.join(home, 'ai.mjs');
fs.writeFileSync(fake, `let t='';for await(const c of process.stdin)t+=c;const a=${JSON.stringify(answers)};console.log(JSON.stringify(/know-how/.test(t.split('Reply with JSON')[0].slice(-1500))?a.skill:a.flows));`);
const node = process.env.npm_node_execpath || 'node';
process.env.TAUT_AI_CMD = `"${node}" "${fake}"`;

const { serve } = await import('../server/serve.js');
const errors = [], wait = (ms) => new Promise((r) => setTimeout(r, ms));
let w, url;
const js = (code) => w.webContents.executeJavaScript(`(async () => { ${code} })()`);
const until = async (what, code, ms = 9000) => { const t = Date.now(); for (;;) { const v = await js(`return ${code}`).catch(() => null); if (v) return v; if (Date.now() - t > ms) { fs.writeFileSync(path.join(os.tmpdir(), 'taut-ui-failed.png'), (await w.webContents.capturePage()).toPNG()); throw new Error(`Never happened: ${what}`); } await wait(80); } };
const find = (t, scope = 'body') => `[...document.querySelectorAll('${scope} :is(button, a, label, summary, [role=radio])')].find((b) => !b.disabled && b.offsetParent && ((b.getAttribute('aria-label') || '') === ${JSON.stringify(t)} || b.innerText.trim().split('\\n').some((l) => l.trim() === ${JSON.stringify(t)})))`;
const click = async (t, scope) => { await until(`a button “${t}”`, `!!(${find(t, scope)})`); await js(`(${find(t, scope)}).click()`); await wait(120); };
const fill = async (label, value) => { await until(`a field “${label}”`, `!!document.querySelector('[aria-label="${label}"]') || [...document.querySelectorAll('label')].some((l) => l.innerText.startsWith('${label}'))`); await js(`const e = document.querySelector('[aria-label="${label}"]') || [...document.querySelectorAll('label')].find((l) => l.innerText.startsWith('${label}')).querySelector('input, textarea'); e.focus(); Object.getOwnPropertyDescriptor(e.constructor.prototype, 'value').set.call(e, ${JSON.stringify(value)}); e.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 60)); e.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); e.blur();`); };
const only = async (n) => { for (let i = 0; i < 5; i++) { await js(`const b = document.querySelectorAll('.editor-pick')[${i}]; if ((b.getAttribute('aria-checked') === 'true') !== (${i} === ${n})) b.click()`); await wait(60); } };
const text = (t) => `document.body.innerText.includes(${JSON.stringify(t)})`;
const nodes = "document.querySelectorAll('.react-flow__node').length", to = async (h) => { await js(`location.hash = '${h}'`); await wait(250); };
const step = async (name, go) => { const n = errors.length; await go(); await wait(150); if (errors.length > n) throw new Error(`${name}: ${errors.slice(n).join('\n')}`); console.log(`✓ ${name}`); };

async function all() {
  await step('home opens with four flows', () => until('flow cards', "document.querySelectorAll('.flowcard:not(.blank)').length === 4"));
  await step('a project can be chosen, and a wrong path explains itself', async () => { await click('Choose a project'); await fill('Or type its full path', '/nope'); await click('Use this project'); await until('an explanation', text('There is no folder at that path.')); await fill('Or type its full path', project); await click('Use this project'); await until('the project', text('shop')); });
  await step('AI designs a flow, and it can be used', async () => { await fill('Your goal', 'Upgrade a thing'); await click('Design it'); await until('options', text('Pick a flow')); await click('Use this one'); await until('the canvas', `${nodes} === 3`); });
  await step('drafts are approved', async () => { await until('drafts', "/Approve/.test(document.querySelector('.bar').innerText)"); await js("document.querySelector('.bar .jade').click()"); await until('Install', `!!(${find('Install', '.bar')})`); });
  await step('every kind of step can be added, undone and redone', async () => { for (const k of ['Step', 'Check', 'Gate', 'Finish']) await click(k, '.tools'); await until('7 nodes', `${nodes} === 7`); await click('Undo'); await until('6 nodes', `${nodes} === 6`); await click('Redo'); await until('7 nodes', `${nodes} === 7`); await click('Tidy'); for (let i = 0; i < 5; i++) if (await js(`return !!(${find('Undo')})`)) await click('Undo'); await until('3 nodes again', `${nodes} === 3`); });
  await step('a step is edited, duplicated and deleted', async () => { await until('a node', "!!document.querySelector('.react-flow__node[data-id=work]')"); await js("document.querySelector('.react-flow__node[data-id=work]').click()"); await click('Duplicate Do the work'); await until('4 nodes', `${nodes} === 4`); await click('Delete Do the work copy'); await until('3 nodes', `${nodes} === 3`); });
  await step('the flow is renamed, and nothing is lost on reload', async () => { await fill('Flow name', 'Freshen'); await until('the new address', "location.hash.includes('/freshen')"); await js("document.querySelector('.react-flow__node[data-id=work]').click()"); await click('Duplicate Do the work'); w.webContents.reload(); await until('the new name', "document.querySelector('.flowname')?.value === 'Freshen'"); await until('the edit made just before', `${nodes} === 4`); });
  for (const f of ['fix', 'build', 'reshape', 'orient']) await step(`${f}: rehearse to the end, and look at runs`, async () => { await to(`#/flow/${f}/rehearse`); await click('Play it through'); await until('the end', text('That is the end of the flow.'), 20000); await to(`#/flow/${f}/runs`); await until('runs', "!!document.querySelector('.runlist')"); });
  await step('the sample run replays', async () => { await to('#/flow/build/runs'); await until('a timeline', "!!document.querySelector('.timeline .round')"); await js("document.querySelector('.timeline .round').click()"); await wait(2500); });
  await step('a skill is written, kept and drafted by AI', async () => { await to('#/skills'); await click('Write it myself'); await fill('Name', 'Tidy names'); await fill('What it is for', 'Naming'); await fill('What the agent is told', 'Short names.'); await click('Save'); await until('the skill', text('Tidy names')); await fill('Describe a skill', 'names'); await click('Draft it'); await until('a draft', text('House style')); await click('Close'); });
  await step('Taut installs, shows its command, and is removed', async () => { await to('#/install'); await until('Codex found', "/On this computer/.test(document.querySelectorAll('.editor')[1]?.innerText)"); await only(1); await js("document.querySelector('.packed .btn.weld').click()"); await until('installed', "/Installed/.test(document.querySelectorAll('.editor')[1].innerText) && !document.querySelector('.packed .btn.weld').disabled"); if (!fs.existsSync(path.join(home, '.agents/skills/taut-fix/SKILL.md'))) throw new Error('No files'); await click('Remove'); await until('gone', "!/Installed/.test(document.querySelectorAll('.editor')[1].innerText)"); if (fs.existsSync(path.join(home, '.agents/skills/taut-fix'))) throw new Error('Files left'); });
  await step('your own version installs beside it', async () => { await click('Your version'); await fill('Call it', 'shop'); await js("document.querySelectorAll('.packed .rows input:not(:disabled)')[0].click()"); await wait(80); await only(1); await js("document.querySelector('.packed .btn.weld').click()"); await until('installed', "/taut-shop-/.test(document.querySelectorAll('.editor')[1].innerText)"); });
  await step('the guide plays in all five editors', async () => { for (const e of ['claude', 'codex', 'cursor', 'copilot', 'antigravity']) { await to(`#/guide/${e}`); await until('a drawing', "!!document.querySelector('.screen')"); for (let i = 0; i < 5; i++) { await js(`document.querySelectorAll('.walk > ol > li > button:not(.btn)')[${i}].click()`); await wait(120); } } });
  await step('the AI chooser opens and closes', async () => { await to('#/'); await js("document.querySelector('.setup button').click()"); await until('the chooser', text('Who should design with you?')); await click('Close'); });
  await step('light, dark and phone width all draw', async () => { for (const size of [[1280, 800], [390, 800]]) { w.setContentSize(...size); for (const h of ['#/', '#/flow/build', '#/install', '#/guide/codex', '#/skills']) { await to(h); await js("document.querySelector('.bar .icon[aria-label^=Use]').click()"); await wait(350); const over = await js('return document.documentElement.scrollWidth - innerWidth'); if (over > 1) throw new Error(`${h} is ${over}px too wide at ${size[0]}`); } } w.setContentSize(1280, 800); });
  await step('a flow is deleted', async () => { await to('#/'); await click('Delete Freshen'); await click('Delete it'); await until('it to go', "!document.querySelector('[aria-label=\"Open Freshen\"]')"); });
  await step('an empty canvas starts', async () => { await js("document.querySelector('.flowcard.blank').click()"); await until('a canvas', `${nodes} >= 1`); });
}
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  try {
    ({ url } = await serve({ port: 4880 }));
    w = new BrowserWindow({ width: 1280, height: 800, useContentSize: true, show: false, webPreferences: { offscreen: true, sandbox: true } });
    w.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
    w.webContents.on('render-process-gone', (_, d) => errors.push(`The page crashed: ${d.reason}`));
    w.webContents.session.webRequest.onCompleted((d) => { if (d.statusCode >= 500) errors.push(`${d.statusCode} ${d.url}`); });
    await w.loadURL(url); await js("addEventListener('unhandledrejection', (e) => console.error('unhandled: ' + (e.reason?.stack || e.reason))); addEventListener('error', (e) => console.error(e.message))");
    await all(); console.log('All good.'); app.exit(0);
  } catch (e) { console.error(`✗ ${e.message}`); app.exit(1); }
});
