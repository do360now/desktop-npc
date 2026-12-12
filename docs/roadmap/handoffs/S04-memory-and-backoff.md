# Handoff: S04 Tick memory hygiene and error circuit breaker (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), owner
- **State:** done; M1 closed (v0.4.0)
- **Stopped because:** done
- **Branch and last commit:** roadmap @ ad52a2d S04: keep the conversation through quiet spells; back off when the brain fails

## What I did

- `src/brain.js`: `history` is now `{ kind, user, assistant, at }` per exchange, flattened
  for the model. `trimHistory()` after each commit: 3 newest ticks, then 15 exchanges.
  Trimmed ticks are counted (`hidden`), and the next tick's text gets
  `(N quiet ticks over M minutes are not shown.)`. The count resets on a user exchange
  and on `forget()`. `PROMPT_VERSION` 2 (reply fixtures needed no other change).
- `BrainError(message, code, retryAfter)`; every throw has a code (see the plan's table).
  Claude also maps `APIConnectionTimeoutError` to timeout and `NotFoundError` to model.
  `parseRetryAfter()` reads seconds or an HTTP date. `think()` failures return
  `error: { code, retryAfter }`.
- `src/core/breaker.js` (UMD, new): `report(result)`, which returns the state plus `wait`
  (seconds, `Infinity` when suspended, `null` when OK). Also `reset()` and `state()`.
- `src/renderer/npc.js`: `st.brainOk` is gone. While failing, Ai-01 wanders every 5-12 s
  and asks the brain again only when the breaker's wait runs out. It sends
  `api.brainState({ ok, code })` to main when the state changes. `reset` and the new
  `retry` message reset the breaker (`retry` also asks for a tick at once).
- `src/main.js`: the tray shows `Brain: not responding | key not accepted | model not
  found (Retry now)` while failing; clicking it sends `retry`. Saving a key alone also
  sends `retry`. The console logs `[brain] <time> <kind> failed: <code>` and health changes.
- `src/preload.js`, `src/renderer/index.html`: wiring. `package.json` and lock: 0.4.0.
  README Status: one line about the 0.4.0 fixes.
- Tests: `test/breaker.test.js` (8), plus 10 new tests in `test/brain.test.js` (trimming,
  note, error codes, retry-after).

## How I checked it

- `npm test`: 82/82 pass.
- Live, throwaway profile, Ollama pointed at a dead port: ticks failed as `unreachable`
  at 10:59:13, 10:59:39 (26 s, within 30 ± 20%) and 11:01:03, and health went to main.
- cmc by hand on `npm start`: the tray retry item appeared with the dead port, typing
  worked again after recovery, and camera, Listen, send away and call back all worked.
- Not checked: clicking "Retry now" itself (recovery went through Save, which runs the
  same reset); a bad cloud API key; a real 429 with retry-after (unit-tested only).

## Decisions I made

- Breaker countdowns pause while Ai-01 walks or is held, like ticks always have, so the
  real gaps are a bit longer than the formula (84 s for the 60 s step).
- User turns count toward the breaker too: one success resets it, and a failure extends it.
- A result with no code (an IPC exception) counts as `server`; `max_tokens` counts as
  `scrambled`. When Ai-01 is called back, a failing brain keeps its backoff.

## Found along the way

- Before S04, one failed tick set `brainOk = false`, and only a user turn could set it
  back, so ticks stopped for good. That is fixed now as part of the breaker.
- `safeStorage.isEncryptionAvailable` logs a deprecation warning on current Electron.

## For cmc

- Review the `roadmap` branch and merge M1 into `main` when you're happy (I won't push
  or tag without you).

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S05 only: docs/roadmap/sessions/S05-doctor-first-run.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
