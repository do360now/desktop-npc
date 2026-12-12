# Handoff: S20b Detailed pixel Ai-01 and a smooth entrance (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done (cmc's by-eye check at 125/150% pending)
- **Stopped because:** done
- **Branch and last commit:** roadmap @ c95a5a2 S20b: detailed pixel Ai-01 at 64x80 and a smooth entrance

## What I did

- `src/sprite.js`: 64×80 (`W`, `H`, `RES` = 2, `FOOT_Y` 79, `CHAR_H` 65, `SEAT` 8). The layout
  code stays in the old 32×40 units; each part is tagged (`g.newPart()`, `{ inset }` for
  housings and hatches, flat for lens, lights and detail), then `shade()` adds bevels and
  chamfered corners, then hand-placed detail and a 1-px outline. `draw(pose, 1)` gives the old
  art byte for byte (checked across 528 poses).
- `src/renderer/npc.js` `render()`: pose drawn into an offscreen `art` canvas, blown up onto
  the visible canvas by `k = P.drawPx(scale, PX_DEV)` (ceil) without smoothing, shown at the
  exact CSS size. `#sprite` is now `image-rendering: auto`. `src/core/pixels.js`: `drawPx`.
- Icons: `trayIcon` in `main.js` uses the old art at 20 px and the 64×80 art for the Mac
  double-density icon; `scripts/make-icon.js` scales halved.
- `docs/preview/sprite.html`: old beside new, every direction, mood, pose, light and prop,
  plus a live walk-in. Not packaged.
- Tests: sprite coordinates for 64×80, hard pixels only, `res 1`, `drawPx`.

## How I checked it

- `npm test`: pass, 307 tests.
- Preview screenshotted offscreen and zoomed in on every section. **cmc approved the look.**
- Ran `npm start` on the 1600×900 screen: Ai-01 walked in and stood crisp at full size.
- Not checked: smoothness of the walk-in by eye in the app (screenshots can't show motion;
  the preview's live demo uses the same method), 125/150% scale, a second monitor.

## Decisions I made

- At mid-depth, at rest, the sprite is slightly soft (the browser shrinks it a little).
  Snapping there would bring the size jumps back: at 2 device px per art px the steps are big.
- Kept `basePx`'s minimum of 2. On small screens (720p, 768p) Ai-01 is now a little bigger
  than before.
- Breathing bobs by 1 hi-res pixel (it was 2), so it's subtler. No extra walk frames.

## Found along the way

- `docs/ai-01-sprites.png` (the README picture) still shows the old art; `npm run icon -- --strip
  docs/ai-01-sprites.png` regenerates it if cmc wants.

## For cmc

- Walk Ai-01 in and out, near and far (arrow keys after clicking it), at 100/125/150%:
  smooth with no jumps? Sharp at full size? Check moods, a reminder clock and the tray icon.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S21 only: docs/roadmap/sessions/S21-hub-connection.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
