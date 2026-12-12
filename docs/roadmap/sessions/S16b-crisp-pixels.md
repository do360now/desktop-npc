# S16b: Crisp pixels

**Milestone:** M5 Alive · **Size:** S · **Asked for by:** cmc (2026-12-12, during S16).
The art stays 32×40; this session only makes it draw sharply.

## Goal

Every art pixel is a whole number of **device** pixels, at every depth, every Windows
scale, and while walking, so Ai-01 never shimmers, crawls or looks unevenly blocky.

## Why it isn't crisp today (`src/renderer/npc.js`)

1. `PX` (line ~19) is in CSS pixels: `round(screen.height / 8 / CHAR_H)`. At 125% or
   150% Windows scale, one art pixel is 3.75 or 4.5 device pixels, so pixels come out
   uneven widths. Use `window.devicePixelRatio`.
2. Depth uses a continuous CSS `scale(${scale})` on the `#npc` element (`render()`), so
   art pixels become 2.4, 2.7 ... device pixels: uneven and rippling as it walks back.
3. `translate(${st.x}px, ...)` is fractional, so edges crawl between pixels while walking.

## Plan

- Pure helpers in a small UMD module (pattern of `src/sprite.js`), e.g.
  `src/core/pixels.js` (`NpcPixels`): `basePx(screenHeightDevice, charH)` → integer
  device pixels per art pixel; `snapScale(scale, basePx)` → the nearest scale whose
  art pixel is a whole number of device pixels (at least 1); `snap(v, dpr)` → v rounded
  to the device-pixel grid.
- `npc.js`: size the canvas in device pixels (`PX_DEV / devicePixelRatio` CSS px per art
  pixel); snap the depth scale with `snapScale` (keep `scaleAt()` for movement speed
  and ground, only the drawn size snaps); snap both translate values. Shadow and speech
  bubble keep using the unsnapped values (they aren't pixel art).
- Keep `image-rendering: pixelated`. Check `CHAR` users (bubble position, drag, shadow)
  still line up.
- Listen for `devicePixelRatio` changes (`matchMedia('(resolution: …dppx)')`) and
  recompute; S19 later moves the overlay between monitors and will reuse this.

## Tests

`test/pixels.test.js`: `basePx` is an integer ≥ 2 for 900p/1080p/1440p/4K at 100-200%;
`snapScale(s, px) * px` is a whole number for many s in (0.12, 1]; `snap` lands on the
device grid for dpr 1, 1.25, 1.5, 2.

## Try it

`npm start`; walk Ai-01 into the distance and back, and left and right (arrow keys
after clicking it): no shimmer, no uneven pixels. If you can, set Windows scale to 125%
and look again. Ask cmc to compare by eye.

## Done when

- [ ] Art pixels are whole device pixels at all depths and scales; position snapped.
- [ ] Pixel tests pass; walking looks steady by eye.

Next session: **S17** (`sessions/S17-long-term-memory.md`).
