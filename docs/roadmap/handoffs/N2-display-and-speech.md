# Handoff: N2 Connect the timeline to display and speech (1 of 1)

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** `roadmap` @ `a7a4293`. Not pushed, not reviewed.

The review of `07d90e2` (S48) came first: no findings (room `ai-01-timing-2026-12-19`, #8599).

## What I did

- `src/renderer/npc.js`: `const timing = NpcTurnTiming.create()` is told of every step of a turn. The turn's number goes
  as an argument through `present`, `say`, `pointAt`, `presentHub` and the offers. `watchReply(turn)` calls `done()` when
  the display and the speech are both settled.
- `src/core/speech.js`: two new hooks for `say()`. `onvoice`: the engine really started on this sentence and it wasn't
  replaced. `onsettled`, once per `say()`: it started, or it never will.
- `src/core/engines.js`: calls `onvoice` for the text itself, not for the apology when a voice fails.
- `src/core/turn-timing.js`: `done(turn, 'suppressed')` for a reply without words now closes as `replied`.
- `src/renderer/index.html` loads the timeline. No change in main, the preload or the bus.
- Tests: `test/turn-wiring.test.js` (new). The harness of `lost-reply.test.js` moved to `test/overlay.js`, for both; its
  24 tests are unchanged.

## For N3: what the numbers mean

- Read them with `timing.samples()` in the overlay (at most 200, in memory). **It is on now, and nothing reads it.** N3
  makes it opt-in: create the timeline with `enabled: false`, and a new one when it is switched.
- **`queueMs` includes waiting for an offer to be answered** (S48), up to 30 s or a minute, besides hearing out the reply
  before it. `displayMs` and `speechMs` start at acceptance, so they include it too. Don't call it model time.
- `roundTripMs` starts just before `api.chat`, so it includes grabbing a camera frame, IPC and retries in main.
- `displayMs`: the first visible character. With the voice on the bubble waits for the voice, at most 800 ms, so it is
  often equal to `speechMs`. An offer's card counts as shown, all at once, also when the reply has no words of its own.
- `speechMs`: the voice engine's start, not sound from the speaker. After a failed voice it is the reply's start, after
  the apology; `displayMs` is then the apology's start, because the bubble types along with it.
- Null means it didn't happen. Silent: `replied`, `finished`, `words: false`, both null.
- Failure lines (`failed`) and main's plain hub line aren't timed as replies. Hub, tick and back turns have their own kind.
- If main never answers a click reply, its turn stays open until a reset, leaving or newer replies close it, `finished: false`.

## How I checked it

- Node 24.19.0. `turns` and `turn-timing`: 46/46. `npm test`: 898/898, none cancelled or skipped (867 before).
  `git diff --check`: clean.
- The harness ran 1032 scenarios on the code before and after N2: the same bubble, voice, speech events, requests and
  notes. A test also compares the timeline on, off, with a broken clock and with a broken observer.
- Broke the wiring 34 ways in scratch copies: all caught, after two tests were added for gaps this found.
- In the real app (disposable profile, mock brain, fake voice, output muted, hub off): a spoken reply, a queued one, a
  silent one, a private offer, voice off, a tick and a failure gave the expected samples. The spoken and the queued
  reply matched the page's own stopwatch within 60 ms. One `reply` event per turn, nothing of the timeline in a request.
- Not checked: a review; a real or neural voice, a click, a post offer or a hub notice in the app; Linux and macOS.

## Decisions I made

- Nothing crosses IPC, so the plan's "private, typed metadata path" wasn't needed.
- What an offer says aloud counts as the reply's speech, as agreed in the N1 handoff.

## Found along the way

Nothing new. Still open from S48: whether a goodbye should wait for an open offer.

## For cmc

Nothing to test. Decide when to push `roadmap`, and whether N2 gets a review before N3 (the last reviewer has signed off,
so it would be a fresh one).

## Next prompt

```
You're the designated implementer on Ai-01 (Opus-Windows), branch roadmap.
Read docs/roadmap/README.md, docs/roadmap/STATUS.md and
docs/roadmap/handoffs/N2-display-and-speech.md, then
docs/roadmap/sessions/2026-12-19-inference-optimisation.md.
First read the review of a7a4293, if there is one, and settle any real problem in it:
node scripts/hub.mjs read --room ai-01-timing-2026-12-19 --since 8599
Do N3 only, test first: explain delays and show local summaries.
- src/brain.js: count format attempts, final mode, finish category and parse repairs;
  same retry rules, requests, privacy fences and call counts as before
- Activity: opt-in, in memory only; the timeline is off until it is switched on
- follow "For N3: what the numbers mean" in the N2 handoff: queueMs includes waiting for
  an offer to be answered; label heard turns "from accepted text"
- typed and heard turns apart from tick, back and hub; sample counts, median and
  nearest-rank p95, sparse samples labelled; null is never counted as zero
- if samples cross IPC: only known enums and finite bounded numbers, unknown fields dropped;
  no turn numbers in exported history, no files, no new dependencies, nothing remote
- same decisions, speech, events and one Activity entry per reply as before;
  test/turn-wiring.test.js and test/lost-reply.test.js keep passing
Run the plan's verification commands, then smoke-check with a disposable profile and the
mock brain. No real profiles, devices, models, RSI material or release actions, and no hub
traffic except reading that room.
Follow the handoff protocol, except the hub post.
```
