# Changelog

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
