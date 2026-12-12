# Handoff: post-S22 wrap-up (planning session, no S23 plans)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done
- **Stopped because:** cmc chose to wrap up for now instead of planning S23+
- **Branch and last commit:** main (roadmap merged and removed), see `git log -1`

## What I did

- Asked cmc: parked ideas or a new brainstorm. cmc: wrap up; commit, merge and push
  everything; build and install the new Windows version on this PC.
- Merged cmc's `origin/main` commit 3609170 (onnxruntime-node pinned to 1.23.2 for Intel
  Macs) and then `roadmap` (S20-S22, v0.8.0) into `main`; no conflicts. Pushed `main`.
  Deleted the `roadmap` branch (the next roadmap session creates it again from `main`).
- `npm ci`, `npm test` (350 pass), `npm run dist`: `dist/Ai-01-Setup-0.8.0.exe`.
  Packaged self-test (`AI01_SELFTEST`) exit 0; the win32 x64 onnxruntime binding is in
  `app.asar.unpacked`.
- Installed it here silently: `%LOCALAPPDATA%\Programs\desktop-npc\Ai-01.exe`, Start menu
  shortcut "Ai-01". Not launched.

## Not done

- No tags (v0.5.0-v0.8.0 are untagged); no GitHub Release: Actions are still blocked by
  the billing lock (S06), and a tag push would only start a failing run.
- No S23+ plans. Ideas for later are in DECISIONS.md "Parked" and the S22 retrospective
  in ai-01-roadmap (#7294).

## Found along the way

- `npm ci` warns that onnxruntime-node's postinstall was not allowed (allow-scripts). On
  Windows the binaries ship in the package, so Kokoro is unaffected; on a Mac check it.
- `dist/` still holds old 0.3.0 and 0.4.0 installers (gitignored).

## For cmc

- Start Ai-01 from the Start menu and check it runs; the "Waiting on cmc" list in
  STATUS.md is still open.
- When you want to continue: fix GitHub billing (releases), tag v0.8.0, and pick parked
  ideas or a brainstorm (next prompt below).

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links (post-S22 wrap-up).
3. The planned roadmap (S01-S22) is done. Read the "Parked" table in
   docs/roadmap/DECISIONS.md and the S22 retrospective in the hub room ai-01-roadmap
   (#7294; node scripts/hub.mjs read --last 10). Ask cmc whether to pick parked ideas or
   run a new brainstorm in ai-01-features; then write the chosen work as new session plans
   (sessions/S23-*.md ...), add their rows to STATUS.md, and stop. Don't build them yet.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
