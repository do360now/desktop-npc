# S27a: Switch Hubs without carrying over state

**Milestone:** after 0.11.0 (repairs; the bugs are also in the released 0.11.0) · **Size:** M · **From:** the review of 2026-12-14, findings FND-004 and FND-003

**State of this plan:** written by the implementer from cmc's session brief of
2026-12-14. The prepared docs patch (`ai-01-roadmap-032af4e.patch`) was not on the
machine, so this file and the rows in STATUS carry the six finding IDs by hand.

## Goal

Saving new Hub settings moves Ai-01 from Hub A to Hub B as one settings transition:
nothing of A's (held notices, last room, replay position, callbacks, an outstanding
reply offer) reaches B, and nothing late from A changes B.

## Do (test-first, two fake Hubs; show each case failing before the fix)

**FND-004, Hub switch**

- Flush and stop Hub A while its store still owns A's settings. Retire A's callbacks.
  Keep held notices, last room and replay position per Hub.
- Case: A stops at 500, B welcomes at 5. B accepts live message 6 exactly once.
  Reconnect B: position 6. A delayed A event leaves B unchanged.
- The same with a saved position of zero.

**FND-003, reply confirmation** (same change)

- Cancel and dismiss the outstanding offer when the destination changes.
- Recheck Hub, account and watched room at confirmation.
- Case: within 30 s, confirm an A offer after switching to B with the same room name:
  neither fake socket sends a post. Again after changing the account, and after removing
  the room.
- Case: confirm an unchanged offer twice: exactly one post.

## Not in this session

- Connection retry and lost acknowledgements: S27b (FND-012, FND-011).
- FND-010 and FND-013: the S27 review repairs session after S27b.
- S28 stays blocked on cmc's answer to #7647 point 13.
- Simulated destinations only: no live posts, no version bump, no release.

## Done when

- The Hub and courier tests and `npm test` pass.
- The S27a handoff records platform and runtime, the fixing revision, the regression
  results, any Linux baseline failures and the desktop checks still open for cmc.
- Someone other than the implementer verifies the change before the findings close.
