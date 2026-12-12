# S08: Idle and lock pause, welcome back, and a clock

**Milestone:** M3 Cost and privacy · **Size:** S + S · **Ideas from:** Fable (pause,
welcome back, clock), Neon (sit rather than freeze)

## Goal

1. Ai-01 stops thinking when nobody's there (screen locked, PC asleep, user idle), so a
   cloud brain doesn't make hundreds of paid calls overnight and a local one lets the
   GPU rest.
2. When the user comes back, Ai-01 notices and can greet them.
3. Ai-01 knows the time, date and day of the week.

## Part 1: presence

### Main process

Use Electron's `powerMonitor` in `src/main.js` (available after `app.whenReady()`):

- `lock-screen` / `suspend` → away now (reason `locked` / `asleep`).
- `unlock-screen` / `resume` → back.
- Poll `powerMonitor.getSystemIdleTime()` every 30 s:
  - idle ≥ 10 min → `slow` (tick intervals × 3);
  - idle ≥ 20 min → away (reason `idle`);
  - idle < 1 min after being away or slow → back.
- Send `send('presence', { state: 'here' | 'slow' | 'away', reason, awaySeconds })` on
  every change. Allow the `presence` channel in `preload.js`.

Idle time counts only keyboard and mouse, so someone watching a video looks idle. The
long thresholds are the mitigation; S19 adds full-screen detection.

### Renderer

- `away`: cancel an in-flight **tick** (through S02's turn manager), don't schedule
  ticks, and stop wandering. Ai-01 stands still facing front until S16 adds the sitting
  pose: leave a clearly named hook, `setResting(true)`, for S16 to fill in.
- `slow`: multiply the next tick interval by 3.
- `here` after `away` for more than 5 minutes: send one event of a new kind, `back`,
  with the minutes away and the reason. Don't do this if Alive is off or Ai-01 is
  hidden.
- User turns always work, whatever the presence state.

### Brain

- `describe()` in `src/brain.js`: `[back] The user was away for N minutes (locked the
  screen | the computer slept | stepped away). They're back now.`
- System prompt: add `[back]` to the list of events, telling the model it may greet
  them briefly or stay quiet, and never to guilt them about being away.
- S04's history trimming treats `back` like a user turn (it's rare and meaningful).

## Part 2: the clock

The bracketed note before each event gets the local time:

    [position: x=0.42, depth=0.10 | Saturday 12 December 2026, 09:41]

Build it with `Intl.DateTimeFormat` in the user's locale and 24-hour or 12-hour time as
the system uses. Add one sentence to the system prompt saying the note includes the
local time. This changes the prompt: bump `PROMPT_VERSION`, update fixtures.

## Tests

- A pure presence reducer (`src/core/presence.js`, UMD) taking events
  (`lock`, `unlock`, `suspend`, `resume`, `idle(seconds)`) and returning state changes,
  with tests for each threshold and for "back after 3 minutes doesn't send `back`".
- `describe()` and the note format in `test/brain.test.js`.

## Try it

Lock the screen (Win+L) for 6 minutes, then unlock: Ai-01 should greet you or at least
get a `[back]` event (check the console). With the console open, confirm no ticks are
sent while locked. Ask Ai-01 what time and day it is.

## Done when

- [ ] No ticks while locked, asleep or idle for 20 minutes; slower ticks after 10.
- [ ] A `[back]` event after more than 5 minutes away.
- [ ] Ai-01 knows the local time and date.
- [ ] Tests pass; README privacy section notes that Ai-01 pauses when you're away.

## Handoff notes

Mention the `setResting()` hook for S16. Next session: **S09**
(`sessions/S09-camera-honesty.md`).
