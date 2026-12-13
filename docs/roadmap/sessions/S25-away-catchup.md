# S25: While I was away, catch-up and the return cue

**Milestone:** after 0.9 · **Size:** M · **Depends on:** S24

## Goal

Messages that arrived while Ai-01 was disconnected or off reach the list silently,
whatever their age. When cmc comes back to the desk and catch-up items arrived, Ai-01
says one line and shows the envelope once.

## What exists

- hub.js: the hello sends `since_seq` (the saved seq, or `NO_REPLAY` the first time).
  On `welcome`, `f.seq` is used only when no seq was saved. `take()` marks a message
  `old` when it is older than `maxAgeMs`; `onHubMessage` returns early for those, so
  they are lost; a replayed message younger than that is treated as live and can be
  spoken.
- The hub (helloai-hub, apps/hub/src/hub.ts, browser `onHello`) sends `welcome` with its
  latest seq and only then replays from `since_seq`, in order. **Read in source by Astra
  and Fable; run by nobody.**
- `applyPresence` calls `pumpHub()` on every transition to a state that is not away.

## Do

0. **First, confirm welcome-before-replay against the running hub** with a reconnect
   test. If the hub replays before the welcome, stop and report: the fallback is a hub
   change, which is out of scope.
1. **hub.js:** on every welcome, remember `f.seq` as the catch-up limit for that
   connection. Keep sending the saved seq as `since_seq`; never switch to the no-replay
   cursor when a seq is saved. In `take()`, pass `{ catchUp: m.seq <= limit }` to
   `onMessage` alongside `old`.
2. **main.js `onHubMessage`:** a catch-up message with a reason goes to the away list and
   nowhere else: not into `hubGate`, no bubble, no speech, whatever its age. A message
   above the limit that is older than `maxAgeMs` is still dropped, as today, so a skewed
   clock cannot speak yesterday as news. Live messages behave exactly as today.
3. **The cap** from S24 applies: a week away gives the row and "and N more".
4. **Return to the desk.** The line is for catch-up items only: messages held live while
   cmc is away are already delivered by the gate on return. The condition is its own,
   not "any transition to a non-away state": the previous state was `away`, the list
   gained catch-up items since the line was last spoken (or since leaving the desk), and
   no live notice is due at that moment. Keep a marker (the count at the last line) so a
   later idle-to-active transition cannot speak it again. Then Ai-01 says one line from
   the harness, not the model ("3 notices while you were away, the latest in
   ai-01-roadmap") and shows the envelope for that line, once. A restart or reconnect
   alone never speaks.
5. **First connection ever** (no saved seq) still replays nothing.

## Tests

- hub.js with the fake WebSocket: saved seq 100, welcome seq 105, replay 101 to 105 then
  a live 106: five catch-up, one live. No saved seq: no replay, nothing marked catch-up.
  A live message with a skewed, old timestamp is dropped.
- A pure function deciding list, gate or drop from reason, catchUp, old and watched.
- The return line's condition as a pure function over (previous state, new state,
  catch-up count, count at last line, live due): away to present with growth and nothing
  due gives a line; live due gives none; idle to active gives none; a second return
  without growth gives none.

## Try it

1. App stopped, one mention posted, app started: nothing spoken, the list shows it. A
   second mention after start: announced live.
2. Lock the PC, post a mention while connected, unlock: the normal courier notice, and
   no summary line.
3. Hold presence away, drop the connection, post a mention, reconnect (it enters the list
   silently), return with no live notice due: one line and the envelope, once. Then go
   idle and active again: nothing. The desk version (sleep the PC, post, wake) is one for
   cmc.

## Stop conditions

No hub change. No new network calls. Chips only from the harness. Push `roadmap` after
each commit and post the hash; merge and tag only on cmc's ask.

## Done when

- [x] Welcome-before-replay confirmed against the running hub.
- [x] Catch-up messages reach the list silently at any age; live ones behave as before.
- [x] One return line and one envelope, only for catch-up growth, never twice (unit
      tests; not yet seen in the app, see the handoff).
- [x] Tests as listed; README updated.

## Handoff notes

Next: desk verbs (DECISIONS.md, "After M6"), with the shared yes and no.
