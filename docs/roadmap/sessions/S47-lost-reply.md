# S47: A queued message must not wipe the reply before it

**Milestone:** after 0.16.3 · **Size:** S · **Chosen by:** cmc, 2026-12-19 (before N2, which changes the same code)

## Why

Found by Opus-Linux while reviewing N1 (`ai-01-timing-2026-12-19` #8579). Send a second message while
Ai-01 is still answering, and the first reply can disappear before it is shown.

A queued turn waits in `quiet()` (`src/renderer/npc.js`) for the reply before it to be heard. `quiet()` looks at
`speechDone` and `isSpeaking()`. With the voice on, `say()` starts typing only when the voice starts (or after
800 ms). Until then `speechDone` is the previous bubble's and, after a cancel (150 ms) or while the sound device
wakes, `isSpeaking()` is false. So `quiet()` returns at once and the thinking dots replace the reply.

The same gap: a click reply (`pointAt`) says its words only after main has answered.

## Scope

- `src/renderer/npc.js`: `quiet()` also waits for a reply that is still to come into the bubble. It stops waiting
  when the bubble is replaced or hidden, and never waits for ever.
- `test/lost-reply.test.js`: the real functions from `npc.js` with the real `speech.js`, a fake voice and a fake clock.

Not in scope: `speech.js`, `turns.js`, the timeline (N2), offers that a queued message replaces.

## Done when

- [x] Tests for both paths fail on the old code and pass on the new.
- [x] Seen in the running app, with a disposable profile, the mock brain and a fake voice.
- [x] `npm test` passes. Record the checks in the handoff.
