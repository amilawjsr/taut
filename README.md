# Taut

Draw how your coding agent should work. Install it in the editor you already use. See what every
step costs.

## Quick install

**Mac:** [Apple silicon (M1 or newer)](https://github.com/amilawjsr/taut/releases/download/v0.1.0-beta.2/Taut-0.1.0-beta.2-mac-arm64.dmg) · [Intel](https://github.com/amilawjsr/taut/releases/download/v0.1.0-beta.2/Taut-0.1.0-beta.2-mac-x64.dmg)<br>
**Windows:** [Installer](https://github.com/amilawjsr/taut/releases/download/v0.1.0-beta.2/Taut-0.1.0-beta.2-win-x64.exe)

**Or in a terminal, pick one:**

```bash
npm install -g https://github.com/amilawjsr/taut/releases/download/v0.1.0-beta.2/taut-studio-0.1.0-beta.2.tgz
```

```bash
pipx install https://github.com/amilawjsr/taut/releases/download/v0.1.0-beta.2/taut_studio-0.1.0b2-py3-none-any.whl
```

```bash
brew tap amilawjsr/taut https://github.com/amilawjsr/taut && brew install amilawjsr/taut/taut
```

Then type `taut`. The studio opens in your browser.

**Next:** press **Install**, pick your editor, and type `/taut:fix` in Claude Code, `$taut-fix` in
Codex or `/taut-fix` in the others.

![A flow on the Taut canvas](docs/img/canvas.jpg)

### The first time you open the app

This beta is not signed by Apple or Microsoft yet, so your system stops it once.

- **Mac:** drag Taut to Applications and open it. Close the warning. Go to System Settings, Privacy &
  Security, scroll down and choose **Open Anyway**.
- **Windows:** choose **More info**, then **Run anyway**.

The terminal installs show no warning.

### Good to know

| With | You need | To remove it |
| --- | --- | --- |
| Mac or Windows app | Nothing else | Delete the app, or uninstall it in Windows Settings |
| npm (pnpm, yarn and bun take the same link) | Node 20 or newer | `npm uninstall -g taut-studio` |
| pipx (or `uv tool install`, or `pip install`) | Python 3.9 or newer. It brings its own Node | `pipx uninstall taut-studio` |
| Homebrew | Homebrew. It installs Node for you | `brew uninstall taut` |

Your flows stay in `~/.taut` when you remove Taut. It is not in the npm and PyPI registries yet, which
is why those commands use a full link.

## Put it in your editor

![Installing Taut in five editors](docs/img/install.jpg)

Open **Install**, pick your editors, press the button. Four ready-made flows go in: Fix, Build,
Reshape and Orient.

| Editor | Type this | Tested with real runs |
| --- | --- | --- |
| Claude Code | `/taut:fix` | Yes |
| Codex | `$taut-fix` | Yes |
| Cursor | `/taut-fix` | Yes |
| GitHub Copilot, editor and CLI | `/taut-fix` | Installing only |
| Antigravity | `/taut-fix` | Installing only |

[How to use it in each editor, with pictures](docs/editors.md)

**Your own version.** Change a flow, or design a new one, and give it a name. It installs as
`taut-<name>`, next to the original. Later changes reach your editors when you press Update.

The same from a terminal:

```bash
taut install --for claude,codex
taut install taut-mine --for all
taut uninstall --for codex
```

## Design with the AI you already pay for

Choose Claude Code, Codex, Cursor or GitHub Copilot under **Connect an AI**. Taut asks that tool,
signed in as you. There is no API key to paste. You can design with one and install in another.

## Why it uses so few tokens

Most agent workflows are long documents the model reads up front and carries all the way through.
A Taut flow is a small program instead. The program holds the map; the agent gets one short card
at a time and runs one command to get the next.

- **Idle flows cost nothing in Claude Code.** They load only when you call them.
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

- **Design.** Describe a flow and compare the versions AI proposes, or build it by hand. Dashed
  outlines are drafts. Nothing publishes until you approve it.
- **Rehearse.** Walk through a flow and read exactly what the agent will read, before any tokens
  are spent.
- **Runs.** Replay a real run on the canvas: the path it took, the tokens each step used, and
  suggestions for the flow once there are enough runs to learn from.
- **Install.** Pick flows and editors. If the studio's files are ever missing, an installed plugin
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
- **Checks are shell commands that run without asking.** The Install screen lists them all. Read
  them before you install, and before you install a pack someone else made.
- Runs, flows and skills are plain files in `~/.taut`.

## Settings

| Variable | Use |
| --- | --- |
| `PORT` | Studio port. Default `4848` |
| `TAUT_HOME` | Where flows, skills and runs live. Default `~/.taut` |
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
the starter flows and skills.

MIT licensed.
