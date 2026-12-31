# Using Taut in your editor

It is the same everywhere: open your project, call a flow, say what you need. The agent then gets
one step at a time. Taut runs your tests itself and stops at a gate until you answer.

The pictures are drawings from Taut's own guide, not screenshots of the editors. The guide in the
studio shows the same steps moving.

## Claude Code

![Calling a flow in Claude Code](img/use-claude.jpg)

1. Run `claude` in your project, or use the Code tab of the Claude desktop app.
2. Type `/taut:fix Parcels of exactly 20 kg are refused` and send it.

**Not in the menu?** Run `/reload-plugins`, or start a new session.

## Codex

![Calling a flow in Codex](img/use-codex.jpg)

1. Open your project in the Codex app, or run `codex` in a terminal. Codex uses a dollar sign for skills, not a slash.
2. Type `$taut-fix Parcels of exactly 20 kg are refused` and send it.

**Not in the menu?** Restart Codex. In a terminal, `/skills` lists everything it has found.

## Cursor

![Calling a flow in Cursor](img/use-cursor.jpg)

1. Start an Agent chat in Cursor, or run `cursor-agent` in a terminal.
2. Type `/taut-fix Parcels of exactly 20 kg are refused` and send it.

**Not in the menu?** Start a new chat. If it is still missing, restart Cursor.

## GitHub Copilot

![Calling a flow in GitHub Copilot](img/use-copilot.jpg)

1. In VS Code, open Copilot Chat and pick Agent. In a terminal, run `copilot`.
2. Type `/taut-fix Parcels of exactly 20 kg are refused` and send it.

**Not in the menu?** In the terminal, run `/skills reload`. In VS Code, reload the window.

## Antigravity

![Calling a flow in Antigravity](img/use-antigravity.jpg)

1. Open your project and start a conversation.
2. Type `/taut-fix Parcels of exactly 20 kg are refused` and send it.

**Not in the menu?** In the app, look under Plugins, then Skills. In its terminal version, run `/skills reload`.

## The four flows

| Flow | For |
| --- | --- |
| `fix` | Find and fix a bug, and prove it is gone |
| `build` | Add a feature. Bigger ones get a plan and a second pair of eyes |
| `reshape` | Refactor without changing what the code does |
| `orient` | Learn an unfamiliar repository and leave a one-page guide |

Flows in your own version use its name: `/taut-mine:fix` in Claude Code, `$taut-mine-fix` in Codex.
