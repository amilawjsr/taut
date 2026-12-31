// Proves an installed copy works: node scripts/smoke.js <command> [args…]
// Uses a throwaway home, so it never touches the editors on this machine.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [cmd, ...pre] = process.argv.slice(2), win = process.platform === 'win32';
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'taut-smoke-')), env = { ...process.env, HOME: home, USERPROFILE: home };
delete env.TAUT_HOME;
const want = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url))).version;
const q = (s) => (win ? `"${s}"` : s), opts = { env, encoding: 'utf8', shell: win };
const check = (ok, what) => { if (!ok) { console.error(`✗ ${what}`); process.exit(1); } console.log(`✓ ${what}`); };
const run = (...a) => { const r = spawnSync(q(cmd), [...pre.map(q), ...a], opts); return (r.stdout || '') + (r.stderr || '') + (r.error || ''); };

let out = run('--version'); check(out.trim() === want, `version ${want} (got ${out.trim().slice(0, 300)})`);
out = run('install', '--for', 'codex,cursor'); check(out.includes('$taut-fix') && out.includes('/taut-fix'), `installs into editors: ${out.trim().replace(/\n/g, ' | ')}`);
const skill = path.join(home, '.agents', 'skills', 'taut-fix');
check(fs.existsSync(path.join(skill, 'SKILL.md')), 'Codex can find the skill');
const start = spawnSync(process.execPath, [path.join(skill, 'runtime', 'taut.mjs'), 'start', 'fix'], { env, encoding: 'utf8', cwd: home });
check(/Pin the bug down/.test(start.stdout), 'the installed flow starts');

const kid = spawn(q(cmd), [...pre.map(q), '--no-open', '--port', '4999'], { ...opts, detached: !win });
let log = ''; kid.stdout.on('data', (d) => { log += d; }); kid.stderr.on('data', (d) => { log += d; });
let hello, page;
for (let i = 0; i < 60 && !page; i++) { await new Promise((r) => setTimeout(r, 500)); try { hello = await (await fetch('http://127.0.0.1:4999/api/hello')).json(); page = await (await fetch('http://127.0.0.1:4999/')).text(); } catch { /* not up yet */ } }
if (win) spawnSync('taskkill', ['/pid', String(kid.pid), '/t', '/f']); else process.kill(-kid.pid);
check(hello?.version === want && page.includes('<div id="root">'), `the studio opens ${log.trim().split('\n')[0]}`);
process.exit(0);
