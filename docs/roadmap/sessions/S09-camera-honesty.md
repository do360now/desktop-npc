# S09: Camera only on change, honest labels, one-shot /look and /clip

**Milestone:** M3 · **Size:** S + S · **Ideas from:** Fable (send frames only on
change), gpt-6.1-sol (honest labels; an explicit "look now"), Neon (`/look`, `/clip`)

## Goal

1. With See on, a picture goes with a tick only when the scene changed, not every time.
2. The model is told the truth when no picture is attached.
3. The user can share one picture, or the clipboard, for one question, with a clear
   preview and nothing kept afterwards.

## The problem today

`think()` in `src/renderer/npc.js` attaches `grabFrame()` to every event, ticks
included. With a cloud brain that's a photo of the user uploaded every 15-180 s. And
`brain.js` keeps no images in history, so the model never sees an earlier frame.

## Part 1: change detection

In a pure module `src/core/frames.js` (UMD) with tests:

- `thumb(imageData)` → a 16×16 grayscale array (average blocks of pixels).
- `changed(a, b)` → mean absolute difference > threshold (start at 12 on 0-255; tune
  with cmc's camera so lighting flicker and webcam noise don't count).

In `npc.js`, keep the last **sent** thumbnail and its time. Attach a frame when:

- it's a **user** turn (typed or heard) and the camera is on: always;
- it's a tick or `back` and the scene changed since the last sent frame, or the last one
  was sent more than 5 minutes ago.

## Part 2: honest labels

The event gets `camera: 'fresh' | 'none' | 'off'`, and `brain.js` adds to the note:

- `fresh`: nothing (the image is attached, as today);
- `none`: `[camera: no current picture this time. You can't see anything right now;
  don't guess what is visible.]`
- `off`: nothing (as today).

Replace the system prompt's image paragraph so it says pictures only come when
something changed or the user is talking, and that no picture means no visual
information, not "nothing changed". Bump `PROMPT_VERSION`, update fixtures.

## Part 3: one-shot /look and /clip

Typed in Ai-01's text box:

- `/look <question>`: take **one** frame and send it with the question, even if See is
  off, then close the camera.
  - The session permission handler in `main.js` only allows media while
    `prefs.camera` is on. Add a one-shot allowance: `npc:look-once` sets a flag that
    permits one `media` request within 5 s, then clears itself. On a Mac, ask for camera
    access first, as `setCamera()` does.
  - If the brain can't see images, say so instead of sending.
- `/clip <question>`: main reads `clipboard.readText()` (over IPC; the overlay has no
  clipboard access), caps it at 4,000 characters, and the renderer shows a preview chip
  in the bubble: "Send clipboard (1,234 characters)? Enter sends, Esc cancels." Nothing
  is sent without that Enter. If the text looks like a secret (very long with no
  spaces, or starts like a key: `sk-`, `ghp_`, `xox`, `AKIA`), say so in the preview.
- The attached text or picture is used for that one turn only. History keeps
  `[the user shared their clipboard]` or `[the user showed you a picture]`, not the
  content.
- Add **Look now** to the tray menu: it opens the text box with `/look ` already typed.
- A short line under the text box placeholder (or in "Show controls") mentions `/look`
  and `/clip`.

## Tests

`test/frames.test.js` (thumbnails and thresholds with synthetic images), command parsing
for `/look` and `/clip`, the secret heuristic, and fixtures for the new note text.

## Try it

With cmc: See on, sit still for several ticks (the console should show frames skipped),
then move or leave the desk (a frame is sent). See off, `/look what am I holding?`
works once and the camera light goes off right after. Copy some text, `/clip summarise
this`, check the preview, press Esc, and confirm nothing was sent.

## Done when

- [ ] Ticks send frames only on change (or every 5 minutes at most), user turns always.
- [ ] The model is told plainly when there's no current picture.
- [ ] `/look`, `/clip` and Look now work, with a preview and one-turn use.
- [ ] README privacy section updated (when pictures and clipboard text are sent).

## Handoff notes

Record the threshold chosen and the camera used. Next session: **S10**
(`sessions/S10-status-cues.md`).
