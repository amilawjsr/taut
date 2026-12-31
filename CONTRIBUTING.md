# Contributing

`main` is always releasable. All work happens on short branches that live for a day or two.

```mermaid
gitGraph
  commit id: "main"
  branch feat/zoom
  commit id: "agent drafts"
  commit id: "you review"
  checkout main
  merge feat/zoom id: "squash" tag: "v0.1.0-beta.2"
  branch fix/port
  commit id: "failing test, then fix"
  checkout main
  merge fix/port id: "squash " tag: "v0.1.0"
```

## The loop

1. **Branch from `main`**, one task each: `feat/…`, `fix/…`, `docs/…` or `chore/…`.
2. **Run agents side by side** in separate worktrees, so they never edit the same files:

   ```bash
   git worktree add ../taut-zoom -b feat/zoom
   ```
3. **Open a pull request early**, as a draft. CI installs the npm and Python packages on Linux,
   Windows and macOS and starts them, so an agent finds out quickly when it broke something.
4. **A person reads it and merges.** Agents write and review; they do not merge.
5. **Squash.** One pull request becomes one commit on `main`, with a title like
   `feat: insert a step on a thread`. The branch is deleted.

Keep changes under about 400 lines. If an agent's work is bigger, ask it to split the task.
Half-finished features can merge if nobody can reach them yet.

There is no `develop` branch and there are no long-lived release branches. If an old version
needs a fix, branch `release/0.1` from its tag, fix it there, and bring the fix to `main`.

## Set up

```bash
npm install
npm run dev
```

Releasing is one tag. See [docs/releasing.md](docs/releasing.md).
