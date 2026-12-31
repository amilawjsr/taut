// Builds the installer for this machine's system, with the version from the main package.json.
//   node build.js [--arm64] [--x64] [--dir]
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const cli = createRequire(import.meta.url).resolve('electron-builder/cli.js');
const r = spawnSync(process.execPath, [cli, `-c.extraMetadata.version=${version}`, '--publish', 'never', ...process.argv.slice(2)], { stdio: 'inherit', cwd: import.meta.dirname });
process.exit(r.status ?? 1);
