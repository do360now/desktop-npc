# Handoff: S16b Crisp pixels (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done (cmc's by-eye comparison pending)
- **Stopped because:** done
- **Branch and last commit:** roadmap @ 01729cc S16b: crisp pixels

## What I did

- New `src/core/pixels.js` (`NpcPixels`, UMD): `basePx(screenHeightDevice, charH)`,
  `snapScale(scale, basePx)`, `snap(v, dpr)`. Loaded in `index.html` after `sprite.js`.
- `npc.js`: `measure()` sets `dpr`, `PX_DEV` (device px per art pixel at full size),
  `CHAR` (CSS px), `GRAVITY`, `JUMP_V`. `render()` sizes the canvas to
  `S.W * px / dpr` CSS px with `px = snapScale(scale) * PX_DEV` (whole device px), and
  positions `#npc` with one snapped `translate(left, top)`: no CSS `scale()` and no
  `translate(-50%, -100%)` any more. `scaleAt()` still drives speed, ground, shadow.
- `style.css`: dropped `transform-origin` on `#npc`.

## How I checked it

- `npm test`: 224/224 (new `test/pixels.test.js`).
- App (throwaway profile, DevTools port; 125% and 150% via device-scale emulation):
  canvas left/top are whole device pixels at every depth and on all 60 samples of a
  walk from z 0 to 0.9; art pixel steps 4 → 3 → 2 (→ 1 far away). Zoomed screenshot at
  125%: even, sharp blocks.
- Not checked: a real Windows 125% setting, a second monitor, a real drag by hand.

## Decisions I made

- dpr changes are detected by comparing `devicePixelRatio` in `render()` each frame,
  not `matchMedia`: the media `change` event didn't fire under emulation, the compare
  always works and costs nothing. S19 can rely on `measure()` running by itself.
- The speech bubble sits above the *drawn* head (snapped size), so it lines up; the
  shadow and the drag maths keep the unsnapped scale.
- Depth now changes size in visible steps (whole device px per art pixel): that's the
  price of crisp pixels, as planned.
- Full size uses the device height: at 150% on 1080p it's 4 device px per art pixel
  (was 4.5), so slightly smaller than before at fractional scales.

## Found along the way

- Chromium layout rounds widths to 1/64 CSS px (e.g. 127.99 device px at 125%); paint
  snaps them, so no visible effect.

## For cmc

- `npm start`, click Ai-01, walk it into the distance and back, left and right: steady,
  no shimmer? If you can, also at Windows scale 125%.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S17 only: docs/roadmap/sessions/S17-long-term-memory.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
