# S48: A queued message waits for an open offer

**Milestone:** after 0.16.3 · **Size:** S · **Chosen by:** cmc, 2026-12-19 (before N2, which changes the same code)

## Why

Found by Opus-Linux in the S47 review (`ai-01-timing-2026-12-19` #8590). When a reply ends in an offer ("Post this to
...?", "Click there?"), a message that was already queued takes the offer away as soon as the question has been spoken,
or at once with the voice off. It can't be answered any more.

## Scope

- `src/renderer/npc.js`: a queued turn goes out only when no offer is on show and the outcome of an answered one has been
  said. An offer ends as before: a yes or no, its time running out, or its bubble being hidden or replaced. A note says
  that the message is next.
- `test/lost-reply.test.js`: the real offer functions, beside the ones already there.

Not in scope: a message typed while an offer shows and nothing is queued (it replaces the offer, as before); a reply
that arrives while an offer is on show; leaving and wake mode, which don't wait for offers.

## Done when

- [x] Tests for yes, no, no answer, voice off, hiding, reset and an answer that never returns.
- [x] Seen in the running app, with a disposable profile, the mock brain and a fake voice.
- [x] `npm test` passes. Record the checks in the handoff.
