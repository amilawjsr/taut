// A cheap look at the user's repository, so generated flows use its real commands.
import fs from 'node:fs';
import path from 'node:path';
import { readJson } from './store.js';

export function repoFacts(dir) {
  if (!dir || !path.isAbsolute(dir) || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return null;
  const has = (f) => fs.existsSync(path.join(dir, f));
  const text = (f) => { try { return fs.readFileSync(path.join(dir, f), 'utf8').slice(0, 20000); } catch { return ''; } };
  const commands = [], stack = [];
  const pkg = has('package.json') && readJson(path.join(dir, 'package.json'));
  if (pkg) {
    stack.push(has('tsconfig.json') ? 'TypeScript' : 'JavaScript');
    const pm = has('pnpm-lock.yaml') ? 'pnpm' : has('yarn.lock') ? 'yarn' : has('bun.lock') || has('bun.lockb') ? 'bun' : 'npm';
    for (const k of Object.keys(pkg.scripts || {})) {
      if (/^(test|lint|type-?check|build|check|e2e)(:|$)/.test(k)) commands.push(k === 'test' && pm !== 'bun' ? `${pm} test` : `${pm} run ${k}`);
    }
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const d of ['react', 'next', 'vue', 'svelte', 'express', 'fastify', 'vitest', 'jest', '@playwright/test']) if (deps[d]) stack.push(d);
  }
  if (has('pyproject.toml') || has('requirements.txt')) {
    stack.push('Python');
    const t = text('pyproject.toml') + text('requirements.txt');
    if (/pytest/.test(t) || has('tests')) commands.push('python -m pytest -q');
    if (/ruff/.test(t)) commands.push('ruff check .');
    if (/mypy/.test(t)) commands.push('mypy .');
  }
  if (has('go.mod')) { stack.push('Go'); commands.push('go test ./...', 'go vet ./...'); }
  if (has('Cargo.toml')) { stack.push('Rust'); commands.push('cargo test', 'cargo clippy -- -D warnings'); }
  if (has('pom.xml')) { stack.push('Java'); commands.push('mvn -q test'); }
  if (has('build.gradle') || has('build.gradle.kts')) { stack.push('JVM'); commands.push('./gradlew test'); }
  for (const m of text('Makefile').match(/^(test|lint|check)(?=:)/gm) || []) commands.push(`make ${m}`);
  return { dir, name: path.basename(dir), stack, commands: [...new Set(commands)].slice(0, 12) };
}
