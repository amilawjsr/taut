# Taut

Teach your coding agent how you work. Write short **skills**, stitch them into a **workflow**, and run
the whole thing in Claude Code, Codex, Cursor and others with one command.

[![Taut in moving pictures](docs/img/film.gif)](https://github.com/amilawjsr/taut/releases/download/v0.1.0-beta.4/taut-film.mp4)

**[Watch the film, with sound (1:42)](https://github.com/amilawjsr/taut/releases/download/v0.1.0-beta.4/taut-film.mp4)**

## Install

On a Mac or Linux, use whichever you have.

**Homebrew**

```bash
brew tap amilawjsr/taut https://github.com/amilawjsr/taut && brew install amilawjsr/taut/taut
```

**npm**, with Node 20 or newer. pnpm, yarn and bun take the same link.

```bash
npm install -g https://github.com/amilawjsr/taut/releases/download/v0.1.0-beta.5/taut-studio-0.1.0-beta.5.tgz
```

**pipx**, with Python 3.9 or newer. It brings its own Node. `uv tool install` takes the same link.

```bash
pipx install https://github.com/amilawjsr/taut/releases/download/v0.1.0-beta.5/taut_studio-0.1.0b5-py3-none-any.whl
```

**Not sure?** This picks one of them for you:

```bash
curl -fsSL https://raw.githubusercontent.com/amilawjsr/taut/main/install.sh | sh
```

Then type `taut`. It opens in your browser. The links are long because Taut is not in the npm and PyPI
registries yet.

**Update:** `brew update && brew upgrade taut`, or run the install line from here again.<br>
**Remove:** `npm uninstall -g taut-studio`, `pipx uninstall taut-studio` or `brew uninstall taut`. Your
skills and workflows stay in `~/.taut`.

## Your first ten minutes

Press **Show me, step by step** on the start page. Seven short lessons point at the real thing, wait while you
do it, and offer to do it with you. The **?** at the top right shows you around whichever page you are on.

![A lesson: a card tied by a thread to the thing it is about](docs/img/lesson.jpg)

| | Do this | What happens |
| --- | --- | --- |
| 1 | **Connect your AI.** Pick Claude Code, Codex, Cursor, Copilot, Antigravity or Grok Build | Taut asks that tool to write first drafts, signed in as you. No API key |
| 2 | **Make skills.** Describe how you like something done and get six drafts, or write one yourself | Each is a short note, such as “plan first” or “small diff” |
| 3 | **Stitch a workflow.** Click skills in order. Add a test that must pass, or a point where the agent waits for you | It opens on a canvas where you can change anything, and try it for free |
| 4 | **Use it.** Name your plugin, tick your editors, press Install | Taut shows the exact command to type |

Each finished stage weaves one more band of the cloth on the start page, in a pattern made from what you wrote.

![The start page, with the cloth finished](docs/img/start.jpg)

In a hurry? Skip to 4. Four ready-made workflows are included: Fix, Build, Reshape and Orient.

![Skills lined up into a workflow](docs/img/stitch.jpg)

![A workflow on the canvas, with the skill tray beside it](docs/img/canvas.jpg)

## The command you type

```text
/taut-mine : ship-it   let people reset their password
 your plugin  workflow  what you want done, in your words
```

| Editor | Ready-made | Your own plugin | Tested with real runs |
| --- | --- | --- | --- |
| Claude Code | `/taut:fix` | `/taut-mine:ship-it` | Yes |
| Codex | `$taut-fix` | `$taut-mine-ship-it` | Yes |
| Cursor | `/taut-fix` | `/taut-mine-ship-it` | Yes |
| GitHub Copilot, editor and CLI | `/taut-fix` | `/taut-mine-ship-it` | Installing only |
| Antigravity | `/taut-fix` | `/taut-mine-ship-it` | Installing only |
| Grok Build | `/taut-fix` | `/taut-mine-ship-it` | Installing only |

![Installing a plugin](docs/img/install.jpg)

[How to use it in each editor, with pictures](docs/editors.md). The same guide, moving, is under
**Guide** in Taut.

From a terminal:

```bash
taut install --for claude,codex
taut install taut-mine --for all
taut uninstall --for codex
```

## Why it uses so few tokens

Most agent workflows are long documents the model reads up front and carries all the way through.
A Taut workflow is a small program instead. The program holds the map; the agent gets one short card
at a time and runs one command to get the next.

- **Idle workflows cost nothing in Claude Code.** They load only when you call them.
- **Checks cost nothing when they pass.** Taut runs your tests itself. The agent sees output only
  on failure, and then only a digest.
- **Heavy steps can run fresh.** A fresh step goes to a subagent that sees its own card and
  nothing else, and hands back a short note.
- **Skills arrive when a step needs them**, and are not repeated in the same conversation. A
  fresh step gets its own copy.

In two recorded runs in Claude Code, all of Taut's instructions together came to 572 and 582
tokens. Your agent's own work costs whatever the task needs.

## The four kinds of step

| Kind | What it does |
| --- | --- |
| Step | A goal for the agent, with an optional token budget, skills and named outcomes |
| Check | A shell command. Pass and fail lead to different places |
| Gate | Stops until you answer |
| Finish | Ends the run and says what to report |

Threads can run backwards, so a failed check can return to the step that caused it. After three
rounds of the same loop, Taut stops and asks you. Steps run one at a time; there are no parallel
branches.

## Work in the studio

- **Edit.** Click a skill to stitch it in, drag steps, or describe a change and compare what AI
  proposes. Dashed outlines are AI drafts. Nothing installs until you approve them.
- **Try it.** Walk through a workflow and read exactly what the agent will read, before any tokens
  are spent.
- **History.** Replay a real run on the canvas: the path it took, the tokens each step used, and
  suggestions once there are enough runs to learn from.
- **Use it.** Pick workflows, single skills and editors. If the studio's files are ever missing, an installed plugin
  uses the copy it came with.

## What differs between editors

Token counts per step work in Claude Code. The reader for Codex has only been tested on made-up
data. In the other editors, runs show steps and timing.

Reminders, recovery after compaction and proof that a person answered a gate rely on Claude Code
hooks. In other editors, the agent is asked to follow the same rules but nothing enforces them.

## Safety and privacy

- The studio listens on your machine only. Taut sends no telemetry.
- AI drafting goes through the editor account you connect. If you choose a project, facts about it
  are part of that prompt.
- **Checks are shell commands that run without asking.** The Use it page lists them all. Read
  them before you install, and before you install a pack someone else made.
- Runs, workflows and skills are plain files in `~/.taut`.

## Settings

| Variable | Use |
| --- | --- |
| `PORT` | Studio port. Default `4848` |
| `TAUT_HOME` | Where skills, workflows and runs live. Default `~/.taut` |
| `TAUT_AI_MODEL` | Model for drafting with Claude Code. Default `sonnet` |
| `TAUT_AI_CMD` | Any command that reads a prompt on stdin and prints JSON, instead of an editor |

If you change `TAUT_HOME`, set it for your editor too, or the plugin will write runs elsewhere.

## Work on Taut

```bash
npm install
npm run dev
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) first. It is short.

`core/` is the engine and the runtime that ships inside plugins. It has no dependencies.
`server/` stores, installs, drafts and reads token use. `studio/` is the canvas. `seed/` holds
the starter workflows and skills.

MIT licensed.
