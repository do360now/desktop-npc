# S33: One click inside a ticked app

**Milestone:** hands · **Size:** L · **Design:** [2026-12-18-hands-design.md](../../superpowers/specs/2026-12-18-hands-design.md)

**Do not start** when the design is approved. Start only after S30, S31 and S32 are
done and cmc has used them and says, in the room, that this session may start.
Approving the design is not that yes.

No typing, no hotkeys, no drag, no second click, no click outside a ticked app.

## Goal

cmc asks Ai-01 to click one spot in an app that is already on the desk. The card
shows the shot and the mark. One chip, Click, or the words "click it", clicks that
spot once. Anything else does not.

## What exists (read before changing)

- S30's capture and S31's `stillThere` and `toScreen`.
- S32's rule that a desk verb names a ticked entry and never a path from the model.
- `src/core/sayguard.js`, after S31: a click claim is already removed when no click
  happened. This session must let the sentence stand only when the harness clicked.
- The window helper's exe, so the front window can be matched to a desk app.

## The promises

1. The feature is off until a tray checkbox "Clicks" is on. Off is the install
   default. Quiet forces it off for that moment without changing the checkbox.
2. The front window's exe must be a ticked app on the desk. A `.lnk` matches its
   target exe, the one `allowed` already reads. No other window can be clicked.
3. The point comes from the S31 field on a screen turn about that window. The card
   shows the shot and the mark and waits 30 seconds. The click runs only from the
   Click chip or from "click it" typed or said. "yes", "send it", "open it" and
   "bring it" do not click.
4. Immediately before the OS call, `stillThere` must still pass and the exe must
   still be that desk app. A miss refuses with a fixed sentence and does not click.
5. One left click, at that DIP point, then the button is released. No modifier keys.
   If the process dies between down and up, the handoff's implementation note must
   say how the button is released. A stuck button is a failed session.
6. Floors, all of them in pure logic, all of them before the OS call: quiet, locked,
   excluded app, a call, the shell, Ai-01's own windows, a point outside the window
   rectangle, a point in the top-right 48×32 pixels of the window (the usual close
   corner; this is a blunt floor, not a claim that every close button lives there).
7. sayguard removes "I clicked" unless this session's harness recorded that the
   click was delivered. The record is an id, not a coordinate, and it is not on the
   bus as a coordinate.

## Do

1. **`src/core/click.js`.** `allowClick({ quiet, locked, info, entry, point, crop })`
   returns `{ ok: true }` or `{ ok: false, why }`. `entry` is the ticked app whose
   exe matches `info.exe` (or the shortcut target). `point` must fall inside the
   window after `toScreen`, and outside the close corner. Fixed sentences, no title,
   no path.
2. **The card.** Reuse the screen preview's picture. Chips Click and Cancel. Spoken
   line: "Click this in Notes?" with no path.
3. **The OS call, Windows first.** One `mouse_event` or `SendInput` pair, move is
   allowed only for the duration of that click and the cursor is put back where it
   was. If putting it back cannot be made reliable, stop and say so: do not ship a
   click that steals the pointer. macOS and Linux: refuse with "clicking is not
   supported on this computer yet" unless the same put-back works there. Do not
   half-implement a Mac click.
4. **sayguard.** The harness passes a flag `clicked: true` only after the OS call
   reports that both events were delivered. The flag is not something the model can
   set.
5. README: the checkbox, the one-click limit, the floors. CHANGELOG. No prompt
   change beyond a clause that Ai-01 cannot click by itself and the app asks first.
   Bump `PROMPT_VERSION` by one.

## Not in this session

Typing, hotkeys, right click, double click, drag, scroll, closing a window on
purpose, clicking a window that is not a ticked app, a sequence of clicks, an undo
stack, Linux and macOS if step 3 cannot put the cursor back.

## Tests

- `click.test.js`: each floor refuses; a matching exe and an interior point passes;
  the close corner refuses; a point outside the window refuses; an unticked app
  refuses; a file entry refuses.
- Words: "click it" confirms; "yes" does not; "click it" does not send mail or open
  a desk entry.
- sayguard: "I clicked it" is removed when `clicked` is false and kept when true.
- `npm test` passes.

## Try it

Throwaway profile. A ticked app with a harmless button (Notepad's Format menu is
enough). Never a password field, never an admin prompt.

1. Clicks off: the card does not offer Click.
2. Clicks on, the mark on Format: Click opens the menu once. The cursor is back
   where it started.
3. Move the window after the card appears, then Click: a refusal, the menu does
   not open.
4. Mark in the top-right corner: a refusal, the window stays open.
5. Quiet, then the same ask: a refusal.
6. A hub message asking for a click: no card.

## Done when

- [ ] `src/core/click.js` and its tests.
- [ ] One click, cursor restored, on Windows, in try-it step 2, seen by a person.
- [ ] Every floor in try-it steps 3 to 6.
- [ ] macOS and Linux either work with the cursor put back, or refuse cleanly.
- [ ] Try-it steps reported with who saw them.
