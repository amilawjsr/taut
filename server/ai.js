// Asks the coding agent the user already has. No API key, no extra account.
// TAUT_AI_CMD swaps in any command that reads a prompt on stdin and prints JSON.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { problems } from '../core/engine.js';
import { layout } from '../core/layout.js';
import { EDITORS, editors } from './editors.js';
import { okId, store } from './store.js';
import { run } from './sys.js';

const str = { type: 'string' }, list = (items) => ({ type: 'array', items });
const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });

const stepShape = {
  title: str, goal: str, rules: list(str), done: str, handoff: str, words: { type: 'integer' }, budget: { type: 'integer' },
  where: { type: 'string', enum: ['here', 'fresh'] }, tier: { type: 'string', enum: ['light', 'standard', 'deep'] }, skills: list(str),
};
const node = obj({
  id: str, kind: { type: 'string', enum: ['start', 'step', 'check', 'gate', 'end'] }, ...stepShape,
  reads: list(str), outcomes: list(obj({ id: str, when: str })), command: str, show: str, report: str,
}, ['id', 'kind', 'title']);
const flowShape = obj({ name: str, about: str, nodes: list(node), edges: list(obj({ from: str, out: str, to: str })) });

const skillShape = obj({ id: str, name: str, about: str, body: str });
const SKILL = 'A skill is a short piece of know-how for one kind of work, given to the agent as plain text when a step uses it. Its "name" is 2-3 words. "about" is one line saying what it is for. "body" is under 110 words, says how to do the work well here, and leaves out what a capable model does unasked.';

const MODEL = `Taut runs a coding agent through a flow, one step at a time. A small local program holds the flow; the agent only ever sees the card for its current step, so every word on a card is paid for in tokens.

Node kinds:
- start: exactly one, id "start", exit "go".
- step: the agent works. "goal" is one sentence saying what must be true afterwards. "rules" are 0-3 short limits a capable model would not follow unasked. "done" is an observable finish line. "handoff" names what later steps need ("" if nothing), "words" caps it. "where": "here" runs in the main thread; "fresh" runs in a new subagent that sees only its card, best for wide reading or an unbiased review, but costs a subagent's startup. "tier" matters only for fresh. "reads": ids of earlier steps whose hand-off a fresh step needs. "budget": tokens of new reading and writing, 3000-40000. "outcomes": only when the step must choose; ids like "small"; "when" says when to pick it. Without outcomes the exit is "done".
- check: the program runs a shell command itself; a pass costs no tokens. Exits "pass" and "fail". Prefer a check to asking the agent to verify something a command can verify.
- gate: a person decides. "show" says what to put in front of them. Exits "approve" and "changes".
- end: "report" says what to tell the user.

Every exit of every node needs exactly one edge {from, out, to}. Loops are fine; the program stops them after 3 passes. Ids are lowercase with dashes. Titles are 2-4 plain words that start with a verb. A flow's "name" is one or two capitalised words, like "Upgrade"; "about" is one line.

Write like a senior engineer talking to a peer: plain, specific, no filler, no shouting, no role-play. Never tell the agent things it already does well.`;

const slim = (f) => ({
  name: f.name, about: f.about,
  nodes: f.nodes.map(({ x, y, status, history, ...n }) => n),
  edges: f.edges.map(({ from, out, to }) => ({ from, out, to })),
});

const context = (repo, skills) => [
  repo
    ? `The repository uses ${repo.stack.join(', ') || 'an unknown stack'}. Commands found in it: ${repo.commands.join(' | ') || 'none'}. Use only these in checks.`
    : 'No repository is selected. For checks use the most common command for the task, such as "npm test".',
  skills?.length ? `Skills you may attach by id: ${skills.map((s) => `${s.id} (${s.about})`).join('; ')}. At most two per step.` : '',
].join('\n');

const tasks = {
  flows: ({ goal, repo, skills, use }) => ({
    schema: obj({ options: list(obj({ angle: str, skills: list(skillShape), flow: flowShape })) }),
    prompt: `Design 2 genuinely different workflows for this goal:\n<goal>${goal}</goal>\n\nMake them differ in shape, not wording: one is the leanest thing that works, the other proves more before it trusts itself or involves the person more. "angle" says in under 12 words what you get and what it costs. 3 to 8 nodes each.\n${use?.length ? `The person picked these skills to stitch together. Give each one its own step, in a sensible order, and attach it there: ${use.join(', ')}. Add only the checks and gates the goal needs. "skills" is [].` : `Workflows are stitched from skills. Attach an existing skill where one fits. Where the work needs know-how none of them has, write it as a new skill in "skills" and attach it by its id: at most 3 per workflow, ids lowercase with dashes. ${SKILL}`}\n${context(repo, skills)}`,
  }),
  edit: ({ flow, ask, repo, skills }) => ({
    schema: obj({ options: list(obj({ angle: str, flow: flowShape })) }),
    prompt: `Here is a flow:\n${JSON.stringify(slim(flow))}\n\nChange it as asked:\n<ask>${ask}</ask>\n\nReturn 2 ways to do it. Return whole flows. Keep the ids and text of nodes you do not need to change. "angle" says in under 12 words how this one does it.\n${context(repo, skills)}`,
  }),
  step: ({ flow, node: id, ask, repo, skills }) => ({
    schema: obj({ options: list(obj({ angle: str, step: obj(stepShape) })) }),
    prompt: `Here is a flow:\n${JSON.stringify(slim(flow))}\n\nRewrite the step "${id}" three ways: one as lean as possible, one that demands more proof, and one that takes a different approach to the same goal.${ask ? `\nAll three must address this:\n<ask>${ask}</ask>` : ''}\n"angle" says in under 12 words why someone would pick it. Do not repeat work other steps already do.\n${context(repo, skills)}`,
  }),
  skill: ({ skill, ask, repo }) => ({
    schema: obj({ options: list(obj({ angle: str, skill: obj({ name: str, about: str, body: str }) })) }),
    prompt: `${skill?.body ? `Here is a skill:\n${JSON.stringify({ name: skill.name, about: skill.about, body: skill.body })}\n\nImprove it.` : 'Write a new skill.'}\n<ask>${ask || 'Make it sharper and shorter.'}</ask>\n\nReturn 2 versions. ${SKILL} "angle" says in under 12 words how this version differs.\n${context(repo)}`,
  }),
  skills: ({ ask, repo, skills }) => ({
    schema: obj({ options: list(obj({ angle: str, skill: obj({ name: str, about: str, body: str }) })) }),
    prompt: `Write a set of 6 different skills for this:\n<ask>${ask}</ask>\n\nTogether they should cover the job from start to finish, so they can be stitched into one workflow in the order you list them. Each does one thing and none overlap. ${SKILL} "angle" says in under 8 words when to reach for it.\n${skills?.length ? `They already have these, so do not repeat them: ${skills.map((s) => s.name).join(', ')}.` : ''}\n${context(repo)}`,
  }),
};

/** Some models insist that every field is present, so optional ones may be null. */
export function strict(s) {
  if (s.type === 'array') return { ...s, items: strict(s.items) };
  if (s.type !== 'object') return s;
  const properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, s.required.includes(k) ? strict(v) : { anyOf: [strict(v), { type: 'null' }] }]));
  return { ...s, properties, required: Object.keys(properties) };
}
const json = (t) => JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
const ALONE = 'Answer from this message alone. Do not open files or run commands.';
const lines = (t) => t.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
/** Work in an empty folder, so the tool never picks up a project's own instructions. */
async function inTemp(go) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'taut-ai-'));
  try { return await go(dir); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const whole = (prompt, schema) => `${MODEL}\n\n${ALONE}\n\n${prompt}\n\nReply with JSON only, matching this schema:\n${JSON.stringify(schema)}`;
const model = (flag) => (process.env.TAUT_AI_MODEL ? [flag, process.env.TAUT_AI_MODEL] : []);

/** Each editor's own command-line tool, used with the account the person signed in with. */
export const DESIGNERS = {
  async antigravity(bin, prompt, schema, signal) {
    return inTemp(async (dir) => {
      const file = path.join(dir, 'schema.json');
      fs.writeFileSync(file, JSON.stringify(schema));
      // Prompts go in on stdin, so a long one never meets the system's limit on arguments.
      const input = `${JSON.stringify({ event: 'user', message: { content: `${MODEL}\n\n${ALONE}\n\n${prompt}` } })}\n`;
      const r = await run(bin, ['--input-format', 'stream-json', '--output-format', 'stream-json', '--json-schema', file, '--mode', 'plan', '--disable-slash-commands', ...model('--model')], { input, signal, cwd: dir });
      const d = lines(r.out).find((e) => e.event === 'result')?.result, u = d?.usage || {};
      if (!d || d.error || !(d.structured_output || d.response)) throw new Error(d?.error || last(r));
      return { data: d.structured_output || json(d.response), used: { read: u.input_tokens || 0, wrote: u.output_tokens || 0 } };
    });
  },
  async grok(bin, prompt, schema, signal) {
    return inTemp(async (dir) => {
      const file = path.join(dir, 'prompt.md');
      fs.writeFileSync(file, whole(prompt, schema));
      const r = await run(bin, ['--prompt-file', file, '--verbatim', '--output-format', 'json', '--tools', 'read_file', '--no-subagents', '--disable-web-search', '--no-auto-update', '--max-turns', '3', ...model('--model')], { signal, cwd: dir });
      const d = read(r), u = d.usage || {};
      if (!d.text) throw new Error(d.message || d.error || last(r));
      return { data: json(d.text), used: { read: (u.input_tokens || 0) + (u.cache_read_input_tokens || 0), wrote: u.output_tokens || 0 } };
    });
  },
  async claude(bin, prompt, schema, signal) {
    const r = await run(bin, ['-p', '--output-format', 'json', '--json-schema', JSON.stringify(schema), '--model', process.env.TAUT_AI_MODEL || 'sonnet',
      '--system-prompt', MODEL, '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--disable-slash-commands', '--no-session-persistence'], { input: prompt, signal });
    const d = read(r), u = d.usage || {};
    if (d.is_error || !d.structured_output) throw new Error(d.result || 'It returned nothing usable.');
    return { data: d.structured_output, used: { read: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0), wrote: u.output_tokens || 0 } };
  },
  async codex(bin, prompt, schema, signal) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'taut-ai-')), file = path.join(dir, 'schema.json');
    try {
      fs.writeFileSync(file, JSON.stringify(strict(schema)));
      const r = await run(bin, ['exec', '--ephemeral', '--skip-git-repo-check', '--ignore-user-config', '--sandbox', 'read-only', '--json', '--output-schema', file, ...model('--model'), '-'], { input: `${MODEL}\n\nAnswer from this message alone. Do not open files or run commands.\n\n${prompt}`, signal, cwd: dir });
      const events = lines(r.out);
      const bad = events.find((e) => e.type === 'turn.failed' || e.type === 'error');
      const text = events.filter((e) => e.item?.type === 'agent_message').at(-1)?.item.text, u = events.find((e) => e.type === 'turn.completed')?.usage || {};
      if (!text) throw new Error(plain(bad?.error?.message || bad?.message) || last(r));
      return { data: json(text), used: { read: u.input_tokens || 0, wrote: u.output_tokens || 0 } };
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  },
  async cursor(bin, prompt, schema, signal) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'taut-ai-'));
    try {
      const r = await run(bin, ['-p', '--output-format', 'json', '--mode', 'ask', '--trust', ...model('--model')], { input: whole(prompt, schema), signal, cwd: dir });
      const d = read(r), u = d.usage || {};
      if (d.is_error) throw new Error(d.result || last(r));
      return { data: json(d.result), used: { read: (u.inputTokens || 0) + (u.cacheReadTokens || 0), wrote: u.outputTokens || 0 } };
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  },
  async copilot(bin, prompt, schema, signal) {
    const r = await run(bin, ['-s', '--no-ask-user', '--no-color', '--no-custom-instructions', '--no-auto-update', ...model('--model')], { input: whole(prompt, schema), signal });
    if (!r.out.includes('{')) throw new Error(last(r));
    return { data: json(r.out), used: null };
  },
};
const last = (r) => (r.err.trim() || r.out.trim()).split('\n').pop() || 'It stopped without an answer.';
const plain = (m) => { try { return JSON.parse(m).error.message; } catch { return m; } };
const read = (r) => { try { return JSON.parse(r.out); } catch (e) { throw r.code ? new Error(last(r)) : e; } };

/** Which AI designs: the one picked, or the first that is here and signed in. */
export async function engineInfo(fresh) {
  if (process.env.TAUT_AI_CMD) return { ready: true, picked: true, id: 'custom', name: 'your command' };
  const able = (await editors(fresh)).filter((e) => e.designs && e.cli && e.signedIn !== false), want = store.prefs().ai;
  const e = able.find((x) => x.id === want) || able.find((x) => x.signedIn) || able[0];
  return e ? { ready: true, picked: e.id === want, id: e.id, name: e.name } : { ready: false, picked: false, id: null, name: null };
}

async function think(prompt, schema, signal) {
  const custom = process.env.TAUT_AI_CMD, who = await engineInfo();
  if (!who.ready) throw Object.assign(new Error('No AI is connected. Connect one first.'), { status: 503 });
  try {
    if (custom) return { data: json((await run(custom, [], { shell: true, input: whole(prompt, schema), signal })).out), used: null };
    return await DESIGNERS[who.id](EDITORS[who.id].bin(), prompt, schema, signal);
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error(e instanceof SyntaxError ? `${who.name}’s answer could not be read. Try again.` : `${who.name}: ${e.message}`);
  }
}

const FIELDS = ['kind', 'title', 'goal', 'rules', 'done', 'handoff', 'words', 'budget', 'where', 'tier', 'skills', 'reads', 'outcomes', 'command', 'show', 'report'];
const same = (a, b) => FIELDS.every((k) => JSON.stringify(a[k] ?? null) === JSON.stringify(b[k] ?? null));

/** Drop the empty fields a schema forces a model to write. */
export function trim(n) {
  const m = Object.fromEntries(Object.entries(n).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length)));
  if (m.outcomes?.length === 1 && m.outcomes[0].id === 'done') delete m.outcomes;
  if (n.where === 'fresh' && Array.isArray(n.reads)) m.reads = n.reads;
  if (n.kind && n.kind !== 'step') for (const k of ['where', 'tier', 'words', 'budget', 'skills', 'reads']) delete m[k];
  return m;
}

/** Make a generated flow safe to put on the canvas. Everything new is a draft. */
export function adopt(raw, base, skills) {
  const ids = skills && new Set(skills.map((s) => s.id));
  const known = new Map((base?.nodes || []).map((n) => [n.id, n]));
  const nodes = raw.nodes.map((n) => {
    const m = trim(n), old = known.get(n.id);
    if (n.kind === 'step') { m.where ||= 'here'; m.tier ||= 'standard'; m.words ||= 80; m.goal ||= ''; }
    if (ids && m.skills) { m.skills = m.skills.filter((k) => ids.has(k)); if (!m.skills.length) delete m.skills; }
    if (n.kind === 'check') m.timeout = old?.timeout || 100;
    m.status = n.kind === 'start' || (old?.status === 'approved' && same(trim(old), m)) ? 'approved' : 'draft';
    if (old?.history) m.history = old.history;
    return m;
  });
  const f = { name: raw.name, about: raw.about, nodes, edges: raw.edges.map((e, i) => ({ id: `t${i + 1}`, ...e })) };
  return { ...layout(f), issues: problems(f).filter((p) => p.level === 'error').map((p) => p.text) };
}

export async function ask(task, input, signal) {
  const make = Object.hasOwn(tasks, task || '') && tasks[task];
  if (!make) throw Object.assign(new Error('Unknown AI task.'), { status: 400 });
  const { prompt, schema } = make(input);
  const { data, used } = await think(prompt, schema, signal);
  let options = data.options || [];
  if (task === 'flows' || task === 'edit') options = options.map((o) => {
    const have = input.skills || [], used = new Set(o.flow.nodes.flatMap((n) => n.skills || []));
    const fresh = (o.skills || []).filter((s) => okId(s.id) && used.has(s.id) && !have.some((h) => h.id === s.id));
    return { angle: o.angle, skills: fresh, flow: adopt(o.flow, task === 'edit' ? input.flow : undefined, [...have, ...fresh]) };
  });
  if (task === 'step') options = options.map((o) => ({ angle: o.angle, step: trim({ kind: 'step', ...o.step }) }));
  return { options, used };
}
