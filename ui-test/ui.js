// Clicks through every screen like a person would, and fails on any error: npx electron ui.js
// Uses a throwaway home and a stand-in AI, so it needs no accounts and touches no editors.
import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'taut-ui-'));
Object.assign(process.env, { HOME: home, TAUT_HOME: path.join(home, '.taut') });
fs.mkdirSync(path.join(home, '.codex')); // Codex is "here"
const project = path.join(home, 'shop'); fs.mkdirSync(project); fs.writeFileSync(path.join(project, 'package.json'), '{"scripts":{"test":"node --test"}}');
app.setPath('userData', path.join(home, 'electron'));

const skill = (id, name) => ({ id, name, about: `About ${name}.`, body: `Do ${name} well.` });
const flow = (name, uses) => ({ name, about: 'Made by the stand-in.', nodes: [{ id: 'start', kind: 'start', title: 'Start' }, { id: 'work', kind: 'step', title: 'Do the work', goal: 'It works.', done: 'Seen.', skills: uses }, { id: 'end', kind: 'end', title: 'Finish', report: 'What changed.' }], edges: [{ from: 'start', out: 'go', to: 'work' }, { from: 'work', out: 'done', to: 'end' }] });
const answers = {
  'Design 2 genuinely': { options: [{ angle: 'Lean.', skills: [skill('read-the-notes', 'Read the notes')], flow: flow('Upgrade', ['read-the-notes']) }, { angle: 'Careful.', skills: [], flow: flow('Prove', []) }] },
  'Write a set of 6': { options: ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot'].map((n) => ({ angle: 'Often.', skill: skill('', n) })) },
  'Change it as asked': { options: [{ angle: 'Renamed.', flow: flow('Freshen', []) }] },
  'Return 2 versions': { options: [{ angle: 'Short.', skill: skill('', 'House style') }, { angle: 'Strict.', skill: skill('', 'House rules') }] },
};
const fake = path.join(home, 'ai.mjs');
fs.writeFileSync(fake, `let t='';for await(const c of process.stdin)t+=c;const a=${JSON.stringify(answers)};console.log(JSON.stringify(a[Object.keys(a).find((k)=>t.includes(k))]));`);
const node = process.env.npm_node_execpath || 'node';
process.env.TAUT_AI_CMD = `"${node}" "${fake}"`;

const { serve } = await import('../server/serve.js');
const errors = [], wait = (ms) => new Promise((r) => setTimeout(r, ms));
let w, url;
const js = (code) => w.webContents.executeJavaScript(`(async () => { ${code} })()`);
// Counts only time spent awake: a laptop that naps in the middle has not failed.
const until = async (what, code, ms = 9000) => { let spent = 0, last = Date.now(); for (;;) { const v = await js(`return ${code}`).catch(() => null); if (v) return v; spent += Math.min(Date.now() - last, 500); last = Date.now(); if (spent > ms) { fs.writeFileSync(path.join(os.tmpdir(), 'taut-ui-failed.png'), (await w.webContents.capturePage()).toPNG()); throw new Error(`Never happened: ${what}`); } await wait(80); } };
const find = (t, scope = 'body') => `[...document.querySelectorAll('${scope} :is(button, a, label, summary, [role=radio])')].find((b) => !b.disabled && b.offsetParent && ((b.getAttribute('aria-label') || '') === ${JSON.stringify(t)} || b.innerText.trim().split('\\n').some((l) => l.trim() === ${JSON.stringify(t)})))`;
const click = async (t, scope) => { await until(`a button “${t}”`, `!!(${find(t, scope)})`); await js(`(${find(t, scope)}).click()`); await wait(120); };
const fill = async (label, value) => { await until(`a field “${label}”`, `!!document.querySelector('[aria-label="${label}"]') || [...document.querySelectorAll('label')].some((l) => l.innerText.startsWith('${label}'))`); await js(`const e = document.querySelector('[aria-label="${label}"]') || [...document.querySelectorAll('label')].find((l) => l.innerText.startsWith('${label}')).querySelector('input, textarea'); e.focus(); Object.getOwnPropertyDescriptor(e.constructor.prototype, 'value').set.call(e, ${JSON.stringify(value)}); e.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 60)); e.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); e.blur();`); };
const only = async (n) => { for (let i = 0; i < 6; i++) { await js(`const b = document.querySelectorAll('.editor-pick')[${i}]; if ((b.getAttribute('aria-checked') === 'true') !== (${i} === ${n})) b.click()`); await wait(60); } };
const text = (t) => `document.body.innerText.includes(${JSON.stringify(t)})`;
const nodes = "document.querySelectorAll('.react-flow__node').length", to = async (h) => { await js(`location.hash = '${h}'`); await wait(250); };
const step = async (name, go) => { const n = errors.length; await go(); await wait(150); if (errors.length > n) throw new Error(`${name}: ${errors.slice(n).join('\n')}`); console.log(`✓ ${name}`); };

// On a narrow screen the skill tray starts folded.
const tray = async () => { await until('the tray', "!!document.querySelector('.tray')"); await js("document.querySelector('.tray [aria-expanded=false]')?.click()"); };
const pressed = (n) => `document.querySelectorAll('.chain .link:not(.gate, .check)').length === ${n}`;

/** Do every step of every lesson: by its own “do it” button where there is one, by hand where there is not. */
const coach = "document.querySelector('.coachcard')", said = `${coach}?.querySelector('h2')?.innerText`;
async function course() {
  await js("location.hash = '#/'"); await click('Show me, step by step');
  const hand = {
    'Choose your editors': () => only(1),
    'Sew it in': () => js("document.querySelector('.packed > .btn.weld').click()"),
  };
  const names = ['Connect your AI', 'Make a skill', 'Stitch a workflow', 'Change it on the canvas', 'Try it for free', 'Put it in your editor', 'Run it and look back'], stops = [3, 5, 6, 6, 3, 4, 3];
  for (const [l, name] of names.entries()) {
    for (let n = 1; n <= stops[l]; n++) {
      const mark = `${name}, step ${n} of ${stops[l]}`; await until(mark, `${coach}?.innerText.includes(${JSON.stringify(mark)})`);
      const title = await js(`return ${said}`);
      await until(`${mark}: the thing it points at`, "document.querySelector('.ring')?.style.opacity === '1'"); await wait(500);
      const off = await js("const r = document.querySelector('.ring').getBoundingClientRect(), k = document.querySelector('.coachcard').getBoundingClientRect(); return (k.left < 0 || k.top < 0 || k.right > innerWidth + 1 || k.bottom > innerHeight + 1) ? 'the card is off the screen' : (r.bottom < 0 || r.top > innerHeight) ? 'it points off the screen' : ''"); if (off) throw new Error(`${mark}: ${off}`);
      if (process.env.SHOTS) fs.writeFileSync(path.join(process.env.SHOTS, `${l + 1}-${n}.png`), (await w.webContents.capturePage()).toPNG());
      if (hand[title]) await hand[title]();
      else await js(`${coach}.querySelector('.coach-end .btn:not(.quiet, .weld)')?.click()`);
      if (title === 'Watch it run to the end') await until('the offer to play it to rest while it plays', `[...${coach}.querySelectorAll('.coach-end .btn')].some((b) => b.disabled && b.innerText === 'Playing…')`);
      // It moves on by itself once the step is done; otherwise Next opens.
      await until(`${mark}: moving on`, `(() => { const c = ${coach}; if (!c) return false; if (c.classList.contains('end') || !c.innerText.includes(${JSON.stringify(mark)})) return true; if (c.classList.contains('won')) return false; const b = c.querySelector('.coach-end .btn.weld'); if (b && !b.disabled) { ${['Sew it in', 'Nothing is final'].includes(title) ? '' : 'b.click();'} } return false; })()`, 24000);
    }
    await until(`${name}: the end`, `!!document.querySelector('.coachcard.end')`);
    if (l < 6) await js("document.querySelector('.coachcard.end .btn.weld').click()");
  }
  await until('the whole course', text('You know all of Taut')); if (process.env.SHOTS) { await wait(500); fs.writeFileSync(path.join(process.env.SHOTS, 'end.png'), (await w.webContents.capturePage()).toPNG()); }
  await click('See your cloth'); await until('the start page', "location.hash === '#/' && !document.querySelector('.coach')");
}

async function all() {
  await step('the start page shows the four stages', async () => { await until('stages', "document.querySelectorAll('.path .stage').length === 4"); await click('your command is connected'); await until('AI tools', "document.querySelectorAll('.mind').length === 6"); });
  await step('an AI that is not here says how to get it', async () => { if (await js("const b = document.querySelector('.mind.off button'); b?.click(); return !!b")) await until('steps', "!!document.querySelector('.fixit .copy') && /Check again/.test(document.querySelector('.fixit').innerText)"); await click('Close'); });
  await step('every page of the menu opens', async () => { for (const [t, h] of [['Skills', 'Skills'], ['Workflows', 'Workflows'], ['Use it', 'Put it in your editor'], ['Guide', 'How Taut works'], ['Start', 'Teach your coding agent how you work']]) { await click(t, '.bar'); await until(h, `document.querySelector('h1')?.innerText.replace(/\\s+/g, ' ') === ${JSON.stringify(h)}`); } });
  await step('a project can be chosen, and a wrong path explains itself', async () => { await click('Choose a project (optional)'); await fill('Or type its full path', '/nope'); await click('Use this project'); await until('an explanation', text('There is no folder at that path.')); await fill('Or type its full path', project); await click('Use this project'); await until('the project', text('shop')); });
  await step('a skill is written, and saves itself when changed', async () => { await to('#/skill/new'); await fill('Name', 'Tidy names'); await fill('What it is for', 'Naming'); await fill('What the agent should do', 'Short names.'); await click('Save skill'); await until('its own page', "location.hash === '#/skill/tidy-names'"); await fill('What the agent should do', 'Short, plain names.'); w.webContents.reload(); await until('the change', "[...document.querySelectorAll('.sheet textarea')].some((t) => t.value === 'Short, plain names.')"); });
  await step('AI rewrites a skill', async () => { await click('Make it shorter'); await until('versions', text('House style')); await click('Use this one'); await until('the new text', "[...document.querySelectorAll('.sheet textarea')].some((t) => t.value === 'Do House style well.')"); });
  await step('AI writes six skills, and two become a workflow', async () => {
    await to('#/skills'); await fill('Describe a skill', 'ship a change'); await click('Draft a set of six'); await until('six', "document.querySelectorAll('.set label').length === 6"); await until('them side by side', "document.querySelectorAll('.set label')[1].getBoundingClientRect().top === document.querySelectorAll('.set label')[0].getBoundingClientRect().top");
    for (const i of [2, 3, 4, 5]) { await js(`document.querySelectorAll('.set input')[${i}].click()`); await wait(40); }
    await click('Keep 2 and stitch them'); await until('two in the chain', pressed(2)); await click('Cold read', '.stitch'); await until('three', pressed(3));
    await fill('Name', 'Ship it'); await click('Stitch it together'); await until('the canvas', `${nodes} === 7`); if (await js("return !!document.querySelector('.bar .jade')")) throw new Error('What a person made should not need approval');
  });
  await step('a new page offers its lesson once, and forgets it when told', async () => { await until('the offer', "/First time here/.test(document.querySelector('.nudge')?.innerText)"); await click('Not now'); await until('it to go', "!document.querySelector('.nudge')"); await to('#/flows'); await until('the offer for this page', "!!document.querySelector('.nudge')"); await to('#/flow/ship-it'); await wait(1700); if (await js("return !!document.querySelector('.nudge')")) throw new Error('It asked twice'); if (await js("return document.querySelectorAll('main').length") !== 1) throw new Error('Two pages at once'); });
  await step('a skill is stitched in from the tray', async () => { await tray(); await click('Stitch in Explain it'); await until('8 nodes', `${nodes} === 8`); await click('Undo'); await until('7 nodes', `${nodes} === 7`); });
  await step('AI designs a workflow with its own new skill', async () => { await to('#/'); await fill('Describe the job', 'Upgrade a thing'); await click('Build it for me'); await until('options', text('Pick a workflow')); await click('Use this one'); await until('the canvas', `${nodes} === 3`); await tray(); await until('the new skill', "/Read the notes/.test(document.querySelector('.tray').innerText)"); });
  await step('what AI wrote waits for a yes', async () => { await until('drafts', "!!document.querySelector('.bar .jade')"); await js("document.querySelector('.bar .jade').click()"); await until('Use it', `!!(${find('Use it', '.bar')})`); });
  await step('every kind of step can be added, undone and redone', async () => { for (const k of ['Step', 'Check', 'Gate', 'Finish']) await click(k, '.tools'); await until('7 nodes', `${nodes} === 7`); await click('Undo'); await until('6 nodes', `${nodes} === 6`); await click('Redo'); await until('7 nodes', `${nodes} === 7`); await click('Tidy'); for (let i = 0; i < 5; i++) if (await js(`return !!(${find('Undo')})`)) await click('Undo'); await until('3 nodes again', `${nodes} === 3`); });
  await step('a step is edited, duplicated and deleted', async () => { await until('a node', "!!document.querySelector('.react-flow__node[data-id=work]')"); await js("document.querySelector('.react-flow__node[data-id=work]').click()"); await click('Duplicate Do the work'); await until('4 nodes', `${nodes} === 4`); await click('Delete Do the work copy'); await until('3 nodes', `${nodes} === 3`); });
  await step('the workflow is renamed, and nothing is lost on reload', async () => { await fill('Workflow name', 'Freshen'); await until('the new address', "location.hash.includes('/freshen')"); await js("document.querySelector('.react-flow__node[data-id=work]').click()"); await click('Duplicate Do the work'); w.webContents.reload(); await until('the new name', "document.querySelector('.flowname')?.value === 'Freshen'"); await until('the edit made just before', `${nodes} === 4`); });
  await step('AI changes a workflow in words', async () => { await fill('Describe a change', 'make it lean'); await click('Ask for this change'); await until('a change', text('Pick a change')); await click('Use this one'); await until('3 nodes', `${nodes} === 3`); });
  for (const f of ['fix', 'build', 'reshape', 'orient', 'ship-it']) await step(`${f}: try it to the end, and look at its history`, async () => { await to(`#/flow/${f}/rehearse`); await click('Play it through'); await until('the end', text('That is the end of the workflow.'), 20000); await to(`#/flow/${f}/runs`); await until('runs', "!!document.querySelector('.runlist')"); });
  await step('the sample run replays', async () => { await to('#/flow/build/runs'); await until('a timeline', "!!document.querySelector('.timeline .round')"); await js("document.querySelector('.timeline .round').click()"); await wait(2500); });
  await step('Taut installs, shows its command, and is removed', async () => { await to('#/install'); await until('Codex found', "/On this computer/.test(document.querySelectorAll('.editor')[1]?.innerText)"); await only(1); await until('the command before installing', text('Then you type this')); await js("document.querySelector('.packed .btn.weld').click()"); await until('installed', "/Installed/.test(document.querySelectorAll('.editor')[1].innerText) && !document.querySelector('.packed .btn.weld').disabled"); await until('the command', `${text('Now type this')} && ${text('$taut-fix')}`); if (!fs.existsSync(path.join(home, '.agents/skills/taut-fix/SKILL.md'))) throw new Error('No files'); await click('Remove'); await until('gone', "!/Installed/.test(document.querySelectorAll('.editor')[1].innerText)"); if (fs.existsSync(path.join(home, '.agents/skills/taut-fix'))) throw new Error('Files left'); });
  await step('the Install button stays in view in small windows', async () => { for (const size of [[1280, 800], [1024, 600], [390, 700]]) { w.setContentSize(...size); await to('#/install/skill/tidy-names'); await until(`the Install button in view at ${size}`, "(() => { const b = document.querySelector('.packed .btn.weld')?.getBoundingClientRect(); return b && innerWidth === " + size[0] + " && b.top >= 0 && b.bottom <= innerHeight; })()"); } w.setContentSize(Number(process.env.WIDTH) || 1280, 800); });
  await step('a plugin of your own installs, with a skill that has its own command', async () => { await to('#/install/skill/tidy-names'); await fill('Name your plugin', 'shop'); await only(1); await js("document.querySelector('.packed .btn.weld').click()"); await until('installed', "/taut-shop-/.test(document.querySelectorAll('.editor')[1].innerText)"); if (!fs.existsSync(path.join(home, '.agents/skills/taut-shop-tidy-names/SKILL.md'))) throw new Error('No skill'); });
  await step('when an install fails, the reason stays on screen', async () => { const n = errors.length; fs.mkdirSync(path.join(home, '.agents/skills/taut-clash-tidy-names'), { recursive: true }); await to('#/install'); await click('My own plugin'); await fill('Name your plugin', 'clash'); await js("document.querySelectorAll('.sees summary').forEach((s) => s.click())"); await click('Tidy names', '.sees'); await only(1); await js("document.querySelector('.packed .btn.weld').click()"); await until('the reason', text('that Taut did not make')); await wait(1200); if (!await js(`return ${text('that Taut did not make')}`)) throw new Error('The reason vanished'); const refused = errors.findIndex((e, i) => i >= n && /^502 .*\/api\/install$/.test(e)); if (refused < 0) throw new Error('The install was not refused'); errors.splice(refused, 1); });
  await step('the guide plays in all six editors', async () => { for (const e of ['claude', 'codex', 'cursor', 'copilot', 'antigravity', 'grok']) { await to(`#/guide/${e}`); await until('a drawing', "!!document.querySelector('.screen')"); for (let i = 0; i < 5; i++) { await js(`document.querySelectorAll('.walk > ol > li > button:not(.btn)')[${i}].click()`); await wait(80); } } });
  await step('light, dark and phone width all draw', async () => { for (const size of [[1280, 800], [390, 800]]) { w.setContentSize(...size); for (const h of ['#/', '#/skills', '#/skill/plan-first', '#/flows', '#/new', '#/flow/build', '#/install', '#/guide/codex']) { await to(h); await js("document.querySelector('.bar .icon[aria-label^=Use]').click()"); await wait(300); const over = await js('return document.documentElement.scrollWidth - innerWidth'); if (over > 1) throw new Error(`${h} is ${over}px too wide at ${size[0]}`); } } w.setContentSize(1280, 800); });
  await step('a workflow and a skill are deleted', async () => { await to('#/flows'); await click('Delete Freshen'); await click('Delete it'); await until('it to go', "!document.querySelector('[aria-label=\"Open Freshen\"]')"); await to('#/skill/bravo'); await click('Delete', '.sheet'); await js("document.querySelector('.modal .madder').click()"); await until('it to go', "location.hash === '#/skills' && !document.querySelector('[aria-label=\"Edit Bravo\"]')"); });
  await step('the whole walkthrough can be done, step by step', course);
  await step('a lesson survives a reload, and can be left', async () => { await click('Show me how'); await until('a lesson', `!!${coach}`); w.webContents.reload(); await until('the same lesson', `!!${coach}`); await click('Leave the walkthrough'); await until('it to go', "!document.querySelector('.coach')"); });
  await step('an empty canvas starts', async () => { await to('#/new'); await click('Start from an empty canvas'); await until('a canvas', `${nodes} >= 1`); });
}
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  try {
    if (process.env.ONLY) process.env.PORT ||= 4882;
    ({ url } = await serve({ port: Number(process.env.PORT) || 4880 }));
    w = new BrowserWindow({ width: Number(process.env.WIDTH) || 1280, height: 800, useContentSize: true, show: false, webPreferences: { offscreen: true, sandbox: true } });
    w.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
    w.webContents.on('render-process-gone', (_, d) => errors.push(`The page crashed: ${d.reason}`));
    w.webContents.session.webRequest.onCompleted((d) => { if (d.statusCode >= 500) errors.push(`${d.statusCode} ${d.url}`); });
    await w.loadURL(url); await js("addEventListener('unhandledrejection', (e) => console.error('unhandled: ' + (e.reason?.stack || e.reason))); addEventListener('error', (e) => console.error(e.message))");
    await (process.env.ONLY === 'course' ? step('the whole walkthrough', course) : all()); console.log('All good.'); app.exit(0);
  } catch (e) { console.error(`✗ ${e.message}`); app.exit(1); }
});
