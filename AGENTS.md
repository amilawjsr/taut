# Working on Taut with a coding agent

Taut is a local studio for coding-agent flows. No runtime dependencies: `core/`, `server/` and
`seed/` must run on plain Node 20. Everything in `studio/` is bundled at build time.

| Folder | Holds |
| --- | --- |
| `core/` | The engine, and the runtime that ships inside every plugin |
| `server/` | The local server, the `taut` command, publishing, installing, AI, reading runs |
| `studio/` | The canvas and pages (React) |
| `seed/` | The workflows (“flows” in code) and skills that come with Taut. Raise a flow's `version` when you change it |
| `desktop/`, `python/` | The Mac app, the click-through of every screen, and the PyPI package |

## Rules

- One branch per task, from the latest `main`. Never push to `main`. See `CONTRIBUTING.md`.
- Working alongside another agent? Use your own worktree: `git worktree add ../taut-<task> -b feat/<task>`.
- Before you open a pull request: `npm test && npm run typecheck && npm run build`.
- Fixing a bug? Write the test that fails first.
- Never test installs against the real home folder. Set `HOME` to a temporary one, as
  `scripts/smoke.js` does.
- Every word an agent reads costs tokens on every run. Keep cards and skills short.
- Say in the pull request what you did not check.
