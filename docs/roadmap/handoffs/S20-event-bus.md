# Handoff: S20 Event bus and mock brain (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** roadmap @ 6e12657 S20: event bus in main, activity panel subscribes, mock brain and end-to-end brain tests

## What I did

- `src/core/bus.js` (UMD, tested): `create({ log, strict })` -> `on(type, fn) -> off`,
  `emit`, `count`; handlers in order, each gets a shallow copy, throws caught and logged;
  unknown types refused. `Bus.onChange(bus, type)` emits snapshots only on change. The
  event table is at the top of the file and in `docs/architecture.md`.
- `main.js`: `const bus` near the top. `input` and `reply` in `npc:chat` (`emitReply`
  replaced `logTurn`); `state` from `reportState()`, called at the top of `refreshTray()`
  and in `applyPresence()`; `reminder` and `input` (kind `reminder`) in `deliverReminder`,
  snoozed/done in `reminder:act`; `speech` from a new `npc:speech` IPC (preload
  `npc.speech`, sent by the overlay's `speaker.speak` wrapper in `npc.js`).
  `AI01_DEBUG_BUS=1` logs every event.
- Activity panel: `Activity.subscribe(bus, log)` (one entry per `reply`).
- `scripts/mock-brain.mjs` (`npm run mock-brain`): exports `start({ port, scenario })`,
  `validFixtures()`, `SCENARIOS`. Scenarios ok/slow/error/garbage/ratelimit/auth via
  `?scenario=`, header `x-mock-scenario`, path prefix `/slow/v1`, or `--scenario`.
- `test/bus.test.js` (12), `test/e2e-brain.test.js` (10). README build section and file
  table; `docs/architecture.md`.

## How I checked it

- `npm test`: 303/303.
- App with throwaway profiles over DevTools, `AI01_DEBUG_BUS=1`: mock brain: typed turn
  -> input, reply (tokens, actions, mood), speech started/ended, state on summon. Ratelimit,
  error, garbage: right bubble text, `state.brain` goes to the code and back to `ok`; the
  Activity list filled through the subscriber. Real brain (Ollama qwen3:8b): answered, logged.
- Not checked by hand: listen modes, camera, lock and reminders firing in the app (they
  emit from code paths I only added one line to; `state` reaches them through `refreshTray`).

## Decisions I made

- `reply` carries more than the plan's fields (`kind, at, image, clip, inTokens,
  outTokens`). These are still metadata, and the activity panel needs them.
- `state` also has `listening` (is the mic really open), next to `listen` (the mode).
- A cancelled or stale turn is a `reply` with code `cancelled` / `stale`, as before in Activity.
- A slow request whose client hangs up is dropped by the mock (no late write).

## Found along the way

- A second typed turn during a slow one queues behind it (S02 design), so in demos the
  `slow` scenario shows the wait; the cancel fence is covered by the e2e tests.

## For cmc

- Optional: `npm run mock-brain`, Brain settings > Local server, `http://127.0.0.1:8089/v1`,
  model `mock`; try `/slow/v1`, `/ratelimit/v1`. Then back to your real brain.
- Waiting items from earlier sessions are unchanged (see STATUS).

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S21 only: docs/roadmap/sessions/S21-hub-connection.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
