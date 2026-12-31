// Joins two logs: the runtime's (which step was open when) and the editor's own
// transcript (what each model reply cost). Nothing is sent anywhere, and only
// usage numbers and the task line are kept from a transcript.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fold } from '../core/engine.js';
import { HOME } from './store.js';

const RUNS = path.join(HOME, 'runs');
// Sandboxed editors leave their runs here instead; see the runtime.
const SPARE = path.join(os.tmpdir(), `taut-${os.userInfo().username.replace(/[^\w-]/g, '')}`, 'runs');
const where = (id) => [RUNS, SPARE].map((d) => path.join(d, `${id}.jsonl`)).find((f) => fs.existsSync(f)) || path.join(RUNS, `${id}.jsonl`);
const CLAUDE = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const CODEX = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
const zero = () => ({ setup: 0, read: 0, wrote: 0, reread: 0, replies: 0 });
const add = (a, b) => { for (const k of Object.keys(a)) a[k] += b[k] || 0; return a; };

const lines = (f) => fs.readFileSync(f, 'utf8').split('\n').flatMap((l) => { if (!l) return []; try { return [JSON.parse(l)]; } catch { return []; } });
const ls = (d) => { try { return fs.readdirSync(d); } catch { return []; } };

/** The transcript of the session a run belongs to, plus its subagents'. */
function claudeFiles(session) {
  for (const p of ls(path.join(CLAUDE, 'projects'))) {
    const dir = path.join(CLAUDE, 'projects', p), main = path.join(dir, `${session}.jsonl`);
    if (fs.existsSync(main)) {
      const sub = path.join(dir, session, 'subagents');
      const helpers = ls(sub).flatMap((f) => (path.extname(f) === '.jsonl' ? [`${sub}${path.sep}${f}`] : []));
      return [main, ...helpers];
    }
  }
  return [];
}

function promptText(e) {
  const c = e.message?.content;
  if (typeof c === 'string') return c;
  if (!Array.isArray(c) || c.some((x) => x.type === 'tool_result')) return '';
  return c.map((x) => x.text || '').join(' ');
}

/** One entry per model reply: { t, setup, read, wrote, reread, model, sub }. */
export function claudeReplies(files) {
  const replies = [], prompts = [];
  files.forEach((f, i) => {
    const byId = new Map();
    for (const e of lines(f)) {
      const t = Date.parse(e.timestamp);
      if (e.type === 'user' && !i && !e.isMeta) {
        const text = promptText(e);
        if (text) prompts.push({ t, text });
      }
      const u = e.type === 'assistant' && e.message?.usage;
      if (!u || e.message.model === '<synthetic>') continue;
      // A reply is logged once per content block; the last line has the final count.
      const had = byId.get(e.message.id);
      byId.set(e.message.id, {
        t: had?.t ?? t, sub: i > 0, model: e.message.model,
        read: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0),
        wrote: Math.max(had?.wrote || 0, u.output_tokens || 0),
        reread: u.cache_read_input_tokens || 0, setup: 0, replies: 1,
      });
    }
    const list = [...byId.values()];
    // The first reply in a thread also pays for the editor's own prompt and tools.
    if (list[0]) { list[0].setup = list[0].read; list[0].read = 0; }
    replies.push(...list);
  });
  return { replies: replies.sort((a, b) => a.t - b.t), prompts };
}

export function codexReplies(file) {
  const replies = [], prompts = [];
  for (const e of lines(file)) {
    const p = e.payload || {}, t = Date.parse(e.timestamp);
    if (e.type === 'event_msg' && p.type === 'user_message') prompts.push({ t, text: p.message || '' });
    const u = e.type === 'event_msg' && p.type === 'token_count' && p.info?.last_token_usage;
    if (u) replies.push({ t, setup: 0, read: u.input_tokens - (u.cached_input_tokens || 0), wrote: u.output_tokens, reread: u.cached_input_tokens || 0, replies: 1 });
  }
  if (replies[0]) { replies[0].setup = replies[0].read; replies[0].read = 0; }
  return { replies, prompts };
}

function codexFile(s) {
  const d = new Date(s.startedAt), pad = (n) => String(n).padStart(2, '0');
  const dir = path.join(CODEX, 'sessions', String(d.getFullYear()), pad(d.getMonth() + 1), pad(d.getDate()));
  return ls(dir).map((f) => path.join(dir, f)).find((f) => {
    if (fs.statSync(f).mtimeMs < s.startedAt) return false;
    const meta = lines(f)[0];
    return meta?.payload?.cwd === s.cwd && Date.parse(meta.timestamp) <= s.startedAt;
  });
}

/** Give each reply to the step that was open when it was made. */
export function attribute(visits, replies, endedAt, prompts = []) {
  const steps = visits.map((p) => ({ ...p, use: zero(), models: [] }));
  const cut = endedAt ? prompts.find((p) => p.t > endedAt)?.t ?? Infinity : Infinity;
  for (const r of replies) {
    if (r.t >= cut) continue;
    let hit = null;
    for (const s of steps) if (s.at <= r.t) hit = s;
    if (!hit) continue;
    add(hit.use, r);
    if (r.model && !hit.models.includes(r.model)) hit.models.push(r.model);
  }
  return steps;
}

export function readRun(id) {
  const s = fold(lines(where(id)));
  if (!s.flow) return null;
  let source = null, log = { replies: [], prompts: [] }, files = [];
  if (s.session) {
    files = claudeFiles(s.session);
    if (files.length) { log = claudeReplies(files); source = 'claude'; }
  } else {
    const f = codexFile(s);
    if (f) { files = [f]; log = codexReplies(f); source = 'codex'; }
  }
  const steps = attribute(s.path, log.replies, s.endedAt, log.prompts);
  const asked = log.prompts.filter((p) => p.t <= s.startedAt + 5000).at(-1)?.text || '';
  const task = (asked.match(/<command-args>([\s\S]*?)<\/command-args>/)?.[1] ?? asked.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 160);
  const quiet = s.status === 'running' && Date.now() - s.last > 30 * 60_000;
  const run = {
    id, flow: s.flow, status: quiet ? 'left' : s.status, startedAt: s.startedAt, endedAt: s.endedAt || null, last: s.last,
    cwd: s.cwd, host: s.host, node: s.node, open: s.open,
    waiting: s.open && s.flow.nodes.find((n) => n.id === s.node)?.kind === 'gate',
    steps, total: steps.reduce((a, p) => add(a, p.use), zero()), task, source,
    instructions: steps.reduce((a, p) => a + (p.card || 0), 0),
  };
  return { run, files };
}

const cache = new Map();
const stamp = (files) => files.map((f) => { try { const s = fs.statSync(f); return `${s.size}:${s.mtimeMs}`; } catch { return ''; } }).join();

/** The temp folder is not forever: bring finished runs home. */
function keepSpare() {
  if (process.env.TAUT_HOME) return;
  for (const f of ls(SPARE)) if (f.endsWith('.jsonl') && !fs.existsSync(path.join(RUNS, f))) try {
    const from = path.join(SPARE, f);
    if (fold(lines(from)).status !== 'running') { fs.copyFileSync(from, path.join(RUNS, f)); fs.rmSync(from); }
  } catch { /* next time */ }
}

export function listRuns() {
  keepSpare();
  return ls(RUNS).concat(process.env.TAUT_HOME ? [] : ls(SPARE)).filter((f) => f.endsWith('.jsonl')).flatMap((f) => {
    const id = f.slice(0, -6), full = where(id);
    try {
      const had = cache.get(id);
      if (had && had.run.status !== 'running' && had.key === stamp([full, ...had.files])) return [had.run];
      const got = readRun(id);
      if (!got) return [];
      cache.set(id, { ...got, key: stamp([full, ...got.files]) });
      return [got.run];
    } catch (e) { console.error(`Could not read run ${id}: ${e.message}`); return []; }
  }).sort((a, b) => b.startedAt - a.startedAt);
}

export function watchRuns(cb) {
  fs.mkdirSync(RUNS, { recursive: true });
  let timer;
  const on = () => { clearTimeout(timer); timer = setTimeout(cb, 120); };
  fs.watch(RUNS, on);
  try { fs.mkdirSync(SPARE, { recursive: true, mode: 0o700 }); fs.watch(SPARE, on); } catch { /* polling still covers it */ }
}
