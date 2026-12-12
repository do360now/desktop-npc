# Handoff: S11 Idle brain and activity panel (1 of 1, closes M3)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done (cmc's mic/camera/lock checks and the tray by eye still to come)
- **Stopped because:** done
- **Branch and last commit:** roadmap @ b908b9a M3 close-out: v0.5.0, release notes, README

## What I did

- `src/core/activity.js` (UMD): `roleFor(kind)` (tick/back → idle), `resolveRole(cfg,
  role)` (idle null or unknown provider → main), `usageFrom(kind, response)` (Ollama
  counts, OpenAI `usage`, Claude `usage` incl. cache tokens), `createLog()`: 200-turn
  ring buffer, field whitelist (text can't get in), hour/day totals that count past the cap.
- `src/brain.js`: each `ask*` returns `{ text, usage, image }`; `think()` adds `usage`
  and `image` (a picture really went) to answers and failures (not to aborted/stale).
  No prompt change, so `PROMPT_VERSION` stays 4.
- `src/main.js`: `brainCfg.idle`; `runtime('main'|'idle'|providerId)`; `npc:chat` routes
  by role and logs each turn (`logTurn`); `useIdleBrain()` saves without `forget()`;
  `warmUpBrains()`; tray "Brain: <model> · Idle: same" and **Activity...**; IPC
  `brain:save-idle`, `brain:test-idle` (a quiet tick, not remembered), `activity:get`.
- Settings window: "Brain for idle moments" section (provider or "Same", model, Find,
  Test, Save, two-local-models warning); window 860 px tall.
- `src/renderer/activity.html|js`: list, hour/day totals, presence, both brains; 3 s refresh.
- Close-out: 0.5.0 (package + lock), `docs/release-notes/v0.5.0.md`, README.

## How I checked it

- `npm test`: 148/148 (new `test/activity.test.js`; brain tests updated for the new shape).
- In the app over CDP, throwaway profile, main qwen3:8b, idle mistral:latest: a forced
  tick went to mistral (idle), a typed question to qwen3 (main), Ollama tokens logged,
  no text. Activity and settings pages rendered and screenshotted with real data; the
  warning shows. Idle Test answered; Save "same" wrote `idle: null` with 0 resets.
  Send away / call back: active → hidden → active.
- Not checked: the tray menu by eye, Listen and See on/off, lock/unlock (cmc's machine
  and session), a cloud brain's token counts (no key used).

## Decisions I made

- The idle brain uses its provider's saved address and key; only the model is its own.
- Failures exclude `cancelled` and `stale` in the totals; they still show in the list.
- The log lives in memory only, cleared on quit. Totals keep a day of tiny records.
- A failed request reports `image: false` unless the provider answered (small under-count).

## Found along the way

- `brain:save` (main brain) reloads the settings form, so an unsaved idle edit is lost.
- The settings window doesn't fit a 768 px screen; it scrolls but isn't resizable.

## For cmc

- `npm start`: tray shows "Brain: qwen3:8b · Idle: same" and **Activity...**. In Brain
  settings set an idle model; let it tick; Activity shows ticks on the idle brain.
- M3 full check on your machine: Listen on/off, See on/off, Win+L for 6+ min then unlock.
- Merge `roadmap` into `main` and, if you want, tag `v0.5.0` (release is still blocked by S06 billing).

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S12 only: docs/roadmap/sessions/S12-voice-settings.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
