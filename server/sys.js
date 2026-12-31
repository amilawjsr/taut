// Finding and running other people's command-line tools.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HOME } from './store.js';

const home = os.homedir();
let ready = false, theirs = [];

/** An app opened from the Dock gets a bare PATH, so ask the user's own shell for theirs. */
export function fixPath() {
  if (ready) return;
  ready = true;
  const have = (process.env.PATH || '').split(path.delimiter);
  if (!process.env.TERM) {
    const r = spawnSync(process.env.SHELL || '/bin/zsh', ['-ilc', 'printf "<<%s>>" "$PATH"'], { encoding: 'utf8', timeout: 4000, stdio: ['ignore', 'pipe', 'ignore'] });
    have.unshift(...(r.stdout?.match(/<<(.*)>>/s)?.[1] || '').split(':'));
  }
  theirs = [...have]; // what the user's own shell sees, before our guesses
  const usual = [path.join(home, '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin'];
  process.env.PATH = [...new Set([...have, ...usual].filter(Boolean))].join(path.delimiter);
}

const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };
export const exists = (f) => fs.existsSync(f.replace(/^~(?=\/)/, home));

export function which(name, dirs) {
  fixPath();
  dirs ||= process.env.PATH.split(path.delimiter);
  return dirs.filter(Boolean).map((d) => path.join(d, name)).find(isFile) || null;
}

/** Run a tool to the end. Never throws for a bad exit; only when it cannot start. */
export function run(file, args, { input, signal, cwd = os.tmpdir(), timeout, shell } = {}) {
  return new Promise((ok, fail) => {
    const env = { ...process.env, NO_COLOR: '1' };
    if (process.versions.electron && file === process.execPath) env.ELECTRON_RUN_AS_NODE = '1';
    const kid = spawn(file, shell ? [] : args, { cwd, signal, shell: !!shell, timeout, env });
    let out = '', err = '';
    kid.stdout.on('data', (x) => { out += x; });
    kid.stderr.on('data', (x) => { err += x; });
    kid.on('error', (e) => fail(e.name === 'AbortError' ? e : new Error(`Could not start ${path.basename(file)}: ${e.message}`)));
    kid.on('close', (code) => ok({ code, out, err }));
    kid.stdin.on('error', () => {});
    kid.stdin.end(input || '');
  });
}

/**
 * Plugins run on Node. Where the user has none, they borrow the one inside Taut
 * through this small launcher, which is rewritten at every start.
 */
export function lendNode() {
  const dir = path.join(HOME, 'bin'), flag = process.versions.electron ? 'ELECTRON_RUN_AS_NODE=1 ' : '';
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'node'), `#!/bin/sh\nTAUT_NODE="$0" ${flag}exec "${process.execPath}" "$@"\n`, { mode: 0o755 });
}
let own;
export function nodeCommand() {
  own ??= (() => { fixPath(); const n = which('node', theirs); const v = n && spawnSync(n, ['-p', 'process.versions.node'], { encoding: 'utf8', timeout: 5000 }).stdout; return parseInt(v || '0', 10) >= 20; })();
  return own ? 'node' : `"${path.join(HOME, 'bin', 'node')}"`;
}

export function openUrl(url) {
  const [f, a] = process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { spawn(f, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch { /* the address is printed too */ }
}

/** The system's own folder dialog, so nobody has to type a path. */
export async function pickFolder() {
  const r = process.platform === 'darwin' ? await run('/usr/bin/osascript', ['-e', 'tell current application to activate', '-e', 'POSIX path of (choose folder with prompt "Which project should Taut design for?")'])
    : which('zenity') ? await run(which('zenity'), ['--file-selection', '--directory']) : { out: '' };
  return r.out.trim().replace(/(?<=.)\/$/, '');
}
