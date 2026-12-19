# Handoff: S47 A queued message must not wipe the reply before it (1 of 1)

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** `roadmap` @ `e7d94e4` (the fix `4af8cb9`, then one from its review). Pushed up to `19803fa`.

## What I did

- `src/renderer/npc.js`: `unsaid` holds the number of the bubble whose words are still to come. `say()` sets it
  until typing starts, `pointAt()` until main has answered a click reply. `quiet()` waits for it first: until that
  bubble is replaced or hidden, and at most 30 s.
- The same gap let a spoken goodbye be cut off by leaving, and wake mode count its reply time too early. Both use
  `quiet()`, so both are fixed.
- `present()` tells main a reply is over (`api.replied`) only after `pointAt()` has started, so that holds for
  click replies too (from the review).
- `test/lost-reply.test.js` (10 tests): the real functions out of `npc.js`, with the real `speech.js` and
  `turns.js`, a fake voice and a fake clock. Six fail on the old code.

## How I checked it

- `npm test`: 853/853, none cancelled or skipped (Node 24.19.0). `git diff --check`: clean.
- In the real app (disposable profile, mock brain, fake voice, output muted): two questions typed in a row, with an
  older sentence still being said. Old code: the first reply never fully shown. New code: shown and spoken, then the
  second question went out.
- Opus-Linux reviewed `4af8cb9` (room `ai-01-timing-2026-12-19`, #8590; Linux, Node 22: 850 passed, 2 Windows-only
  skips): no blocking finding, and nothing found that makes `quiet()` wait when it shouldn't.
- Not checked: a review of `e7d94e4`, which came after the app check above; a real voice, Kokoro or the speech API, a real `/screen` click reply in the app (only in the tests),
  the app on Linux or macOS.

## Decisions I made

- The second message now goes out later, after the first reply has been heard. That was always the intent.
- A wake-up of the sound device longer than 800 ms is not waited for once the bubble is typed, so a device that
  never wakes can't hold up the next message.

## Found along the way

- A queued message takes away a post or click offer: at once with the voice off, or when the short question has been
  spoken. Nothing is posted or clicked by mistake; the offer just can't be answered any more. Opus-Linux reproduced
  it. It was so before S47. Not fixed: cmc decides whether a queued message should wait for an offer.

## For cmc

Optional, with your own voice: send a second message while Ai-01 is still answering the first. Both replies should
be shown and spoken, in order. Decide when to push `roadmap`.

## Next prompt

```
You're the designated implementer on Ai-01 (Opus-Windows), branch roadmap.
Read docs/roadmap/README.md, docs/roadmap/STATUS.md, docs/roadmap/handoffs/S47-lost-reply.md
and docs/roadmap/handoffs/N1-turn-timeline.md, then
docs/roadmap/sessions/2026-12-19-inference-optimisation.md.
Do N2 only, test first: connect src/core/turn-timing.js to display and speech.
- pass the turn's number as an argument, never on the event, result or IPC call
- dispatched() after the quiet wait, just before api.chat
- follow "For N2, agreed with the reviewer" in the N1 handoff
- done() for every valid reply: silent, hidden, click, offer and hub replies too
- display is the first nonempty reply character; audio is the engine's real start,
  not the 800 ms fallback; absent means null, never zero
- same decisions, speech, events and Activity entries as before, also if timing fails;
  test/lost-reply.test.js keeps passing and shows how to test npc.js functions
Run the plan's verification commands, then smoke-check with a disposable profile and the
mock brain. No real profiles, devices, models, hub traffic, RSI material or release actions.
Follow the handoff protocol, except the hub post, and end with the N3 prompt.
```
