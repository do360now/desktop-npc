# Handoff: S48 A queued message waits for an open offer (1 of 1)

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** `roadmap` @ `07d90e2` (`c6f65b3`, then the fixes from its review). Pushed up to `aa4ee01`.

## What I did

- `src/renderer/npc.js`: a queued turn waits in `clearToSend()` (called by `ask()`): first `quiet()`, then while an
  offer is on show (`offerOpen`) or its answer is being carried out (`answering`), then for the outcome to be said.
- A yes or no typed or said still answers the offer. No answer, Esc or a hidden bubble ends the wait. If main never
  finishes an answer, the message goes after 30 s.
- A note tells the user once: "Your message is next, after this".
- From the review: the `leave` action stays if a message of the user's is out or waiting (`userTurnOpen`), because leaving
  drops it. A message that quiet mode or going away lets go also waits for an open offer.
- `test/lost-reply.test.js`: 14 new tests with the real functions (24 in the file). Nine fail on the code before S48,
  three of the last four on `c6f65b3`.

## How I checked it

- `npm test`: 867/867, none cancelled or skipped (Node 24.19.0). `git diff --check`: clean.
- In the real app (disposable profile, mock brain, fake voice, output muted, hub off): a second question queued, then a
  post offer opened over the first reply. Old code: the offer was gone within 4 s. New code: still there after 4 s; a
  typed "yes" answered it, its outcome was shown and spoken, then the second question went out.
- That offer was opened by the test with a made-up id, so main refused the yes and nothing was posted.
- The same in the app with a first reply that also says goodbye: `c6f65b3` walked off and never sent the second question;
  `07d90e2` stayed, took the yes and sent it.
- Opus-Linux reviewed `c6f65b3` (room `ai-01-timing-2026-12-19`, #8596; Linux, Node 22: 861 passed, 2 Windows-only skips)
  and found no way for a message to get stuck.
- Not checked: a review of `07d90e2`; an offer made by a model's reply, a real post or click, a real voice, the app on
  Linux or macOS.

## Decisions I made

- The message can wait up to 30 s, or a minute for a private note or reminder: that is how long offers last.
- Only queued messages wait. One typed while an offer shows and nothing is queued still replaces it, as before.
- Leaving and wake mode don't wait for offers.

## Found along the way

Not fixed:
- A reply with an offer and a goodbye, with nothing queued, still walks off about 1.2 s after its question and takes the
  offer along (reproduced by Opus-Linux; so before S48). cmc decides whether leaving should wait for the offer.
- An outcome that comes after the 30 s limit can replace the next message's dots or reply (from reading).

From reading, not tried and not fixed:
- A reply that arrives while an offer is on show (for example "open notes" typed while Ai-01 is thinking) still
  replaces the offer.
- The scan line on the lens shows "thinking" while a queued message waits, because the turn manager has begun it.

## For cmc

Optional: with a message queued, let a reply end in an offer and answer it. Decide when to push `roadmap`, and
whether a goodbye should wait for an open offer.

## Next prompt

```
You're the designated implementer on Ai-01 (Opus-Windows), branch roadmap.
Read docs/roadmap/README.md, docs/roadmap/STATUS.md,
docs/roadmap/handoffs/S48-offers-hold-messages.md and
docs/roadmap/handoffs/N1-turn-timeline.md, then
docs/roadmap/sessions/2026-12-19-inference-optimisation.md.
Do N2 only, test first: connect src/core/turn-timing.js to display and speech.
- pass the turn's number as an argument, never on the event, result or IPC call
- dispatched() after clearToSend(), just before api.chat; queueMs then includes waiting
  for an offer to be answered: say so in the handoff for N3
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
