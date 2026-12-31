// Turns approved flows into files each editor can load. Every target gets the
// same runtime and the same flow data; only the wrapper differs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { problems, tokens } from '../core/engine.js';
import { layout } from '../core/layout.js';
import { flows as seedFlows } from '../seed/flows.js';
import { skills as seedSkills } from '../seed/skills.js';
import { EDITORS } from './editors.js';
import { HOME, okId, store, writeJson } from './store.js';
import { nodeCommand } from './sys.js';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'core');
const oneLine = (s) => JSON.stringify((s || '').replace(/\s+/g, ' ').trim());
const PROTOCOL = 'Each card is one step. Do only that step, then run the command at its end; it prints the next card. Go on until a card says Finished.';

/** Taut's own flows, exactly as they ship. Everything a person makes gets another name. */
export const STANDARD = 'taut';

function runtime(to) {
  fs.mkdirSync(to, { recursive: true });
  for (const f of ['taut.mjs', 'engine.js']) fs.copyFileSync(path.join(CORE, f), path.join(to, f));
  writeJson(path.join(to, 'package.json'), { type: 'module' });
}

/** The flow as the runtime wants it: no canvas data, skills folded in. */
export function compile(flow, skills = store.skills()) {
  const lib = Object.fromEntries(skills.map((s) => [s.id, { name: s.name, body: s.body }]));
  const used = new Set(flow.nodes.flatMap((n) => n.skills || []));
  return {
    ...flow,
    nodes: flow.nodes.map(({ history, ...n }) => n),
    library: Object.fromEntries([...used].filter((k) => lib[k]).map((k) => [k, lib[k]])),
  };
}

// Prefers the user's Node; without one, borrows the copy inside Taut.
const LAUNCH = `#!/bin/sh
here="$(dirname "$(printf %s "$0" | tr '\\\\' /)")"
node="$(command -v node || echo "\${TAUT_HOME:-$HOME/.taut}/bin/node")"
TAUT_SELF=taut-run exec "$node" "$here/../runtime/taut.mjs" "$@"
`;
const hook = (kind) => [{ type: 'command', command: `sh "\${CLAUDE_PLUGIN_ROOT}/bin/taut-run" hook ${kind}`, timeout: 10 }];

function claude(root, pack, flows) {
  const dir = path.join(root, pack.name);
  runtime(path.join(dir, 'runtime'));
  writeJson(path.join(dir, 'pack.json'), { name: pack.name });
  writeJson(path.join(dir, '.claude-plugin', 'plugin.json'), { name: pack.name, version: pack.version, description: `Made with Taut: ${[...flows, ...pack.alone].map((f) => f.name).join(', ')}` });
  writeJson(path.join(root, '.claude-plugin', 'marketplace.json'), {
    name: `${pack.name}-local`, owner: { name: 'Taut' }, description: 'Published from Taut',
    plugins: [{ name: pack.name, source: `./${pack.name}`, description: [...flows, ...pack.alone].map((f) => f.about).join(' ').slice(0, 300) }],
  });
  writeJson(path.join(dir, 'hooks', 'hooks.json'), {
    description: 'Keeps an open run on track. Adds nothing to the context when no run is open.',
    hooks: {
      SessionStart: [{ matcher: 'compact|resume', hooks: hook('resume') }],
      UserPromptSubmit: [{ hooks: hook('human') }],
      PostToolUse: [{ matcher: 'AskUserQuestion', hooks: hook('human') }],
      Stop: [{ hooks: hook('stop') }],
    },
  });
  fs.mkdirSync(path.join(dir, 'bin'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'bin', 'taut-run'), LAUNCH, { mode: 0o755 });
  for (const f of flows) {
    writeJson(path.join(dir, 'flows', `${f.id}.json`), { flow: f });
    const at = path.join(dir, 'skills', f.id);
    fs.mkdirSync(at, { recursive: true });
    fs.writeFileSync(path.join(at, 'SKILL.md'), claudeSkill(f));
  }
  fs.writeFileSync(path.join(dir, 'README.md'), readme(pack, flows));
  return dir;
}

const readme = (pack, flows) => `# ${pack.name}

Coding flows for Claude Code, designed and published with Taut. Each one gives the agent one step at a time and runs its checks itself.

${[...flows, ...pack.alone].map((f) => `- \`/${pack.name}:${f.id} <task>\`: ${f.about}`).join('\n')}

Needs Node.js 20 or newer, or the Taut app. Run logs are written to \`~/.taut\` on your machine and are not sent anywhere. These commands run without asking first: ${[...new Set(flows.flatMap((f) => f.nodes.filter((n) => n.kind === 'check').map((n) => `\`${n.command}\``)))].join(', ') || 'none'}.
`;

export const claudeSkill = (f) => `---
name: ${f.id}
description: ${oneLine(f.about)}
argument-hint: "[task]"
disable-model-invocation: true
allowed-tools: Bash(taut-run *) Bash("\${CLAUDE_PLUGIN_ROOT}/bin/taut-run" *)
---
Task: $ARGUMENTS

${PROTOCOL}

!\`"\${CLAUDE_PLUGIN_ROOT}/bin/taut-run" start ${f.id}\`
`;

/** Installing swaps this for the real path; a copy in a project keeps the words. */
export const FOLDER = "<this skill's folder>";
const agentSkill = (name, f) => `---
name: ${name}
description: ${oneLine(`${f.about} Use only when the user asks for ${name}.`)}
disable-model-invocation: true
---
${PROTOCOL}

Get the first card, from the user's project folder: \`${nodeCommand()} "${FOLDER}/runtime/taut.mjs" start ${f.id}\`
`;

function agents(root, target, pack, flows) {
  const base = path.join(root, EDITORS[target].project);
  for (const f of flows) {
    const name = `${pack.name}-${f.id}`, dir = path.join(base, name);
    runtime(path.join(dir, 'runtime'));
    writeJson(path.join(dir, 'pack.json'), { name: pack.name });
    writeJson(path.join(dir, 'flows', `${f.id}.json`), { flow: f });
    fs.writeFileSync(path.join(dir, 'SKILL.md'), agentSkill(name, f));
    if (target === 'codex') {
      fs.mkdirSync(path.join(dir, 'agents'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'agents', 'openai.yaml'), `interface:\n  display_name: ${oneLine(f.name)}\npolicy:\n  allow_implicit_invocation: false\n`);
    }
  }
  return base;
}

/** A skill used on its own: just its text, behind a command of its own. */
const soloSkill = (name, s) => `---
name: ${name}
description: ${oneLine(s.about || s.name)}
argument-hint: "[task]"
disable-model-invocation: true
---
${s.body.trim()}
`;
function solo(dir, target, pack, skills) {
  for (const s of skills) {
    const name = target === 'claude' ? s.id : `${pack.name}-${s.id}`;
    const at = target === 'claude' ? path.join(dir, 'skills', name) : path.join(dir, name);
    fs.mkdirSync(at, { recursive: true });
    fs.writeFileSync(path.join(at, 'SKILL.md'), soloSkill(name, s));
    if (target !== 'claude') writeJson(path.join(at, 'pack.json'), { name: pack.name, by: 'taut' });
    if (target === 'codex') {
      fs.mkdirSync(path.join(at, 'agents'), { recursive: true });
      fs.writeFileSync(path.join(at, 'agents', 'openai.yaml'), `interface:\n  display_name: ${oneLine(s.name)}\npolicy:\n  allow_implicit_invocation: false\n`);
    }
  }
}

export function publish({ name, flows: ids = [], skills: solos = [], targets, standard }) {
  const bad = (m) => { throw Object.assign(new Error(m), { status: 400 }); };
  if (!okId(name)) bad('Name the plugin with lowercase letters, digits and dashes.');
  if (standard) { ids = seedFlows.map((f) => f.id); solos = []; }
  if (![ids, solos, targets || []].every(Array.isArray)) bad('Workflows, skills and editors must be lists.');
  if (!ids.length && !solos.length) bad('Pick at least one workflow or skill.');
  const lib = store.skills(), alone = solos.map((id) => lib.find((s) => s.id === id) || bad(`There is no skill called “${id}”.`));
  const twice = solos.find((id) => ids.includes(id));
  if (twice) bad(`A workflow and a skill are both called “${twice}”, so they would share one command. Rename one.`);
  if (!targets?.length || targets.some((t) => !Object.hasOwn(EDITORS, t))) bad('Pick at least one editor.');
  const packs = store.prefs().packs || {}, had = packs[name];
  targets = [...new Set([...targets, ...Object.keys(had?.installed || {})])]; // keep what is installed up to date
  const flows = standard ? seedFlows.map((f) => compile(layout(f), seedSkills)) : ids.map((id) => {
    const f = store.flow(id) || bad(`There is no workflow called “${id}”.`);
    const p = problems(f).find((x) => x.level === 'error');
    if (p) bad(`${f.name}: ${p.text}`);
    const draft = f.nodes.find((n) => n.status !== 'approved');
    if (draft) bad(`${f.name}: “${draft.title}” is still a draft written by AI. Open the workflow, check it and approve it first.`);
    return f;
  }).map((f) => {
    // A new version only when the behaviour changed since the last publish.
    const c = compile(f);
    const print = JSON.stringify([c.nodes.map(({ x, y, status, ...n }) => n), c.edges, c.library, c.tries]);
    const version = f.print && f.print !== print ? f.version + 1 : f.version;
    store.saveFlow({ ...f, version, print, publishedAt: Date.now() });
    delete c.print;
    return { ...c, version };
  });

  const n = (had?.n || 0) + 1;
  const pack = { name, version: `1.0.${n}`, alone };
  const root = path.join(HOME, 'plugins', name);
  fs.rmSync(root, { recursive: true, force: true });
  const live = path.join(HOME, 'published', name);
  fs.rmSync(live, { recursive: true, force: true });
  for (const f of flows) writeJson(path.join(live, `${f.id}.json`), { flow: f });

  const q = (p) => `"${p}"`;
  const out = targets.map((t) => {
    const at = path.join(root, t);
    const dir = t === 'claude' ? claude(at, pack, flows) : agents(at, t, pack, flows);
    solo(dir, t, pack, alone);
    const install = t === 'claude'
      ? [`claude plugin marketplace add ${q(at)}`, `claude plugin install ${name}@${name}-local`]
      : [`mkdir -p ${EDITORS[t].project} && cp -R ${q(dir)}/. ${EDITORS[t].project}/`];
    return {
      target: t, name: EDITORS[t].name, dir, install,
      try: t === 'claude' ? `claude --plugin-dir ${q(dir)}` : null,
      call: [...flows, ...alone].map((f) => EDITORS[t].call(name, f.id)),
      idle: t === 'claude' || t === 'codex' ? 0 : tokens(flows.map((f) => `${name}-${f.id}: ${f.about}`).join('\n')),
    };
  });
  store.savePrefs({ packs: { ...packs, [name]: { n, flows: ids, skills: solos, targets, at: Date.now(), standard: !!standard, installed: had?.installed || {} } } });
  return { name, out, commands: flows.flatMap((f) => f.nodes.filter((x) => x.kind === 'check').map((x) => ({ flow: f.name, title: x.title, command: x.command }))) };
}
