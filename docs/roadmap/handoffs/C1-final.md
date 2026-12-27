# Handoff: C1 finished and merged into `roadmap`

- **Since then (2026-12-27):** cmc reported the tests passed on Windows and had the branch merged into `roadmap`
  (fast-forward to `8a1a0c4`), then approved the charter. Still open: one real click on Windows. Not released.
  The lines below are from before the merge.

- **Candidate:** `8204a9d`, base `cc9407e`, branch `c1-click-outcome` in `/home/cmc/git/desktop-npc-c1` (no remote).
  Commits after it change documents only.
- **Verdicts on `8204a9d`:** reviewer ai01-c1-review-p3 (grok) APPROVE, room `ai01-c1-p3` #9291. Qualifier
  ai01-c1-qualify-p3 (vibe) QUALIFIED, T1 to T17, same room. Writer: hermes, deepseek-v4-pro:cloud.
- **Evidence:** `npm test` in the qualifier's fresh clone: 949 tests, 947 pass, 0 fail, 0 cancelled, 2 skipped
  (Windows only). T13 to T15 fail on `e2d8064`. All five deliberate T12 breaks are caught.
- **History:** plan rejected twice (`c075a18`, `7dd7341`), approved at `cc2f619`. Code `e2d8064`: grok
  CHANGES-REQUIRED, vibe QUALIFIED; the rejection stood. Fix round 3 and T13 to T17 on cmc's yes.
- **Not checked, cmc's on Windows:** the two skipped script tests and one real click.
- **Known, not blocking:** one T14 case ("built up over several chunks, #ready last") doesn't test the path its
  comment names; the qualifier covered that path with its own probe, which is not in the repo.
- **Lessons**, now in the charter draft: look at the board first; check usage and name backups; limit every wait;
  check commits after a "failed" turn; separate limits for plan and code; keep reviewer and qualifier apart.
- **Hub issue to pass on:** both deepseek-v4-pro turns ended with "stdout missing or incomplete frame" after their
  work was committed, and could not be resumed.
- **NEEDS-OWNER:** push this branch for the Windows check; then merge or not; approve the charter or not.
