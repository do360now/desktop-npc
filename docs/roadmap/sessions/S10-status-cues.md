# S10: Status on Ai-01's body

**Milestone:** M3 · **Size:** S · **Ideas from:** Neon, building on gpt-6.1-sol's
circuit breaker

## Goal

One glance at Ai-01 tells you whether the microphone or camera is live, whether the
brain is working, and whether it's thinking, without opening the tray.

## Plan

### 1. State the renderer needs

- `prefs` sent to the overlay (`pushPrefs()` in `src/main.js`) gains `listen` (is the
  microphone actually running, i.e. `listener` exists), so the renderer knows.
- Brain health comes from S04's breaker: `ok`, `limited` (backing off, or rate
  limited), `offline` (suspended: auth or model problem).
- Thinking: a user turn in flight (from S02's turn manager). Ticks don't show it.

### 2. Draw it: `src/sprite.js`

`draw(pose)` takes an optional `pose.status = { sensing, health, thinking, t }`:

- **sensing** (mic or camera on): the red scope pixel on the head glows steadily, with a
  slow breathing brightness. Never flashing.
- **health**: `ok` keeps the cyan lens; `limited` dims it; `offline` turns it amber.
- **thinking**: a slow scan line sweeps across the lens.

Read `drawFront()` and `drawSide()` first to find the lens and head pixels; keep all
three facings (front, side, back) consistent. On the back view, show the sensing light
only. The sprite is re-drawn only when the pose key changes (`render()` in `npc.js`
compares `JSON.stringify(pose)`), so quantise animated values (for example 8 steps) so
it doesn't redraw every frame.

Update `docs/ai-01-sprites.png` if it's generated (check `scripts/make-icon.js`); if not,
leave it.

### 3. Explain on hover

When the pointer is over Ai-01 (the `mouseenter` handler already exists), show a small
status line under the bubble for a few seconds: "Listening · Camera on · Brain: not
responding (click to retry)". Clicking Ai-01 while the brain is `offline` or `limited`
retries (S04's reset) instead of taking the controls; say so in the status line.

### 4. Tray icon

The tray icon is drawn from the sprite (`trayIcon()` in `main.js`). Re-draw it with the
sensing light when mic or camera is on, so the state is visible even when Ai-01 is away.

## Tests

`test/sprite.test.js`: `draw()` with each status returns a buffer of the right size; the
lens pixels differ between `ok` and `offline`; the scope pixel differs with `sensing`.

## Try it

Turn Listen and See on and off, stop Ollama to see amber, start it and click to retry,
type a question and watch the scan line. Ask cmc whether the cues are noticeable but not
distracting, and tune.

## Done when

- [ ] Mic/camera light, health colours and thinking scan show correctly in all facings.
- [ ] Hover status line and click-to-retry work.
- [ ] Tray icon shows the sensing light.
- [ ] cmc is happy with how subtle it is.

## Handoff notes

Sound effects (chirps) are in S14, not here. Next session: **S11**
(`sessions/S11-idle-brain-activity.md`).
