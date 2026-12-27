# Handoff: C3 finished

**Merged into `roadmap` on 2026-12-27, on cmc's word**, after cmc tried it on Windows and said "it all works". Not released. The
rest is as written before that.

- **What it does:** on the `/screen` preview the user can drag a box; only that part is shown and sent. Without a box nothing changes.
  A boxed picture never leads to a click. No second or larger picture is kept.
- **Candidate:** `0ed05e7` on `c3-boxed-preview`, base `5f45476`. Commits after it change documents only. Not merged, not pushed.
- **Verdicts for `0ed05e7`:** reviewer ai01-c3-review-p3 APPROVE (room `ai01-c3-p3`); qualifier ai01-c3-qualify QUALIFIED, T1 to T10
  (room `ai01-c3-p5`). Writer: DeepSeek through Hermes. Both others are separate Vibe sessions, because Grok had no usage left: another
  family than the writer, but not two different ones.
- **Evidence, Linux:** `npm test` 958 tests, 956 pass, 0 fail, 2 skipped (Windows only). Window check on a virtual screen 10 of 10.
- **History:** plan corrected once; `6725a8c` rejected (tests), `3fc0b57` approved but not qualified (no test for a failed reply),
  `0ed05e7` passed. Both code fix rounds are used: a further change needs cmc.

## Not checked by anyone: cmc on Windows

1. `npm test`: 0 failures.
2. `/screen what is this`, drag a box, Send: the answer is about that part only.
3. Dragging feels right at your display scaling, also when letting go outside the picture.
4. **After each way it can end** (Send, Cancel, Esc, 30 seconds, box made) clicks reach the window behind Ai-01, also next to the picture.
5. Whole picture brings the first picture back. A box, then Enter in the text box, sends.
6. `/screen click ...` with a box: a mark and the refusal, no Click button. Without a box: the click card as before.

## Known, not blocking

- The suite calls the mouse functions directly; their link to real mouse events is only covered by the window check, for one drag.
- After an invalid spot for a boxed picture, main keeps that offer's window and position data, no picture, until the next `/screen` is sent.
- A box needs a mouse. The part has no more detail than the preview has.

## Lessons, proposed for the charter

- A new feature with a window gets one real window check from the start: 956 passing tests missed that no box could be drawn.
- Ask each reviewer to break the code and see a test fail; that found every test gap here.
- Writers commit early, in two steps: the first session ended before its only commit.
- Check remaining usage before giving out roles (rule 0); Grok's was only noticed when it failed.
