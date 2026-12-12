# S20b: Detailed pixel Ai-01 and a smooth entrance (cmc's request)

**Milestone:** between M5 and M6 (cmc asked for it before S21) · **Size:** L · **Ideas from:** cmc

## Why

cmc: "when the robot appears it shows up in jumps and looks choppy ... improve the
resolution of poor Ai-01." Causes found in S20:

1. S16b sizes the sprite in whole device pixels per art pixel, so walking in from far
   away it grows in visible steps (1 → 2 → 3 → 4).
2. The art is 32×40: almost no room for detail.
3. The animation swaps a handful of frames (`frame` 0..3, `breathe` on/off).

**Decided (cmc, 2026-12-12):** keep the boxy pixel robot and the pixel look; give it
more pixels for detail. A smooth vector redraw was tried in S20 and rejected: don't
bring it back.

## Goal

The same boxy Ai-01, same silhouette, colours, parts and poses, drawn at **twice the
resolution (64×80)** with detail the extra pixels allow: 1-px bevels (light top-left,
shade bottom-right) on head, torso, limbs and feet; a thinner (1 hi-res px) outline;
chamfered box corners; rivets and panel seams; a lens with a housing ring, glass rings
and a glint; a crisper chest chevron; claws with two fingers; props redrawn at 2×. Still
hard pixels, no anti-aliasing. And an entrance without size jumps.

## Parts

1. **`src/sprite.js` at 2×.** Keep the API (`draw(pose)` → RGBA, `W`, `H`, `FOOT_Y`,
   `CHAR_H`, `SEAT`, `STEPS`, `MOODS`, `PROPS`). Suggested route: keep the existing
   layout code in old units, map every `rect`/`px` to a 2×2 block on a 64×80 canvas,
   then add detail passes in hi-res pixels (bevels, corners, rivets, lens, emblem,
   claws), then the outline at 1 hi-res px. Every pose field still works (dir, frame,
   walking, jumping, waving, blink, mouth, lensGlow, breathe, status, mood, look, jolt,
   dim, held, sway, seated, prop). Optionally more walk frames (6-8) and a 3-step blink.
2. **Smooth size changes, crisp at rest.** In `npc.js` `render()`: draw the sprite on a
   canvas scaled up by whole device pixels with `imageSmoothingEnabled = false` at
   `k = ceil(scale × PX_DEV)`, and display it at the exact (unsnapped) size, so the
   browser shrinks it a little. At full size (z = 0) `k` is exact and the pixels stay
   sharp; while it walks in or out in depth the size changes smoothly. Recheck
   `src/core/pixels.js` (`basePx` for `CHAR_H` ≈ 66: 2 device px per art px on 1080p).
3. **Icons:** the tray and installer icons come from `sprite.js` (`scripts/make-icon.js`,
   `trayIcon` in `main.js`). Check they still look right at 2× (downscale, or draw the
   icon at res 1 if the 2× art is too busy at 16 px).
4. **Preview first:** a page (not packaged, e.g. `docs/preview/sprite.html`) with the
   old and new side by side: four directions, every mood, poses, status lights, props,
   and a walk-in from far away. Screenshot it with an offscreen Electron script and look
   at it yourself, then **ask cmc to approve the look before part 2**.
5. Tests: update `test/sprite.test.js` and `test/pixels.test.js` for 64×80 (sizes,
   mirroring, every mood/dir/prop draws, nothing outside the box).

## Try it

Walk Ai-01 in and out, near and far, at 100/125/150% scale; spin, wave, jump, drag,
sit (lock), each mood, a reminder (clock), thinking and listening lights; the tray icon.

## Done when

- [ ] cmc approved the look on the preview page.
- [ ] The entrance and depth changes are smooth (no size jumps); sharp at full size at 100/125/150%.
- [ ] Every pose field, mood, prop and status cue still shows; icons fine.
- [ ] `npm test` passes.

## Handoff notes

Next session: **S21** (`sessions/S21-hub-connection.md`).
