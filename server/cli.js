#!/usr/bin/env node
// `taut` opens the studio. The rest does from a terminal what its buttons do.
import { EDITORS, editors, install, uninstall } from './editors.js';
import { release, serve, VERSION } from './serve.js';
import { firstRun, HOME, store } from './store.js';
import { lendNode, openUrl } from './sys.js';

const HELP = `Taut ${VERSION}. Make skills, stitch them into workflows, run them in your coding agent.

  taut                              Open the studio in your browser
  taut --port 5000 --no-open        Choose the port, or keep the browser closed
  taut editors                      Show which editors are on this computer
  taut install --for claude,codex   Install the ready-made workflows
  taut install taut-mine --for all  Install a plugin you made in the studio
  taut uninstall [name] --for all   Take it out again

Editors: ${Object.keys(EDITORS).join(', ')}
Your skills and workflows live in ${HOME}`;

const args = process.argv.slice(2);
const flag = (n) => { const i = args.findIndex((a) => a === n || a.startsWith(`${n}=`)); if (i < 0) return undefined; const [a] = args.splice(i, 1); return a.includes('=') ? a.slice(n.length + 1) : args.splice(i, 1)[0] || ''; };
const has = (...n) => { const i = args.findIndex((a) => n.includes(a)); if (i < 0) return false; args.splice(i, 1); return true; };
const quit = (m) => { console.error(m); process.exit(1); };

async function pick(list) {
  if (!list) quit(`Say where, for example: --for claude\nEditors: ${Object.keys(EDITORS).join(', ')}, or all`);
  const ids = list === 'all' ? (await editors()).filter((e) => e.here).map((e) => e.id) : list.split(',').filter(Boolean);
  const odd = ids.find((i) => !EDITORS[i]);
  if (odd) quit(`Taut does not know “${odd}”. Editors: ${Object.keys(EDITORS).join(', ')}`);
  return ids.length ? ids : quit('None of the editors Taut knows are on this computer.');
}

async function each(ids, done, go) {
  let bad = 0;
  for (const id of ids) try { await go(id); console.log(`${EDITORS[id].name}: ${done(id)}`); } catch (e) { bad++; console.error(`${EDITORS[id].name}: ${e.message}`); }
  process.exitCode = bad ? 1 : 0;
}

try {
  if (has('--version', '-v')) console.log(VERSION);
  else if (has('--help', '-h', 'help')) console.log(HELP);
  else {
    const port = flag('--port') ?? process.env.PORT, forWho = flag('--for'), dev = has('--dev'), closed = has('--no-open'), [cmd, name = 'taut'] = args;
    if (cmd === 'editors') {
      for (const e of await editors()) console.log(`${e.id.padEnd(12)} ${e.here ? 'here' : 'not found'}${e.cli && e.signedIn ? ', signed in' : ''}`);
    } else if (cmd === 'install') {
      firstRun(); lendNode();
      const ids = await pick(forWho), pack = store.prefs().packs?.[name];
      if (name !== 'taut' && !pack) quit(`There is no plugin called “${name}”. Make it in the studio first: taut`);
      const r = release({ name, flows: pack?.flows, skills: pack?.skills, targets: ids });
      await each(ids, (id) => `installed. Type ${r.out.find((o) => o.target === id).call.join('  ')}`, (id) => install(name, id));
    } else if (cmd === 'uninstall') await each(await pick(forWho), () => 'removed.', (id) => uninstall(name, id));
    else if (cmd) quit(`Taut does not know “${cmd}”.\n\n${HELP}`);
    else {
      const n = port === undefined ? undefined : Number(port);
      if (n !== undefined && !(n > 0 && n < 65536)) quit('--port needs a number.');
      const s = await serve({ port: n, strict: n !== undefined, dev });
      console.log(`Taut is ${s.already ? 'already ' : ''}open at ${s.url}${s.already ? '' : '\nPress Ctrl+C to stop it.'}`);
      if (!closed && !dev) openUrl(s.url);
    }
  }
} catch (e) { quit(e.message); }
