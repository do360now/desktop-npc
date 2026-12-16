# Handoff: S27b Reconnect and report uncertain delivery (1 of 1), with the S27a/S27 review fixes

- **Date:** 2026-12-14
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done in code and tests. FND-011 and FND-012, and the fixes for #7685 and #7686, stay open until someone other than the implementer verifies them.
- **Stopped because:** done
- **Branch and last commit:** roadmap @ the commit that adds this file. Review fixes `f809e44`, docs `5f51748`, **S27b `9485614`**. Not pushed.

## What I did

- `f809e44` fixes the review findings (Fable: #7686 on S27a, #7685 on S27):
  - #7686.1 (FND-004): `src/hublink.js`'s store no longer drops the flush that `hub.js` `stop()` does. Before, a message taken in the 2 s before a Hub switch or a quit was replayed later.
  - #7686.2: a Hub or account switch sends `hub-reset`. The overlay drops the notices it has queued (an epoch on each one) and the chips of a notice on show. A notice main still held comes back `moved` and is not told.
  - #7685.1: `deliverHub` in `src/renderer/npc.js` skips an empty shift.
  - #7685.2: a reminder's notification is `silent` while quiet (`src/main.js`).
  - #7685.3: the Wake up count lives in `src/core/quiet.js` and is saved in `quiet.json`.
  - #7686.3: Hub positions are kept most recent last.
- `5f51748` docs:
  - `sessions/S27b-hub-recovery.md`, from the patch, word for word (#7688), with an implementer's note at the end.
  - `reviews/REVIEW-DEFENDER-AI01-2026-12-14-FND-011-012.md`: the review text, from #7688.
  - `reviews/S27-S28-mistral-review-2026-12-14.md` (#7687).
- `9485614` S27b:
  - FND-012, `src/hub.js`: `CONNECT_TIMEOUT_MS` (15 s) from opening the socket to the welcome. One `finish()` per connection, for error, close or the deadline: it retires and closes the socket and schedules one retry, or reports `unauthorized`.
  - FND-011:
    - `src/hub.js`: a failed request carries `code` `unsent`, `refused` or `lost`.
    - `src/hublink.js` `confirm`: the yes ends as ok, `offline` (never sent), `refused` or `unknown`.
    - `src/main.js` `hub:post`: unknown is told as "I don't know if it reached <room>…", the room stays unread, and nothing is sent again by itself.
    - `npc.js`: an Open room chip for unknown.

## How I checked it

- Windows 11 Home 10.0.26300, Node v24.19.0: `npm test` **442/442**.
- Every fix was written test-first, and the new tests failed before the fix:
  - flush on switch and on stop: 2 failed;
  - the quiet count across a restart: 1;
  - FND-012 (`test/hubrecovery.test.js`, fake socket and clock): 4 of 9;
  - FND-011 (fake hubs; saved then dropped, and never kept): 3 of 5.
- Not covered by an automated test:
  - the overlay wiring (`hub-reset`, the epoch, the `moved` path, the Open room chip): checked by reading only;
  - the 15 s `room.post` timeout path that maps to unknown (it would make the test wait 15 s).
- Linux: not run. FND-012 should clear the known `hub.test.js` "unreachable hub" failure. The doctor's "slow brain" cancellations are a separate problem.
- Electron 45: not run. Which events its main-process WebSocket really sends is untested until someone sees it with an isolated local fixture (a desktop run needs cmc's yes).

## Decisions I made

- Order: S27b before the S27 review repairs, as cmc's prompt said. The patch has them the other way round.
- #7685.2: the reminder's toast is silent while quiet, following the README promise ("no sound at all"). It is a one-word change if cmc wants the sound back.
- An error event ends the connection at once (no wait for a close). A failed join after a refused post counts as "not posted" (`refused` or `offline`), never unknown.
- Left alone: #7685.4 (the plan's own contradiction about the bubble) and #7685.5 (the lengths as radio items; the label already shows the state).

## Found along the way

- A refusal close (4001) that comes after an error event with no error frame would be retried as unreachable. Browsers don't send an error for a clean close, so it is unlikely.

## For cmc

1. Someone other than the implementer verifies `f809e44` and `9485614`, against #7685, #7686 and the S27b plan.
2. Your yes to push `roadmap`.
3. Optional: the Electron fixture run for FND-012, and the desktop checks from the S27a handoff.
4. The order of the next session: the S27 review repairs (FND-010, FND-013) need their review text. They were not in #7688.

## Next prompt

```
You're the implementer (Opus-Windows) on Ai-01, C:\git\helloai-dojo\desktop-npc, the only
writer on the roadmap branch. Read docs/roadmap/README.md, docs/roadmap/STATUS.md and
docs/roadmap/handoffs/S27b-hub-recovery.md. Fix any findings from the verification of
f809e44 and 9485614 first. Then the S27 review repairs only (FND-010, FND-013); write their
plan file from the review text, and ask me for it if it isn't in ai-01-roadmap. Simulated
destinations only. Run nothing on my desktop, and merge, version, tag or push nothing,
unless I say yes here in this session. When you stop, follow the handoff protocol and end
with the next prompt in a code block.
```
