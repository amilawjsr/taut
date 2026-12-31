# Taut

Draw how your coding agent should work. Publish it as a plugin. See what every step costs.

Taut is a local studio for coding-agent flows. You lay out steps on a canvas, let AI propose
versions of each one, approve the ones you like, and publish the result for Claude Code, Codex,
Antigravity, GitHub Copilot or Cursor.

## Start

You need Node 20 or newer. For AI drafting, you also need Claude Code installed and signed in.

```bash
npm install
npm start
```

Open http://localhost:4848. The first start builds the studio; later starts skip that.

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
- **Publish.** Pick flows and editors, then copy the install command.

Install a plugin once. When you publish a change to a flow, the installed plugin picks it up on
its next run. If the studio's files are missing, the plugin uses the copy it shipped with.

Four flows (Fix, Build, Reshape, Orient) and five skills come with it, as starting points to edit.

## Which editors are tested

| Editor | Runs flows | Tokens per step |
| --- | --- | --- |
| Claude Code | Tested with real runs | Yes, matched to Claude Code's own totals |
| Codex | Built to its documented format, not run in the editor | Reader tested on made-up data only |
| GitHub Copilot, Antigravity, Cursor | Built to their skill formats, not run in the editors | No. Steps and timing only |

Reminders, recovery after compaction and proof that a person answered a gate rely on Claude Code
hooks. In other editors, the agent is asked to follow the same rules but nothing enforces them.

## Safety and privacy

- The studio listens on your machine only. Taut sends no telemetry.
- AI drafting goes through your own Claude Code account. If you choose a project, facts about it
  are part of that prompt.
- **Checks are shell commands that run without asking.** The Publish screen lists them all. Read
  them before you publish, and before you install a pack someone else made.
- Runs, flows and skills are plain files in `~/.taut`.

## Settings

| Variable | Use |
| --- | --- |
| `PORT` | Studio port. Default `4848` |
| `TAUT_HOME` | Where flows, skills and runs live. Default `~/.taut` |
| `TAUT_AI_MODEL` | Model for drafting. Default `sonnet` |
| `TAUT_AI_CMD` | Any command that reads a prompt on stdin and prints JSON, instead of Claude Code |

If you change `TAUT_HOME`, set it for your editor too, or the plugin will write runs elsewhere.

## Work on Taut

```bash
npm run dev
npm test
npm run typecheck
```

`core/` is the engine and the runtime that ships inside plugins. It has no dependencies.
`server/` stores, publishes, drafts and reads token use. `studio/` is the canvas. `seed/` holds
the starter flows and skills.

MIT licensed.
