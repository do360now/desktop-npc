# Handoff: S09 Camera only on change, honest labels, /look and /clip (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done (camera checks by eye are cmc's, below)
- **Stopped because:** done
- **Branch and last commit:** roadmap @ b787a34 S09: camera frames only on change, honest camera note, /look and /clip

## What I did

- `src/core/frames.js` (UMD): `thumb()` gives 16x16 grayscale, `difference()`/`changed()`
  (threshold 12 on 0-255), and `create().decide(kind, thumb)`, which sends on user turns,
  the first frame, a change, or after 5 min; otherwise it skips. `sent()`, `reset()`.
- `src/core/commands.js` (UMD): `parse()` for `/look` and `/clip`, `looksSecret()`,
  `clip()` (4,000 cap), `preview()` text.
- `npc.js`: `cameraFor(event)` → `{ image, camera: 'fresh' }` or `{ camera: 'none'|'off' }`,
  logs `[camera] tick: frame skipped (same, diff 3.2)` to the renderer console;
  `lookOnce()` opens a throwaway stream, waits 600 ms for exposure, grabs, stops;
  `/clip` shows a chip in the bubble, a second Enter sends, Esc cancels (box stays open),
  editing the text drops the offer. Tray `look` channel opens the box with `/look `.
- `main.js`: `npc:look-once` (checks `brain.canSee`, asks on macOS, opens a 5 s one-shot
  media allowance, `mediaAllowed()` in the permission handlers); `npc:clipboard`;
  tray **Look now (one picture)**. `preload.js`: `lookOnce`, `readClipboard`, `look`.
- `brain.js`: `CAMERA_NONE` line after the position note; `shared: 'picture'|'clipboard'`
  with `clip` is sent this turn only, history keeps `[the user showed you a picture]` /
  `[the user shared their clipboard]`; `canSee(rt)`; new camera paragraph in SYSTEM.
  `PROMPT_VERSION` 4. Tip line under the text box; README controls + privacy.

## How I checked it

- `npm test`: 129/129 (7 frames, 5 commands, 5 brain new).
- In the running app over DevTools (local qwen3:8b): `/clip summarise this` → "Send
  clipboard (378 characters)? ...", Esc → nothing sent, Enter → sent and answered;
  a fake `sk-ant-...` → the key warning; `/look` → "My brain can't see pictures..."
  (no local vision model here); with See off, `getUserMedia` is denied.
- Not checked: anything that opens the camera (frame skipping with See on, the
  threshold on a real webcam, `/look` with a seeing brain, the light going off). Needs
  cmc, and a vision model (none installed locally: qwen3, ornith, mistral are text-only).

## Decisions I made

- Threshold 12 is untuned (no camera test yet). The renderer console logs each diff, so
  tune `THRESHOLD` in `src/core/frames.js` from real numbers.
- A frame counts as sent when it's attached, even if the request then fails.
- `/look` with See on reuses the open stream. Empty questions become "What do you see?"
  and "Have a look at this."
- The `[camera: ...]` note stays in history (accurate and short).

## Found along the way

- `clipboard.readText()` returns a Promise in Electron 45 (now awaited). `app:copy` uses
  `writeText` without awaiting; probably fine, worth a look.
- Renderer `console.log` lines only reach the terminal with `ELECTRON_ENABLE_LOGGING=1`.

## For cmc

- With a vision model (e.g. `ollama pull qwen2.5vl` or a cloud brain with vision):
  run `set ELECTRON_ENABLE_LOGGING=1 && npm start`, tick See, sit still for a few ticks
  (`[camera] tick: frame skipped (same, diff N)`), then leave the desk (`frame sent
  (changed ...)`). Tell me the diff values for still vs moved, and your camera model.
- See off: `/look what am I holding?` once; the camera light should go off right after.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S10 only: docs/roadmap/sessions/S10-status-cues.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
