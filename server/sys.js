// Finding and running other people's command-line tools, on three platforms.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HOME } from './store.js';

const WIN = process.platform === 'win32';
const home = os.homedir();
let ready = false, theirs = [];

/** An app opened from the Dock gets a bare PATH, so ask the user's own shell for theirs. */
export function fixPath() {
  if (ready) return;
  ready = true;
  const have = (process.env.PATH || '').split(path.delimiter);
  if (!WIN && !process.env.TERM) {
    const r = spawnSync(process.env.SHELL || '/bin/zsh', ['-ilc', 'printf "<<%s>>" "$PATH"'], { encoding: 'utf8', timeout: 4000, stdio: ['ignore', 'pipe', 'ignore'] });
    have.unshift(...(r.stdout?.match(/<<(.*)>>/s)?.[1] || '').split(':'));
  }
  theirs = [...have]; // what the user's own shell sees, before our guesses
  const usual = WIN ? [path.join(home, '.local', 'bin'), path.join(process.env.APPDATA || home, 'npm')]
    : [path.join(home, '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin'];
  process.env.PATH = [...new Set([...have, ...usual].filter(Boolean))].join(path.delimiter);
}

const isFile = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } };
export const exists = (f) => fs.existsSync(f.replace(/^~(?=[\\/])/, home));

export function which(name, dirs) {
  fixPath();
  dirs ||= process.env.PATH.split(path.delimiter);
  const ends = WIN ? ['.exe', '.cmd', '.bat'] : [''];
  for (const d of dirs.filter(Boolean)) for (const e of ends) { const f = path.join(d, name + e); if (isFile(f)) return f; }
  return null;
}

/** npm's .cmd wrappers mangle long arguments, so start what they point to instead. */
function direct(file, args) {
  if (!/\.(cmd|bat)$/i.test(file)) return { file, args, shell: false };
  const to = [...fs.readFileSync(file, 'utf8').matchAll(/%~?dp0%?\\([^"%]+\.(?:js|mjs|cjs|exe))"/gi)].map((m) => path.join(path.dirname(file), m[1])).filter(isFile).pop();
  if (!to) return { file: `"${file}"`, args, shell: true };
  return /\.exe$/i.test(to) ? { file: to, args, shell: false } : { file: process.execPath, args: [to, ...args], shell: false };
}

/** Run a tool to the end. Never throws for a bad exit; only when it cannot start. */
export function run(file, args, { input, signal, cwd = os.tmpdir(), timeout, shell } = {}) {
  const d = shell ? { file, args: [], shell: true } : direct(file, args);
  return new Promise((ok, fail) => {
    const env = { ...process.env, NO_COLOR: '1' };
    if (process.versions.electron && d.file === process.execPath) env.ELECTRON_RUN_AS_NODE = '1';
    const kid = spawn(d.file, d.args, { cwd, signal, shell: d.shell, timeout, env, windowsHide: true });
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
  const exe = WIN ? process.execPath.replace(/\\/g, '/') : process.execPath;
  fs.writeFileSync(path.join(dir, 'node'), `#!/bin/sh\nTAUT_NODE="$0" ${flag}exec "${exe}" "$@"\n`, { mode: 0o755 });
  if (WIN) fs.writeFileSync(path.join(dir, 'node.cmd'), `@echo off\r\nsetlocal\r\nset "TAUT_NODE=%~f0"\r\n${flag ? 'set ELECTRON_RUN_AS_NODE=1\r\n' : ''}"${process.execPath}" %*\r\n`);
}
let own;
export function nodeCommand() {
  own ??= (() => { fixPath(); const n = which('node', theirs); const v = n && spawnSync(n, ['-p', 'process.versions.node'], { encoding: 'utf8', timeout: 5000 }).stdout; return parseInt(v || '0', 10) >= 20; })();
  return own ? 'node' : `"${path.join(HOME, 'bin', WIN ? 'node.cmd' : 'node')}"`;
}

export function openUrl(url) {
  const [f, a] = process.platform === 'darwin' ? ['open', [url]] : WIN ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  try { spawn(f, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } catch { /* the address is printed too */ }
}

/** The system's own folder dialog, so nobody has to type a path. */
export async function pickFolder() {
  const r = process.platform === 'darwin' ? await run('/usr/bin/osascript', ['-e', 'tell current application to activate', '-e', 'POSIX path of (choose folder with prompt "Which project should Taut design for?")'])
    : WIN ? await run('powershell.exe', ['-NoProfile', '-STA', '-Command', 'Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; if ($d.ShowDialog() -eq "OK") { $d.SelectedPath }'])
    : which('zenity') ? await run(which('zenity'), ['--file-selection', '--directory']) : { out: '' };
  return r.out.trim().replace(/(?<=.)\/$/, '');
}
