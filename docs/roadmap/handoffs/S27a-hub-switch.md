# Handoff: S27a Switch Hubs without carrying over state (1 of 1)

- **Date:** 2026-12-14
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done in code and tests; FND-004 and FND-003 stay open until someone other than the implementer verifies
- **Stopped because:** done
- **Branch and last commit:** roadmap @ the commit that adds this file. Docs `524e107`, **fix `d342687`**. Not pushed.

## What I did

- `524e107` docs: the prepared patch `agents/docs/plans/ai-01-roadmap-032af4e.patch` was
  **not on this machine** (nor in any repo reachable here). `roadmap` was still at `032af4e`,
  so I wrote the S27a plan and STATUS rows by hand with the six IDs: S27a (FND-004,
  FND-003), S27b (FND-012, FND-011), S27 review repairs (FND-010, FND-013). Swap in the
  patch's text if it holds more.
- `d342687` fix:
  - `src/hublink.js` (new, plain Node): one Hub at a time. `use(next)` flushes and stops the
    old connection first (its store is bound to its own ws:// address), retires its callbacks,
    starts a new session (gate, last room) when the Hub or account changes, and dismisses the
    waiting offer. The offer is bound to Hub, account (token hash + `me`) and room; `confirm`
    rechecks all three and takes the offer before awaiting.
  - `src/hub.js`: a saved seq of 0 is a position; a stopped or replaced socket moves no
    seq, saves nothing and calls nothing.
  - `src/main.js`: `hub.json` holds `seqs` per ws:// address (an old `seq` migrates to the
    saved address). `hub:save` validates, stops A, then swaps settings. `hubGate`, `hubLast`,
    `hubConfirm` and `postToHub` moved into the link. `src/preload.js` and `src/renderer/npc.js`: the
    `offer-gone` channel takes a cancelled post offer off the screen ("Not posted: the Hub
    settings changed.").

## How I checked it

- Platform: Windows 11 Home 10.0.26300, Node v24.19.0 (tests). Electron 45.7.0 not run.
- Test-first: 9 new cases failed before the fix (FND-004 ×3, FND-003 ×4, hub.js ×2); for
  example B asked from 500, A's held notice reached B, and the A offer posted to B. Guards that
  passed before too: double yes (one post), same destination keeps the offer.
- After: `test/hub.test.js` + `test/hublink.test.js` + `test/courier.test.js` 29/29;
  `npm test` **425/425**, four clean full runs. With the old `hub.js` put back, the hub.js
  cases and the saved-zero case fail again.
- One full run had `S25: when the hub's latest seq never comes...` time out (3 s wait); it
  passed in 5 runs alone and 4 more full runs. Unexplained, possibly load. That test lacked
  `t.after(h.stop)`, so its failure hung the run; I added the cleanup.
- Linux: not run. Known baseline (Grok, `905cc53`, Node 22.21.1): `hub.test.js` "unreachable
  hub" fails and 8 `doctor.test.js` tests are cancelled. The new tests use `127.0.0.1` fake
  Hubs and Node's built-in WebSocket; untried on Node 22.
- Not tried in the app (no run on cmc's desktop without a yes).

## Decisions I made

- Account = token + `me` (the post is signed with `me`). Changing either cancels the offer and starts a new session.
- Rooms-only save on the same Hub and account: the session and offer stay, unless the offer's room went.
- `hub:save` saves the token only after the address is valid (before: also on a refused save).

## Found along the way

- A plain return notice already queued in the overlay can still name an A room after a switch.
- A brain reply that proposes a post and finishes after a switch is offered on B (a new offer, B's room names).

## For cmc

1. Verification by someone else (not the implementer) of `d342687` before FND-003/004 close.
2. Desktop checks (test profile, two hubs or one hub at two addresses): switch Hub, watch the next
   message arrive once; with a post offer showing, Save new Hub settings: the offer goes with the note.
3. Your yes to push `roadmap`.

## Next prompt

```
You're the implementer (Opus-Windows) on Ai-01, C:\git\helloai-dojo\desktop-npc, the only
writer on the roadmap branch. Read docs/roadmap/README.md, docs/roadmap/STATUS.md and
docs/roadmap/handoffs/S27a-hub-switch.md. Fix any findings from the S27a verification first.
Then S27b only: Hub connection retry and lost acknowledgements (FND-012, FND-011); write its
plan file from the review if there is none. Simulated destinations only. Run nothing on my
desktop, and merge, version, tag or push nothing, unless I say yes here in this session.
When you stop, follow the handoff protocol and end with the next prompt in a code block.
```
