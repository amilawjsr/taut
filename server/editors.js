// The coding editors Taut knows: where each one keeps things that work in every
// project, how to call a flow in it, and how to tell if it is here.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HOME, readJson, store } from './store.js';
import { exists, run, which } from './sys.js';

const home = (...p) => path.join(os.homedir(), ...p);
const app = (n) => `/Applications/${n}.app`;
const CHATGPT = `${app('ChatGPT')}/Contents/Resources/codex-cli/bin/codex`;

export const EDITORS = {
  claude: {
    name: 'Claude Code', call: (p, f) => `/${p}:${f}`, bin: () => which('claude'),
    signedIn: async (b) => { const r = await run(b, ['auth', 'status'], { timeout: 12000 }); try { return !!JSON.parse(r.out).loggedIn; } catch { return /logged ?in/i.test(r.out) && !/not logged/i.test(r.out); } },
    login: 'claude auth login', get: 'https://claude.com/product/claude-code', plan: 'your Claude plan', setup: 'curl -fsSL https://claude.ai/install.sh | bash',
  },
  codex: {
    name: 'Codex', project: '.agents/skills', user: () => home('.agents', 'skills'), call: (p, f) => `$${p}-${f}`,
    bin: () => which('codex') || (exists(CHATGPT) ? CHATGPT : null), here: () => exists('~/.codex') || exists(app('Codex')),
    signedIn: async (b) => { const r = await run(b, ['login', 'status'], { timeout: 12000 }); return /^logged in/im.test(r.out + r.err); },
    login: 'codex login', get: 'https://developers.openai.com/codex', plan: 'your ChatGPT plan', setup: 'npm install -g @openai/codex',
  },
  cursor: {
    name: 'Cursor', project: '.cursor/skills', user: () => home('.cursor', 'skills'), call: (p, f) => `/${p}-${f}`,
    bin: () => which('cursor-agent'), here: () => exists(app('Cursor')) || !!which('cursor'),
    signedIn: async (b) => { const r = await run(b, ['status'], { timeout: 12000 }); return /logged in/i.test(r.out) && !/not logged in/i.test(r.out); },
    login: 'cursor-agent login', get: 'https://cursor.com/cli', plan: 'your Cursor plan', setup: 'curl https://cursor.com/install -fsS | bash',
  },
  copilot: {
    name: 'GitHub Copilot', project: '.github/skills', user: () => home('.copilot', 'skills'), call: (p, f) => `/${p}-${f}`,
    bin: () => which('copilot'), here: () => exists('~/.copilot') || exists(app('Visual Studio Code')) || !!which('code'),
    signedIn: async () => null, // it has no way to ask
    login: 'copilot login', get: 'https://docs.github.com/copilot/how-tos/copilot-cli', plan: 'your GitHub Copilot plan', setup: 'npm install -g @github/copilot',
  },
  antigravity: {
    name: 'Antigravity', project: '.agents/skills', user: () => home('.gemini', 'config', 'skills'), call: (p, f) => `/${p}-${f}`,
    bin: () => which('agy'), here: () => exists(app('Antigravity')) || !!which('antigravity'),
    signedIn: async (b) => (await run(b, ['login', '--status'], { timeout: 12000 })).code === 0,
    login: 'agy login', get: 'https://antigravity.google/docs/install', plan: 'your Google account',
  },
  grok: {
    name: 'Grok Build', project: '.grok/skills', user: () => home('.grok', 'skills'), call: (p, f) => `/${p}-${f}`,
    bin: () => which('grok'), here: () => exists('~/.grok'),
    signedIn: async () => exists('~/.grok/auth.json') || !!process.env.XAI_API_KEY,
    login: 'grok login', get: 'https://docs.grok.com/build', plan: 'your Grok account', setup: 'curl -fsSL https://x.ai/cli/install.sh | bash',
  },
};

// Workflows carry the runtime; a skill on its own has only its text, so its pack file says who made it.
const mine = (dir, pack) => { const p = readJson(path.join(dir, 'pack.json')); return p?.name === pack && (p.by === 'taut' || fs.existsSync(path.join(dir, 'runtime', 'taut.mjs'))); };
const kids = (d) => { try { return fs.readdirSync(d); } catch { return []; } };
/** Folders in an editor's skill directory that this pack put there. */
const owned = (id, pack) => kids(EDITORS[id].user()).map((k) => path.join(EDITORS[id].user(), k)).filter((d) => mine(d, pack));

let seen = { at: 0, list: null };
export async function editors(fresh) {
  if (!fresh && seen.list && Date.now() - seen.at < 60_000) return seen.list;
  const list = await Promise.all(Object.entries(EDITORS).map(async ([id, e]) => {
    const bin = e.bin();
    return { id, name: e.name, here: !!bin || !!e.here?.(), designs: !!e.login, cli: !!bin, signedIn: bin ? await e.signedIn(bin).catch(() => null) : false, login: e.login || null, get: e.get, plan: e.plan || null, setup: (process.platform !== 'win32' || e.setup?.startsWith('npm')) && e.setup || null };
  }));
  seen = { at: Date.now(), list };
  return list;
}

const last = (r) => (r.err.trim() || r.out.trim()).split('\n').pop().trim();
const fail = (m) => { throw Object.assign(new Error(m), { status: 502 }); };

/** Put a published pack where the editor will find it, for every project. */
export async function install(pack, id) {
  const at = path.join(HOME, 'plugins', pack, id);
  if (!EDITORS[id] || !fs.existsSync(at)) throw Object.assign(new Error('Publish it first.'), { status: 400 });
  if (id === 'claude') {
    const bin = EDITORS.claude.bin() || fail('Claude Code is not installed on this computer.');
    const market = `${pack}-local`;
    const known = await run(bin, ['plugin', 'marketplace', 'list', '--json']);
    const has = known.out.includes(`"${market}"`);
    const a = await run(bin, ['plugin', 'marketplace', ...(has ? ['update', market] : ['add', at])]);
    if (a.code) fail(`Claude Code said: ${last(a)}`);
    const b = await run(bin, ['plugin', 'install', `${pack}@${market}`]);
    if (b.code) fail(`Claude Code said: ${last(b)}`);
    if (has) await run(bin, ['plugin', 'update', `${pack}@${market}`]);
  } else {
    const from = path.join(at, EDITORS[id].project), to = EDITORS[id].user();
    const next = kids(from);
    for (const k of next) if (fs.existsSync(path.join(to, k)) && !mine(path.join(to, k), pack)) fail(`${EDITORS[id].name} already has a skill called ${k} that Taut did not make. Pick another name.`);
    for (const d of owned(id, pack)) fs.rmSync(d, { recursive: true });
    fs.mkdirSync(to, { recursive: true });
    for (const k of next) {
      const dir = path.join(to, k), md = path.join(dir, 'SKILL.md');
      fs.cpSync(path.join(from, k), dir, { recursive: true });
      fs.writeFileSync(md, fs.readFileSync(md, 'utf8').replace("<this skill's folder>", () => dir.replace(/\\/g, '/')));
    }
  }
  mark(pack, id, Date.now());
  return { ok: true };
}

export async function uninstall(pack, id) {
  if (id === 'claude') {
    const bin = EDITORS.claude.bin() || fail('Claude Code is not installed on this computer.');
    await run(bin, ['plugin', 'uninstall', `${pack}@${pack}-local`]);
    const r = await run(bin, ['plugin', 'marketplace', 'remove', `${pack}-local`]);
    if (r.code && !/not found/i.test(r.err + r.out)) fail(`Claude Code said: ${last(r)}`);
  } else for (const d of owned(id, pack)) fs.rmSync(d, { recursive: true });
  mark(pack, id, null);
  return { ok: true };
}

function mark(pack, id, at) {
  const packs = store.prefs().packs || {}, p = packs[pack];
  if (!p) return;
  const installed = { ...p.installed };
  if (at) installed[id] = at; else delete installed[id];
  store.savePrefs({ packs: { ...packs, [pack]: { ...p, installed } } });
}
