# Handoff: S05 Setup check and first-run brain setup (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** roadmap @ 2cb577d S05: Check my setup (tray, window, npm run doctor) and first-run brain setup

## What I did

- `src/doctor.js` (new, plain Node): `runChecks(ctx)`, `brainChecks(ctx)`, `brainWorks()`,
  `report(results, meta)`. Electron/OS probes come in through `ctx`; a missing probe
  gives `skip`. All result strings are scrubbed of `rt.apiKey`; URLs lose `user:pass@`.
  The test reply uses `think(..., remember = false)` with a 30 s abort signal.
- `src/brain.js`: exports `ollamaCapabilities` (no prompt change, no version bump).
- `src/main.js`: `AI01_PROFILE=<dir>`; `doctorCtx()` (hidden-page voice count,
  PowerShell `System.Speech` probe, `getMediaAccessStatus`, `hotkeyState` from
  `registerHotkeys()`); tray **Check my setup...** → `openDoctor()`; `--doctor` branch
  (`doctorCli`) prints the report and exits 1 on any `fail`; first run =
  no `brain.json` at startup → `firstRunCheck()` after the overlay loads → saves
  `brain.json` if the brain answers, else `openSetup()`. `useBrain()` closes the setup
  window. IPC: `doctor:*`, `setup:*`, `app:copy` (main's clipboard; the page's
  permission handler blocks `navigator.clipboard`).
- `src/renderer/doctor.html/.js`, `setup.html/.js` (new); `src/preload.js` wiring.
- `package.json`: `npm run doctor`. README: "If something doesn't work", tray table row,
  file table row. `test/doctor.test.js`: 11 tests.

## How I checked it

- `npm test`: 93/93 pass. `AI01_SELFTEST` launch: clean.
- `npm run doctor` on this PC: 8 OK, 2 skip, exit 0. With `AI01_PROFILE` profiles:
  Ollama on a dead port → FAIL + fix, exit 1; model `nosuch:1b` → FAIL with
  `ollama pull` and the installed models, exit 1.
- A scratch harness loading `main.js` with fetch to :11434 failing, empty profile: the
  setup window opened, no `brain.json`; "Later" closed it; the doctor window showed the
  same results as the CLI. Then Ollama back + "Check again": `brain.json` saved, window
  closed. Empty profile with Ollama working: no window, `brain.json` saved. Screenshots
  checked by eye.
- Not checked: clicking the tray item itself (same window and IPC as the harness used);
  a cloud provider with a real key; Mac.

## Decisions I made

- Denied mic/camera, no voices, missing recogniser and taken hotkeys are `warn`, not
  `fail`: Ai-01 still works without them. Exit code 1 means the brain is broken.
- Brain checks after a `fail` are `skip` (no 30 s wait on a dead brain).
- "Later" doesn't write `brain.json`, so the setup window returns on the next start
  until a brain works (the plan: save once a choice works).
- `--doctor` takes the single-instance lock with `{ doctor: true }`; a running Ai-01
  ignores that (no summon), and hotkeys are then `skip`.

## Found along the way

- Unintegrated S04 follow-up branches from before the one-implementer rule:
  `roadmap-04-codex4` (0d03af2) and `roadmap-s04-neon4` (3ed3962). Both claim real
  fixes (e.g. a stale quiet-tick note in history, `{ok:false, error:{}}` resetting the
  breaker). Worth a review session before M2 ships.
- The Brain menu lists `glm-5.2:cloud` among Ollama models: an Ollama cloud model sends
  the conversation off the machine despite the "Local" label.

## For cmc

- Click tray > **Check my setup...** once, and try `npm run doctor`.
- Decide what to do with the two S04 branches above (review session, or drop them).

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S06 only: docs/roadmap/sessions/S06-release-pipeline.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
