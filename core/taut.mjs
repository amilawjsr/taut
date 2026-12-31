#!/usr/bin/env node
// The runtime that ships inside every published plugin. It holds the flow, so
// the agent does not have to: one card in, one command out.
// Everything it writes stays under ~/.taut (or $TAUT_HOME). Some editors sandbox
// commands and refuse that; then runs go to a private folder in the temp
// directory, which the studio reads too.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { card, digest, fold, newSkills, nodeOf, outs, route, tokens } from './engine.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOME = process.env.TAUT_HOME || path.join(os.homedir(), '.taut');
const SPARE = path.join(os.tmpdir(), `taut-${os.userInfo().username.replace(/[^\w-]/g, '')}`);
// TAUT_NODE is set when Taut lends its own Node to a computer without one.
const SELF = process.env.TAUT_SELF || `${process.env.TAUT_NODE ? `"${process.env.TAUT_NODE}"` : 'node'} "${fileURLToPath(import.meta.url)}"`;
const SAFE = /^[a-z0-9][a-z0-9-]*$/i;

class Say extends Error {}
const stop = (text) => { throw new Say(text); };
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

function runFile(id) {
  if (!SAFE.test(id || '')) stop('That is not a run id.');
  const [main, spare] = [HOME, SPARE].map((d) => path.join(d, 'runs', `${id}.jsonl`));
  return !fs.existsSync(main) && fs.existsSync(spare) ? spare : main;
}
/** Which run a session has open. Kept beside the run, so both survive a sandbox. */
const mark = (s, id, dir = path.dirname(runFile(id))) => { const a = path.join(dir, '..', 'active'); fs.mkdirSync(a, { recursive: true, mode: 0o700 }); fs.writeFileSync(path.join(a, s), id); };
const marks = (s) => [HOME, SPARE].map((d) => path.join(d, 'active', s));

/** Where a new run can be written. Trying is the only honest test inside a sandbox. */
function room() {
  for (const d of [HOME, SPARE]) try {
    const dir = path.join(d, 'runs'), probe = path.join(dir, `.${process.pid}`);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); fs.writeFileSync(probe, ''); fs.rmSync(probe);
    if (d === SPARE && process.getuid && fs.statSync(d).uid !== process.getuid()) continue;
    return dir;
  } catch { /* try the next one */ }
  return stop(`Taut cannot write to ${HOME} from here. Allow this command to run outside the sandbox.`);
}
function load(id) {
  const f = runFile(id);
  if (!fs.existsSync(f)) stop(`There is no run “${id}”. Run: ${SELF} status`);
  const events = [];
  for (const l of fs.readFileSync(f, 'utf8').split('\n')) if (l) { try { events.push(JSON.parse(l)); } catch { /* a torn last line */ } }
  if (events[0]?.e !== 'start' || !events[0].flow) stop(`The record of run “${id}” is damaged. Start the flow again.`);
  return fold(events);
}
const log = (id, ev) => fs.appendFileSync(runFile(id), JSON.stringify({ t: Date.now(), ...ev }) + '\n');

/** Published flows are live: the studio's copy wins over the one in the plugin. */
function findFlow(id) {
  if (!SAFE.test(id || '')) stop('Which flow? Give its name.');
  const pack = readJson(path.join(HERE, '..', 'pack.json')) || {};
  const bundled = readJson(path.join(HERE, '..', 'flows', `${id}.json`));
  const live = SAFE.test(pack.name || '') ? readJson(path.join(HOME, 'published', pack.name, `${id}.json`)) : null;
  const best = live && (!bundled || live.flow.version >= bundled.flow.version) ? live : bundled;
  return best || stop(`This plugin has no flow called “${id}”.`);
}

const opts = (s) => ({ self: SELF, host: s.host, library: s.flow.library || {} });

function enter(s, node) {
  const seq = s.seq + 1;
  const mode = node.kind === 'step' ? (node.where === 'fresh' ? 'fork' : 'inline') : undefined;
  const text = node.kind === 'check' ? '' : card({ ...s, seq }, node, { ...opts(s), mode });
  const skills = mode === 'inline' ? newSkills(s, node, mode) : [];
  log(s.id, { e: 'enter', seq, node: node.id, card: tokens(text), skills });
  return text;
}

function close(s, status) {
  log(s.id, { e: 'end', status });
  if (s.session) for (const f of marks(s.session)) if (fs.existsSync(f)) try { fs.rmSync(f); } catch { /* sandboxed: a finished run is ignored anyway */ }
}

function check(node, cwd) {
  return new Promise((done) => {
    const began = Date.now();
    let buf = '', late = false;
    const env = { ...process.env, CI: '1', NO_COLOR: '1' };
    for (const k of ['ELECTRON_RUN_AS_NODE', 'TAUT_NODE', 'TAUT_SELF']) delete env[k]; // ours, not the project's
    const kid = spawn(node.command, { cwd, shell: true, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'], env });
    const take = (d) => { buf = (buf + d).slice(-200_000); };
    kid.stdout.on('data', take); kid.stderr.on('data', take);
    const kill = () => { late = true; try { process.kill(-kid.pid, 'SIGKILL'); } catch { kid.kill('SIGKILL'); } };
    const timer = setTimeout(kill, (node.timeout || 100) * 1000);
    const end = (code) => {
      clearTimeout(timer);
      const pass = !late && code === 0;
      done({ out: pass ? 'pass' : 'fail', code: late ? 'timeout' : code, ms: Date.now() - began, tail: pass ? '' : digest(buf) });
    };
    kid.on('error', (e) => { buf += e.message; end(127); });
    kid.on('close', end);
  });
}

/** Move past everything that needs no model, and return the next card. */
async function settle(id) {
  const ran = [];
  const say = (text) => [...ran, text].join('\n');
  for (;;) {
    const s = load(id);
    if (s.status === 'stuck') return say(`[${id}] Stuck. Ask the user how to go on. If they want more attempts: ${SELF} allow ${id}`);
    if (s.status !== 'running') return say(`[${id}] This run is over (${s.status}).`);
    if (s.open) {
      const node = nodeOf(s.flow, s.node);
      if (node.kind !== 'check') return say(card(s, node, opts(s)));
      const r = await check(node, s.cwd);
      if (load(id).seq === s.seq) log(id, { e: 'leave', node: node.id, ...r });
      if (r.out === 'pass') ran.push(`“${node.title}” passed.`);
      continue;
    }
    const r = route(s);
    if (r.dead) { close(s, 'stuck'); return say(`[${id}] “${nodeOf(s.flow, s.node).title}” has no thread for “${s.out}”. Tell the user to tie it in the studio.`); }
    if (r.stuck) {
      close(s, 'stuck');
      const f = s.failures.at(-1);
      return say(`[${id}] Stopped: “${r.stuck.title}” already ran ${s.visits[r.stuck.id]} times.` +
        (f ? `\nStill failing: ${f.command}\n${f.tail}` : '') +
        `\nTell the user what you tried and what you think is wrong, then ask how to go on. If they want more attempts: ${SELF} allow ${id}`);
    }
    const text = enter(s, r.to);
    if (r.to.kind === 'end') { close(s, 'finished'); return say(text); }
    if (r.to.kind !== 'check') return say(text);
  }
}

const stdin = () => { try { return fs.readFileSync(0, 'utf8'); } catch { return ''; } };
const at = (ref) => { const [id, seq] = (ref || '').split('.'); return { id, seq: Number(seq) }; };

const commands = {
  async start([name]) {
    const { flow } = findFlow(name);
    const dir = room();
    let id;
    do id = Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstvwxyz23456789'[Math.floor(Math.random() * 30)]).join(''); while (fs.existsSync(runFile(id)));
    fs.writeFileSync(path.join(dir, `${id}.jsonl`), '');
    const session = process.env.CLAUDE_CODE_SESSION_ID || '';
    log(id, { e: 'start', run: id, v: 1, cwd: process.cwd(), session: SAFE.test(session) ? session : '', host: process.env.CLAUDECODE ? 'claude' : 'other', flow });
    if (SAFE.test(session)) mark(session, id);
    const first = flow.nodes.find((n) => n.kind === 'start');
    log(id, { e: 'enter', seq: 0, node: first.id }); log(id, { e: 'leave', node: first.id, out: 'go' });
    return settle(id);
  },

  async done(args) {
    const quiet = args.includes('-q'), piped = args.includes('-');
    const [ref, given] = args.filter((a) => a !== '-q' && a !== '-');
    const { id, seq } = at(ref);
    const s = load(id);
    if (s.status !== 'running' || !s.open || seq !== s.seq) return quiet ? 'Already recorded.' : settle(id);
    const node = nodeOf(s.flow, s.node);
    const list = outs(node).map((o) => o.id);
    const out = given || (list.length === 1 ? list[0] : '');
    if (!list.includes(out)) stop(`Say how it went: ${list.join(' or ')}. Example: ${SELF} done ${ref} ${list[0]}`);
    if (node.kind === 'gate' && s.host === 'claude' && s.session && s.human < s.enteredAt)
      stop('The user has not answered since this gate opened. Ask them, then end your turn and wait.');
    const cap = Math.max(60, node.words || 80) * 9;
    let note = piped ? stdin().trim() : '';
    if (node.handoff?.trim() && !note) stop(`This step hands something on: ${node.handoff}. Pass it with: ${SELF} done ${ref} ${out} - <<'E' … E`);
    if (note.length > cap) note = note.slice(0, cap) + '… [cut to fit]';
    log(id, { e: 'leave', node: node.id, out, note });
    return quiet ? 'Recorded.' : settle(id);
  },

  next: ([id]) => settle(at(id).id),

  card([ref]) {
    const { id, seq } = at(ref);
    const s = load(id);
    if (s.status !== 'running' || !s.open || s.seq !== seq) return 'That step is already finished. Reply “done”.';
    const node = nodeOf(s.flow, s.node);
    return card(s, node, { ...opts(s), mode: node.where === 'fresh' ? 'inside' : 'inline' });
  },

  recall([id, step]) {
    const notes = load(id).notes.filter((n) => !step || n.node === step);
    return notes.map((n) => `${n.title}: ${n.text}`).join('\n') || 'Nothing has been handed on yet.';
  },

  allow([id]) { log(id, { e: 'allow' }); const s = load(id); if (s.session) mark(s.session, id); return settle(id); },
  stop([id]) { const s = load(id); if (s.status === 'running') close(s, 'stopped'); return `[${id}] Stopped.`; },

  status() {
    const list = [HOME, SPARE].flatMap((d) => { try { return fs.readdirSync(path.join(d, 'runs')).filter((f) => f.endsWith('.jsonl')); } catch { return []; } });
    const open = list.flatMap((f) => { try { return [load(f.slice(0, -6))]; } catch { return []; } }).filter((s) => s.status === 'running' && s.cwd === process.cwd());
    return open.map((s) => `[${s.id}] ${s.flow.name}: at “${nodeOf(s.flow, s.node)?.title}”. Continue: ${SELF} next ${s.id}`).join('\n') || 'No open runs in this folder.';
  },

  // Editor hooks. Silent, and free, unless a run is open in this session.
  hook([kind]) {
    const input = JSON.parse(stdin() || '{}');
    if (!SAFE.test(input.session_id || '')) return '';
    const f = marks(input.session_id).find((x) => fs.existsSync(x));
    if (!f) return '';
    const s = load(fs.readFileSync(f, 'utf8').trim());
    if (kind === 'human') { log(s.id, { e: 'human' }); return ''; }
    if (s.status !== 'running') return '';
    const node = nodeOf(s.flow, s.node);
    if (kind === 'resume') {
      const at = s.open ? card(s, node, opts(s)) : `Continue: ${SELF} next ${s.id}`;
      return `A Taut run is open. Earlier hand-offs: ${SELF} recall ${s.id}\n${at}`;
    }
    if (kind === 'stop') {
      if (input.background_tasks?.length || s.nudged === s.seq || (s.open && node.kind === 'gate')) return '';
      log(s.id, { e: 'nudge' });
      return JSON.stringify({ decision: 'block', reason: `Run ${s.id} is still at “${node.title}”. Carry on (${SELF} next ${s.id} shows the card). If you need the user, ask now. If they want to stop: ${SELF} stop ${s.id}` });
    }
    return '';
  },
};

const [cmd, ...rest] = process.argv.slice(2);
try {
  if (!commands[cmd]) stop('Commands: start, done, next, card, recall, allow, stop, status');
  const text = await commands[cmd](rest);
  if (text) console.log(text);
} catch (e) {
  if (cmd === 'hook') process.exit(0); // a hook must never break the session
  if (!(e instanceof Say)) throw e;
  console.log(e.message);
  process.exitCode = 1;
}
