# Handoff: S08 Idle and lock pause, welcome back, clock (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done (the Win+L test by eye is cmc's, below)
- **Stopped because:** done
- **Branch and last commit:** roadmap @ 767c9c7 S08: pause when nobody's there, [back] event, local clock

## What I did

- `src/core/presence.js` (UMD, pure): `lock/unlock/suspend/resume/idle(seconds, isLocked)`
  return `{ state: here|slow|away, reason: idle|locked|asleep, awaySeconds, back }` or null.
  Slow at idle ≥ 10 min, away at ≥ 20 min, here again at idle < 1 min; `back: true`
  only after more than 5 min away. awaySeconds counts from the last input.
- `src/main.js` `watchPresence()`: powerMonitor events plus a 30 s idle poll; on
  `resume` it waits 3 s and checks for a lock screen first, so it never greets one.
  `getSystemIdleState()` 'locked' also catches a missed lock/unlock. Logs `[presence]`.
  `brain.setLocale(app.getSystemLocale())`. `preload.js` allows `presence`.
- `src/renderer/npc.js` `onPresence()`: away → `turns.cancelTick()` (new in
  `src/core/turns.js`; never touches a user turn), no ticks or strolls; slow → tick
  countdown runs at 1/3 speed; back → one `[back]` event via `turns.tick()` when Alive
  and visible. Treated like a tick: no thinking dots, quiet on failure, can't `leave`.
- **`setResting(on)` hook for S16** in npc.js: now it stops moving and faces front;
  S16 makes it sit (and stand up on `setResting(false)`).
- `src/brain.js`: `[back]` in `describe()` and the system prompt (greet briefly or
  stay quiet, never guilt); note is `[position: ... | <localTime()>]`; history treats
  `back` like a user turn (it already did: only `tick` is trimmed). `PROMPT_VERSION` 3,
  fixture `leave-on-back.json`. README privacy line.

## How I checked it

- `npm test`: 112/112 (12 new presence, 5 new brain, 1 new turns).
- `npm start` launches clean. powerMonitor probe in Electron: idle time and idle state
  work on Windows; system locale here is en-US (12-hour).
- Real local model (qwen3:8b) via `think()`: "What time and day is it?" →
  "Saturday, December 12, 2026, 12:53 PM."; a `[back]` 12 min locked → "Welcome back!".
- Not checked: an actual Win+L / sleep cycle (would lock cmc out mid-session).

## Decisions I made

- The clock uses the locale's own date format ("Saturday, 12 December 2026, 09:41"
  in en-GB, with the comma) and `hour: '2-digit'`; a bad locale falls back to en-GB.
- Slow is a slower countdown, not a ×3 on the scheduled value, so it also stretches a
  tick already counting down and breaker waits.
- `getSystemIdleState` "not locked" is trusted only on Windows and macOS.

## Found along the way

- The first tick after a long absence reports all the seconds since the last thought
  ("3600 seconds have passed quietly"). True, but S11 may want to cap or reword it.
- `safeStorage.isEncryptionAvailable` deprecation warning at startup (Electron 45).

## For cmc

- Lock with Win+L for 6+ minutes, then unlock: Ai-01 should greet you or stay quiet;
  the terminal running `npm start` shows `[presence] ... away (locked ...)` and then
  `here (locked, away NNNs, back)`. Ask it what time and day it is.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S09 only: docs/roadmap/sessions/S09-camera-honesty.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
