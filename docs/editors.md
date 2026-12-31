# Using Taut in your editor

It is the same everywhere: open your project, type the command, say what you need. The agent then gets
one step at a time. Taut runs your tests itself and stops at a gate until you answer.

The pictures are drawings from Taut's own guide, not screenshots of the editors. The guide in the
studio shows the same steps moving.

## Claude Code

![Calling a workflow in Claude Code](img/use-claude.jpg)

1. Run `claude` in your project, or use the Code tab of the Claude desktop app.
2. Type `/taut:fix Parcels of exactly 20 kg are refused` and send it.

**Not in the menu?** Run `/reload-plugins`, or start a new session.

## Codex

![Calling a workflow in Codex](img/use-codex.jpg)

1. Open your project in the Codex app, or run `codex` in a terminal. Codex uses a dollar sign for skills, not a slash.
2. Type `$taut-fix Parcels of exactly 20 kg are refused` and send it.

**Not in the menu?** Restart Codex. In a terminal, `/skills` lists everything it has found.

## Cursor

![Calling a workflow in Cursor](img/use-cursor.jpg)

1. Start an Agent chat in Cursor, or run `cursor-agent` in a terminal.
2. Type `/taut-fix Parcels of exactly 20 kg are refused` and send it.

**Not in the menu?** Start a new chat. If it is still missing, restart Cursor.

## GitHub Copilot

![Calling a workflow in GitHub Copilot](img/use-copilot.jpg)

1. In VS Code, open Copilot Chat and pick Agent. In a terminal, run `copilot`.
2. Type `/taut-fix Parcels of exactly 20 kg are refused` and send it.

**Not in the menu?** In the terminal, run `/skills reload`. In VS Code, reload the window.

## Antigravity

![Calling a workflow in Antigravity](img/use-antigravity.jpg)

1. Open your project and start a conversation.
2. Type `/taut-fix Parcels of exactly 20 kg are refused` and send it.

**Not in the menu?** In the app, look under Plugins, then Skills. In its terminal version, run `/skills reload`.

## Grok Build

![Calling a workflow in Grok Build](img/use-grok.jpg)

1. Open a terminal in your project and run `grok`.
2. Type `/taut-fix Parcels of exactly 20 kg are refused` and send it.

**Not in the menu?** Start a new session. `/skills` lists everything it has found.

## The four ready-made workflows

| Workflow | For |
| --- | --- |
| `fix` | Find and fix a bug, and prove it is gone |
| `build` | Add a feature. Bigger ones get a plan and a second pair of eyes |
| `reshape` | Refactor without changing what the code does |
| `orient` | Learn an unfamiliar repository and leave a one-page guide |

Your own plugin uses its name: `/taut-mine:fix` in Claude Code, `$taut-mine-fix` in Codex.
