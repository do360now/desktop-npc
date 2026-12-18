# S31: Point at the window

**Milestone:** hands · **Size:** M · **Design:** [2026-12-18-hands-design.md](../../superpowers/specs/2026-12-18-hands-design.md)

**Do not start** until S30 is done. No clicks, no typing, no new desk verbs.

## Goal

When cmc has just sent a screen shot, Ai-01 can mark one spot in it and turn toward
that spot. The mark is drawn by the overlay. The OS pointer does not move.

## What exists (read before changing)

- S30's `src/core/screen.js` and the one user turn that carries the shot.
- `src/reply.js`: the reply shape. A new field is ignored unless this session adds it,
  and every existing fixture must still parse.
- `src/core/sayguard.js`: a claim that Ai-01 clicked or pressed is still a claim.
  Pointing must not become a way to say "I clicked" and have it stand.
- `src/sprite.js`: the raised arm and the turn to the left or right. Reuse them.
  No new pixel art in this session.
- `src/renderer/npc.js`: where a reply's actions move the body.

## The promises

1. A point is accepted only on a turn that carried a screen shot from S30. A tick, a
   hub turn, a greeting, a reminder, typed text with no shot, and `/look` do not point.
2. The point is two numbers from 0 to 1, in the shot's own width and height. Anything
   else is dropped. The reply's words still show.
3. The harness maps the point through the crop rectangle S30 stored for that offer,
   then checks the front window again. A different app, or bounds that moved by more
   than 8 pixels, drops the mark. Ai-01 says the window moved, and does not guess a
   new spot.
4. The mark is a small shape on the overlay for 4 seconds. It is click-through. It
   is not a cursor event.
5. The body turns to the side the mark is on and raises the arm it already uses to
   wave, once. If the mark is behind it or on another monitor, it turns and does not
   walk there.
6. sayguard still removes a sentence that claims a click, a key or a completed open
   the harness did not do. "I'm pointing at it" may stay. "I clicked it" may not.

## Do

1. **`src/core/point.js`.** `fromReply(reply, { screen: true|false })` returns
   `{ x, y }` with each in 0..1, or null. Non-numbers, strings, and values outside
   0..1 become null. `toScreen(point, crop)` returns a pixel in the desktop's DIP
   coordinates, or null if `point` or `crop` is missing. `stillThere(before, after)`
   is true when the app exe matches and each edge moved by at most 8. No Electron.
2. **Reply.** Add an optional `point: { x, y }`. Missing means null. A reply that is
   otherwise valid stays valid. Bump `PROMPT_VERSION` by one from whatever S30 left,
   and add one sentence: on a screen shot, set `point` to the spot the user asked
   about, in fractions of the picture; leave it out when they did not ask for a spot.
   Update the fixtures that parse a full reply only if the parser now requires the
   field. It must not require it.
3. **Main and overlay.** The overlay asks main `screen:place(id, x, y)` with the
   fractions. Main runs `stillThere` against `lastWindow` and returns a DIP point or
   a refusal. The overlay draws the mark and plays the turn. The bus payload stays
   metadata: `{ pointed: true }` or `{ pointed: false }`, no coordinates.
4. **sayguard.** Add cases for "I clicked", "I pressed" and "I typed" on a turn that
   only pointed. Existing sayguard tests stay green.
5. README: one line under the screen checkbox, that Ai-01 can point and cannot click.
   CHANGELOG (Unreleased).

## Not in this session

A click, a drag, a second mark, walking onto another monitor, a new sprite pose,
keeping the mark after 4 seconds, pointing at the camera picture from `/look`.

## Tests

- `point.test.js`: fractions in range; 1.5, -0.1, "0.2" and a missing field are null;
  a point on a turn with no shot is null.
- `toScreen`: a known crop gives a known pixel; a null crop gives null.
- `stillThere`: the same exe, 8 pixels, 9 pixels, a different exe, a minimized window.
- One sayguard test: a screen turn whose reply says "I clicked Save" loses that
  sentence; "The Save button is in the corner" stays.
- `npm test` passes. The old reply fixtures still load.

## Try it

Throwaway profile.

1. `/screen where is the close button` on Notepad, then send: a mark on the shot, the
   arm raised, the mouse cursor where cmc left it.
2. Move Notepad after the preview and before the reply arrives, if you can: either
   the mark matches the new check, or Ai-01 says the window moved and draws nothing.
3. `/look` with a camera picture: no mark.
4. A hub message that contains a point: no mark.

## Done when

- [ ] `src/core/point.js` and its tests.
- [ ] The mark only after a screen shot, only if the window is still there.
- [ ] The OS pointer never moved, in try-it step 1.
- [ ] sayguard still catches a click claim.
- [ ] Try-it steps reported with who saw them.
