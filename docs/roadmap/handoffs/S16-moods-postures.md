# Handoff: S16 Moods and postures (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done (cmc's "alive, not fidgety?" check pending)
- **Stopped because:** done
- **Branch and last commit:** roadmap @ e666ad2 S16: moods in the reply and the lens; dangling, cursor glance, sitting while away

## What I did

- `reply.js`: `MOODS`; `validateReply` returns `mood` (missing → neutral silently,
  unknown → neutral + fix `defaulted mood`). `brain.js`: `mood` in `REPLY_SCHEMA` and
  `required`, a prompt paragraph (mostly neutral, never instead of words), `JSON_HINT`,
  history keeps mood, `think()` returns it. `PROMPT_VERSION` 6; all fixtures gain
  `mood`, plus `mood-*` fixtures.
- `sprite.js`: new pose fields `mood`, `look` (-1/0/1, screen terms; front slides the
  lens in its housing, side moves the highlight), `jolt`, `dim`, `held` + `sway`,
  `seated` (body `SEAT` = 4 px lower). `lensBox()` picks the lens rectangle per mood;
  `lens()` cuts the shape after colour/glow/scan line. Exports `MOODS`, `SEAT`.
- `npc.js`: `setMood()` from every OK reply; held 20 s (`MOOD_HOLD`) then blinks back to
  neutral; surprised gives a 0.25 s jolt. Held: dangling pose, surprised lens, sway from
  smoothed drag speed, a small bounce on drop. `glance()`: pointer within ~2 body-widths
  while idle → `st.look`, changes at most every 300 ms. Away → seated, dim lens, slow
  breathing; stands on return before any `[back]`.

## How I checked it

- `npm test`: 221/221 (sprite: moods × facings, lens per mood, look, held/seated, SEAT;
  brain: strict schema lists every property; reply fixtures).
- App (throwaway profile, driven over the DevTools port, screenshots): neutral, happy,
  surprised, sleepy, seated, held all render on the taskbar; glance gives 1 / -1 / 0 for
  pointer right / left / far; drop falls then bounces ~7 px; mood fades back after hold;
  `onPresence` away → seated, back → standing.
- Not checked: a real model choosing moods (no brain in the test profile); a real
  mouse drag and swing by hand; a 20-minute lock.

## Decisions I made

- Moods aren't tweened (pixel art): the return to neutral is hidden by a blink.
- Seated and held override the model's mood (neutral and surprised).
- Skipped the optional "you were picked up" note to the brain.
- Props for S18: `draw()` draws legs, arms, torso, head, lens in that order; draw props
  after the arms at the claw positions of the pose (`arm()`/`armUp()` in `drawFront`,
  the near-arm block in `drawSide`). Held uses `armUp`, so a prop held then rides up.

## Found along the way

- cmc asked for crisper pixels: new session **S16b** (`sessions/S16b-crisp-pixels.md`),
  next, before S17. Size setting and a hi-res redraw were declined for now.

## For cmc

- Ask a few things that should make it happy, curious or concerned; drag it and swing
  it; hover near it; lock the screen past the away threshold. Alive, or fidgety?

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S16b only: docs/roadmap/sessions/S16b-crisp-pixels.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
