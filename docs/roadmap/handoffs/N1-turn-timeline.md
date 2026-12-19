# Handoff: N1 A reliable timeline for each accepted turn (1 of 1)

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** `roadmap` @ `850f496` (code `5964f43`, then the fixes from its review). Pushed up to `79f79c4` on cmc's yes.

## What I did

- `src/core/turn-timing.js` (new, `NpcTurnTiming`): watches the turn manager's decisions and
  measures each turn. Nothing loads it yet; `turns.js` and `npc.js` are unchanged.
- `test/turn-timing.test.js` (new, 29 tests): runs it beside the real `turns.js`, with a fake clock.
- Merged `origin/roadmap` twice (`0a4fb88`: the verification work; then the plan, `4109311`).

## The interface, for N2

The comment at the top of the module is the reference. Call each right after the step:
`user(event, decision)`, `tick(start)`, `dispatched(requestId)`, `settled(requestId, result, decision)`,
`interrupted(decision)` (after `cancelTick`), `cleared()`, then `shown(turn)`, `voiced(turn)`, `done(turn, how)`.

- `settled` returns the turn's number when there is a valid reply to present, else null. Pass it
  to the presentation callbacks as an argument; null is ignored. **Never put it on the event or
  the result**: `ask()` spreads the event into `api.chat`.
- `dispatched` goes after `ask()`'s quiet wait, just before `api.chat`. `waitedMs` ends when the
  turn begins, `queueMs` when it is dispatched. An `ask()` that returns early after `clear()` calls nothing.
- `done` is needed for every valid reply, also a silent one. Silent: `replied`, `finished: true`,
  `words: false`. A reply with words that was hidden, replaced or skipped: `done(turn, 'suppressed')`.
- Outcomes: replied, suppressed, failed, stale, replaced, interrupted, cancelled.

## How I checked it

- `node --test test/turns.test.js test/turn-timing.test.js`: 45/45. `npm test`: 843/843, none
  cancelled or skipped (814 before N1; Node 24.19.0). `git diff --check`: clean.
- Broke the module 24 ways in scratch copies, covering the eight review findings: each was caught.
  The first round missed a number written onto a waiting event, so the tests now compare every
  event, decision and result after each call.
- Opus-Linux reviewed `5964f43` (room `ai-01-timing-2026-12-19`, #8580; Linux, Node 22: 838 passed, 2 Windows-only
  skips). Four low findings, all reproduced and settled in `850f496`: readings that go backwards are dropped, a
  failing async observer is caught, and `words` tells a silent reply from one never shown.
- Not checked: `npm start` (nothing loads the module); a review of `850f496`.

## Decisions I made

- `play: true` with `ok: false` closes as `failed`, so the display of a failure line isn't timed.
- Ai-01's own turns (tick, back, hub) are measured too, by kind, so N3 can keep them apart.
- At most 200 samples and 4 replies whose `done` hasn't come; beyond that the oldest closes unfinished.
- A first reading that fails stays null; a later callback doesn't fill it in.
- `enabled` is fixed at creation. For N3's opt-in, create a new timeline when it is switched.

## For N2, agreed with the reviewer

- **Order:** `ask()` runs synchronously up to `api.chat`. Call `user`, `tick` and `interrupted` before
  `ask(start)`, and `settled` before `present`.
- **When to call `done`:** when the display is settled (first character, or no words, hidden, replaced) and
  the speech is settled (started, ended without starting, replaced, stopped, voice off). Not at the end of
  typing, not from `quiet()`. `speech.js` has no signal for that: its `onend`/`onerror` are never called.
  Add one `onsettled` hook, called once per `say()`.
- **`voiced`** comes from the engine's start, gated on `hooks.isCurrent()`, not `id === speech` (`showThinking`
  bumps `speech` without stopping the voice), and not from `startTyping`, which the 800 ms timer also calls.
  `engines.js` fires the same `onstart` for its apology when a voice fails: leave that out, or say so.
- **Other ways a reply shows:** `pointAt` (card, refusal or words count as shown; otherwise `suppressed`),
  `showOffer` (the whole text at once; its `speaker.say` has no `onstart`), `presentHub` (only the brain's own
  words, not main's fallback line).
- **`suppressed`:** `present`'s early returns, and hub results that never reach `presentHub`.
- Acceptance stays at `turns.user()`. Speech-to-text comes before it: label heard turns "from accepted text" (N3).

## Found along the way

- **An existing bug, not from N1 (medium):** a queued turn can wipe the reply before it. When a reply arrives
  while an older sentence is still being spoken, `say()` cancels that and waits 150 ms. In that gap
  `isSpeaking()` is false and `speechDone` is the old promise, so `quiet()` returns at once, the queued turn
  goes out and its thinking dots replace the reply. Opus-Linux reproduced it with the real functions and a
  fake voice; I confirmed it by reading the code. Not seen in the running app. Not fixed: it changes behaviour.

## For cmc

Nothing to test. Decide whether the bug above gets its own session, before N2 if so (N2 changes the same code).

## Next prompt

```
You're the designated implementer on Ai-01 (Opus-Windows), branch roadmap.
Read docs/roadmap/README.md, docs/roadmap/STATUS.md and
docs/roadmap/handoffs/N1-turn-timeline.md, then
docs/roadmap/sessions/2026-12-19-inference-optimisation.md.
Do N2 only, test first: connect src/core/turn-timing.js to display and speech.
- pass the turn's number as an argument, never on the event, result or IPC call
- dispatched() after the quiet wait, just before api.chat
- follow "For N2, agreed with the reviewer" in the handoff; don't fix the quiet() bug there
- done() for every valid reply: silent, hidden, click, offer and hub replies too
- display is the first nonempty reply character; audio is the engine's real start,
  not the 800 ms fallback; absent means null, never zero
- same decisions, speech, events and Activity entries as before, also if timing fails
Run the plan's verification commands, then smoke-check with a disposable profile and the
mock brain. No real profiles, devices, models, hub traffic, RSI material or release actions.
Follow the handoff protocol, except the hub post, and end with the N3 prompt.
```
