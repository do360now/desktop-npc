# C3: send only a part of the picture

Approved by cmc in the lead's session, 2026-12-27, from section C3 of a draft plan (2026-12-19), with one decision:
**only the existing preview is used; no full-size or second picture is kept.** Base: `5f45476`.

**What it does.** The `/screen` offer shows the picture of the front window. The user may drag a box on it. Then only
that part is shown and only that part goes to the brain. Without a box everything works exactly as today.

**What it doesn't promise.** The preview is at most 1280 pixels on its long edge. A part of it has no more detail than
the preview has. No text or README line may claim that the brain sees better.

## Behaviour

- **B1 Drag.** On a showing screen offer that has no box yet, pressing the left button on the picture and dragging draws a
  frame. Letting go makes the box, also when the pointer has left the picture: it is cut off at the picture's edge.
  Positions are fractions of the picture's own area (inside its 2 px border), read again at each mouse event, because the
  bubble can move. Pressing must not take the focus from the text box (`preventDefault` on `mousedown`) nor start a
  native image drag.
- **B2 Sum.** `NpcScreen.box(from, to, size)`, pure, in `src/core/screen.js`. `from`, `to`: `{ x, y }` fractions; `size`:
  the picture's natural `{ width, height }`. Fractions are first limited to 0..1. Gives whole pixels
  `{ x, y, width, height }`, so that nothing outside the drawn box is included: x is the smaller x fraction times
  `size.width`, rounded up; the right edge is the larger one times `size.width`, rounded down; `width` is right minus x. The
  same for y. `null` when any number isn't finite, `size` isn't positive whole numbers, or a side is under 32 pixels.
- **B3 Cut.** A canvas of exactly the box's size gets those pixels 1:1 (`imageSmoothingEnabled = false`) and gives
  `toDataURL('image/jpeg', 0.92)`. The picture in the bubble is replaced by that result, and the offer's picture is the
  same string: what is shown is what is sent. If the cut fails or gives anything but a `data:image/jpeg;base64,` string
  with content, the whole picture stays selected and shown, with the note "That box didn't work. The whole picture is
  still selected."
- **B4 Too small.** `null` from B2: nothing changes. After a real drag (more than 5 px on the screen) the note is "That
  box is too small. The whole picture is still selected." A plain press does nothing.
- **B5 Words and buttons.** Without a box the offer text and its buttons stay as they are, and under the text a line says
  "Drag a box on it to send only that part." With a box the text is `<app>. Send only this part? Enter sends, Esc
  cancels.` and the buttons are Send, Whole picture, Cancel. When the question asks for a click (`NpcPoint.wantsClick`)
  the boxed text adds "I can't click from a part." Nothing more is said aloud. Setting the bubble's text removes the
  picture from it, so the picture is put back after every change of the text.
- **B6 Whole picture** brings back the first picture, text and buttons, and a new box can be drawn. A box can't be
  drawn on a boxed picture.
- **B7 Answers.** Enter, "yes", Send, Esc, Cancel, quiet mode, leaving and the 30 seconds work as today and are not
  extended. A **box drag** lasts from pressing on the picture to letting go. A yes during it (typed, heard or by button)
  sends nothing and doesn't use up the offer: note "Let go of the mouse first." Dragging Ai-01 itself changes nothing
  here. A no, the end of the offer, or anything that replaces the bubble (another offer, a note from main, a reply,
  thinking, stop talking) ends the box drag, and letting go then does nothing. The 30 second timer in `showOffer` clears the
  offer without `dropOffer`, and a replaced bubble takes the picture away a frame before the offer ends: both must work.
- **B8 What goes out.** One request, as today, with `image` the boxed picture. The whole picture is not in the event, not
  in a second request, and not in any log, history, export or Activity entry. The renderer keeps the whole picture only
  while the offer is open, as now, and drops it with the offer, along with the canvas. Only for a sent box, its numbers
  (box and size, no pixels) stay with that turn's shot id until its reply is handled, for B9. Main keeps no picture.
- **B9 Pointing.** The brain answers in fractions of the picture it saw. `NpcPoint.fromBox(point, box, size)`, pure, in
  `src/core/point.js`, turns that into fractions of the whole picture: pixel `box.x + point.x * (box.width - 1)`, divided by
  `size.width - 1`, the same for y; `null` for anything invalid, also a `size` side of 1 or less. No mark is drawn then. The renderer passes the result to `screen:place`, whose
  sum doesn't change. It happens once. An unboxed reply is passed on untouched.
- **B10 No click from a part.** `screen:send` gets a second argument: `true` with a box, `false` without. Main keeps it with
  the sent picture and offers a click only if it is exactly `false`. Otherwise, when the question asked for a click, the
  reply is `refused` with `Click.WHY.part`: "I don't click from a part of the picture. Ask again and send the whole
  one." The mark is still drawn. `src/click.js` and the click checks don't change.
- **B11 Mouse.** The overlay lets clicks through, except on its own parts. The picture of an unboxed screen offer
  becomes such a part, only while it is showing: the overlay takes the mouse when the pointer enters it, keeps it during
  a drag that leaves it, and gives it back afterwards. When the picture goes away under the pointer (sent, cancelled,
  expired, replaced, boxed) no `mouseleave` comes, so it must be given back explicitly, on that same frame: in `dropShot`
  or earlier, not after the early return in `syncChips`. Every place that gives the mouse back today checks only `drag`,
  Ai-01's own (the card's, the chips' and the shared `mouseleave` handlers, and `overChips` in `syncChips`). They must also
  wait for a box drag, else letting go would reach the window behind. When a box drag ends, the mouse is given back
  unless the pointer is on one of the overlay's own parts. A click
  card's picture and a boxed picture don't take the mouse. The rest of the bubble still lets clicks through.
- **Keyboard:** a box needs a mouse. Sending the whole picture still works by keyboard and voice, and Whole picture is a
  normal button. Say this in the README line.

**Unchanged:** every check before the picture is taken and before it is sent, the settings, `src/brain.js`, the prompt,
`PROMPT_VERSION`, dependencies, `package.json`.

**Allowed files:** `src/core/screen.js`, `src/core/point.js`, `src/core/chips.js`, `src/core/click.js` (the one sentence),
`src/main.js` (only `screen:send` and `screen:place`), `src/preload.js` (only `screenSend`), `src/renderer/npc.js`,
`src/renderer/style.css`, `README.md`, new `test/box.test.js`, `test/overlay.js` (reaching the new
functions and state, and the fake page and api parts they need; its existing behaviour stays), new
`scripts/smoke-box.cjs`, `scripts/smoke-box-app.cjs` and `scripts/smoke-box-preload.cjs`. No existing test is changed.

**Shape:** the drag, box and mouse logic is in named top-level functions in `npc.js`, so that the tests can run the real
ones. Event listeners only call them.

## Only cmc can check

On Windows: how dragging feels in the real overlay, at the real display scaling, and that clicks beside the picture
still reach the window behind it.
