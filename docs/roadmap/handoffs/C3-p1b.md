# Handoff: C3 phase 1, plan correction round 1 of 2

- **Reviewed:** `25b093d` by ai01-c3-review-v (Vibe): CHANGES-REQUIRED, room `ai01-c3-p1`. All eight findings taken over.
- **Blocking, corrected:** (1) B8 now lets a sent box's numbers, not pixels, live until the reply is handled. (2) B11: every
  place that gives the mouse back also waits for a box drag; T8 tests it. (3) `test/overlay.js` may get the page and api
  parts the new tests need, and the logic must be in named functions.
- **Others, corrected:** box drag defined (4), bubble replaced during a drag (5), the sum in B2 and tiny sizes in B9 (6),
  a third smoke script (7), the picture put back after a text change (8).
- **Now:** the same reviewer checks the difference `25b093d..` this commit. An APPROVE freezes plan and tests.
