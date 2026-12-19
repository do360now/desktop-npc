# Handoff: N1 A reliable timeline for each accepted turn (1 of 1)

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** `roadmap` @ `5964f43` (code); this handoff follows it. Not pushed.

## What I did

- `src/core/turn-timing.js` (new, `NpcTurnTiming`): watches the turn manager's decisions and
  measures each turn. Nothing loads it yet; `turns.js` and `npc.js` are unchanged.
- `test/turn-timing.test.js` (new, 26 tests): runs it beside the real `turns.js`, with a fake clock.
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
  `displayMs: null`. Deliberately not presented: `done(turn, 'suppressed')`.
- Outcomes: replied, suppressed, failed, stale, replaced, interrupted, cancelled.

## How I checked it

- `node --test test/turns.test.js test/turn-timing.test.js`: 42/42. `npm test`: 840/840, none
  cancelled or skipped (814 before N1; Node 24.19.0). `git diff --check`: clean.
- Broke the module 21 ways in scratch copies, covering the eight review findings: each was caught.
  The first round missed a number written onto a waiting event, so the tests now compare every
  event, decision and result after each call.
- Not checked: `npm start` (nothing loads the module); a review by another agent.

## Decisions I made

- `play: true` with `ok: false` closes as `failed`, so the display of a failure line isn't timed.
- Ai-01's own turns (tick, back, hub) are measured too, by kind, so N3 can keep them apart.
- At most 200 samples and 4 replies whose `done` hasn't come; beyond that the oldest closes unfinished.
- A first reading that fails stays null; a later callback doesn't fill it in.
- `enabled` is fixed at creation. For N3's opt-in, create a new timeline when it is switched.

## Found along the way

For N2 to settle (none is a bug today):
- When to call `done`: the 800 ms fallback shows the bubble before the voice starts, so `done` at
  the end of typing could lose a late audio start.
- Replies not shown by a plain `say()` in `present`: the click path (`pointAt` says the words
  later), the post and private offers, and `presentHub`.
- Acceptance is `turns.user()`. The `quietWords` round trip to main comes before it, and so does
  turning speech into text; neither is in these numbers.

## For cmc

Nothing to test. Decide whether someone reviews N1 before N2, and when to push `roadmap`.

## Next prompt

```
You're the designated implementer on Ai-01 (Opus-Windows), branch roadmap.
Read docs/roadmap/README.md, docs/roadmap/STATUS.md and
docs/roadmap/handoffs/N1-turn-timeline.md, then
docs/roadmap/sessions/2026-12-19-inference-optimisation.md.
Do N2 only, test first: connect src/core/turn-timing.js to display and speech.
- pass the turn's number as an argument, never on the event, result or IPC call
- dispatched() after the quiet wait, just before api.chat
- done() for every valid reply: silent, hidden, click, offer and hub replies too
- display is the first nonempty reply character; audio is the engine's real start,
  not the 800 ms fallback; absent means null, never zero
- same decisions, speech, events and Activity entries as before, also if timing fails
Run the plan's verification commands, then smoke-check with a disposable profile and the
mock brain. No real profiles, devices, models, hub traffic, RSI material or release actions.
Follow the handoff protocol, except the hub post, and end with the N3 prompt.
```
