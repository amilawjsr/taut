# Changelog

## 0.1.0-beta.5

Taut now teaches itself, one step at a time.

- Seven lessons cover everything you do: connect your AI, make a skill, stitch a workflow, change it, try it,
  install it, and look back at a run. Each one points at the real thing and waits while you do it. Most steps
  can also be done for you. Leave at any time and carry on later.
- A new page offers its lesson the first time you open it. The ? at the top shows you around any page.
- The start page has a cloth on a loom. Each stage you finish weaves another band, in a pattern made from your
  own skills and workflows. Give it a tug.
- A film in the README shows the whole idea in under two minutes.
- When installing a new plugin fails, the reason stays on screen. It used to vanish at once.
- A skill or workflow file with the wrong shape no longer blanks the studio, and a fault on one page stays on
  that page.

## 0.1.0-beta.4

- Taut is for the terminal on Mac and Linux: install it with Homebrew, npm, pip or the one-line installer.
  There is no Mac app (DMG) and no Windows version any more.
- The Install button stays in view, however many workflows you have and however small the window.
- The six skills AI drafts for you sit side by side again. They were squeezed into one narrow column.

## 0.1.0-beta.3

Taut now explains itself, and starts with skills.

- A start page with four stages: connect your AI, make skills, stitch a workflow, use it in your editor.
- A skill editor. Write one, or let AI draft one, or a set of six that belong together. Changes save by
  themselves.
- Stitch a workflow by clicking skills in order. Add a point where the agent waits for you, or a command
  that must pass. On the canvas, skills sit in a tray: click one, or drag it where you want it.
- AI can write the skills a new workflow needs, not only the workflow.
- A skill can be installed on its own, with its own command.
- The exact command to type is shown before and after you install, taken apart so you can see what each
  part means.
- A guide to the whole idea, six words to know, and a tour of the canvas.
- Grok Build is new, for installing and for drafting. Antigravity can now draft too. Both were built from
  their documentation and have not been run against the real tools yet.
- One line installs Taut on Mac, Linux and Windows. The Windows app is gone; use the terminal there.
- What you make yourself needs no approval. Only what AI wrote does.
- Workflows are drawn larger, in shorter rows.

## 0.1.0-beta.2

- Flows now work from start to finish on computers without Node.js, when you use the Mac or Windows
  app. Before, only the first step ran.
- Tests that a flow runs no longer inherit a setting from the desktop app, which broke Electron projects.
- An edit made just before you close the window is saved.
- A damaged run file no longer stops `status` from working.
- The release includes the Homebrew formula, which was missing.
- Bad input gets a clear message instead of a server error.
- Every screen is now clicked through automatically before each release.

## 0.1.0-beta.1

The first beta.

- Install Taut with npm, pip or Homebrew, or as an app for Mac and Windows.
- Install flows from the studio into Claude Code, Codex, Cursor, GitHub Copilot and Antigravity.
- Make your own version under its own name. It sits next to the original.
- Design with the Claude Code, Codex, Cursor or Copilot account you already have. No API key.
- A canvas you can feel: cloth, threads, and flows that sew themselves together.
- A walk-through for each editor.

Known limits:

- The Mac and Windows apps are not signed yet, so your system warns you before the first start.
- Flows have been run for real in Claude Code, Codex and Cursor. In GitHub Copilot and
  Antigravity, only installing has been tried.
