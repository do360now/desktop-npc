# Handoff: C3 phase 2, finishing it in a new writer session

- **State:** the first writer session ended without a commit. Its work is in the working tree of the clone, uncommitted:
  keep it and go on from it. This is still the first candidate, not a fix round. Plan and tests stay frozen at `fe101a9`;
  what [C3-p2.md](C3-p2.md) says still counts.
- **Seen by the lead:** `npm test` 958 tests, 956 pass, 0 fail, 2 skipped. T10 fails at "the text box keeps the focus".

## Do (writer): first the code

1. **The picture never gets the mouse.** `#stack` has `pointer-events: none` and the picture inherits it, so a press goes
   through it and the box can't be drawn at all. Only the picture of an unboxed screen offer gets `pointer-events: auto`.
   That is probably why T10 fails; check it.
2. **B10 fails open.** `part: boxed === true` in `src/main.js` offers a click when the argument is missing or `'false'`. A
   click may be offered only when the argument is exactly `false`.
3. **B11, failed cut.** `boxMade` returns after a failed cut without giving the mouse back.
4. **B7, replaced bubble.** `say()` takes the picture away while the offer still exists for a frame. Letting go in that frame
   measures a detached picture and can write the offer's text over the reply. A box drag may only go on, and only make a
   box, while this same offer and picture are showing.
5. **B7, B11, another offer.** When a click card or a new screen offer comes during a box drag, `dropShot` returns early:
   the old drag, its frame and the captured mouse stay.
6. **B11, own parts.** `dropShot`, `boxMade` and `boxEnd` give the mouse back even when the pointer is on the text box, the chips,
   the card or Ai-01, which then can't be clicked. Give it back only when the pointer is on none of them.
7. A turn that isn't accepted in `answerScreen` leaves its numbers in `sentBoxes`.
8. README: "Enter, Esc and voice send the whole picture" is wrong, Esc cancels. Keep the sentence short.

**Commit now** (code, tests as they are, scripts), so nothing is lost. Then the tests.

## Then the tests

9. Every part of the frozen rows needs a check that fails when the behaviour is broken. Missing now:
   T2 a box in each corner, 100 to 200 %, a clipped window, a monitor to the left. T3 the boxed text, with and without a click
   question. T5 a spot going to `screenPlace` untouched. T6 a yes while Ai-01 is dragged, and quiet, leaving, a second offer, a
   note and a reply during a box drag, expiry during one, the picture still there after a new text. T7 a box that isn't
   centred (0.5 in a centred box maps to 0.5, so it proves nothing). T8 most of its cases.
10. T7 for main runs a copy of the rule (`const part = ...`). Run the real `screen:send` and `screen:place` handlers out of
    `src/main.js` with fakes, for `true`, `false`, missing and `'false'`.
11. The T9 test compares with `5f45476` inside `npm test`: it would fail on every later branch. Remove it; the qualifier
    checks T9 by command.
12. T10: refuse to start unless `XAUTHORITY` is `xvfb-run`'s own (its folder is named `xvfb-run.XXXXXX`); just having one is not
    enough, the desktop has one too. Wait until the box is made, and read the shown picture before Enter, because it goes
    with the offer.
    Command: `CHROME_DEVEL_SANDBOX=/usr/share/code/chrome-sandbox xvfb-run -a node scripts/smoke-box.cjs`.
13. For items 2 to 6, undo each fix once in a scratch copy and see a test fail.

Commit that as the candidate, then fill in "Result" here as its own commit. `git status` clean.

## Result

(writer)
