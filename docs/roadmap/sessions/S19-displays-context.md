# S19: Monitors, full-screen ducking, active-window context (closes M5)

**Milestone:** M5 · **Size:** M · **Ideas from:** Neon (follow the active display, duck
out of full screen), Fable (active window as context; build the helper once)

## Goal

1. On a multi-monitor desk, Ai-01 lives on the screen the user is working on.
2. It gets out of the way of full-screen games, videos and presentations.
3. Optionally (off by default), it knows which app the user is in, so what it says fits.

## Part 1: the window helper (built once)

A small long-running helper that reports the foreground window, used by all three parts.

- **Windows:** a persistent PowerShell child, the same pattern as `LISTEN_SCRIPT` in
  `src/main.js`, using `Add-Type` with a few `user32` calls (`GetForegroundWindow`,
  `GetWindowRect`, `GetWindowText`, `GetWindowThreadProcessId`, `MonitorFromWindow` +
  `GetMonitorInfo`) and the process name. It prints one JSON line when something
  changes, checking every 1-2 s. No native Node module.
- **Mac:** extend the Swift helper pattern (`mac/listen.swift`, built by
  `scripts/build-mac-helper.js`) with a second small helper using `NSWorkspace` for the
  frontmost app and `CGWindowListCopyWindowInfo` for its bounds. Window **titles** need
  Screen Recording permission there, so on the Mac send the app name only. If no Mac is
  available to test, build it but say so.
- `src/windows.js` in main wraps it: `start()`, `stop()`, and an event
  `{ app, title, bounds, monitorBounds, fullscreen }`. `fullscreen` = the window covers its
  whole monitor (allow a pixel or two).
- Only runs while something needs it (Part 1 follow or duck enabled, or Part 3 on).

## Part 2: displays and full screen

- **Follow:** when the foreground window's monitor changes (or, with the helper off, when
  `screen.getCursorScreenPoint()` moves to another display for more than 3 s), Ai-01
  walks off into the depth, the overlay moves (`overlay.setBounds(display.workArea)`),
  and Ai-01 walks back in on the new screen. Today `createOverlay()` and
  `fitOverlayToDisplay()` always use `screen.getPrimaryDisplay()`; change both.
  Recompute sizes on scale changes: `PX` in `npc.js` is set once from `window.screen.height`,
  so make it re-computable, and re-arm click-through (`armClickThrough()`).
- **Duck:** when the foreground window is full screen, Ai-01 walks into the depth and
  stays hidden (ticks paused, like S08's away state, but without a `[back]` event); it
  returns when full screen ends. A tray checkbox **Hide during full-screen apps**, on by
  default.
- Tray checkbox **Follow me across screens**, on by default when there's more than one
  display.

## Part 3: active-window context (opt-in)

- Tray checkbox **Tell Ai-01 which app I'm using**, **off by default**, like the camera.
- When on, the bracketed note includes `app: Code, window: "brain.js - desktop-npc"`
  (title cut to 80 characters; app name only on the Mac).
- An exclusion list in a small settings section (default: password managers, private
  browser windows by title marker, banking apps the user adds). Excluded apps show as
  `app: (private)`.
- Prompt: what the field means, to use it lightly, never read titles back verbatim
  unprompted, and to stay quiet during video calls (Teams, Zoom, Meet in a title).
  Bump `PROMPT_VERSION`; fixtures.
- README privacy section: window titles can contain document names and email subjects,
  and with a cloud brain they leave the computer.

## Tests

Parsing the helper's JSON lines, the `fullscreen` rule with sample bounds, display
selection, exclusion matching, and the note format.

## Try it

With cmc, on their monitors: move work to the second screen; open a full-screen video;
turn on the app context and ask "what am I working on?".

## Close M5

- [ ] Bump to `0.7.0`; `docs/release-notes/v0.7.0.md`.
- [ ] README: moods, memory, reminders, chips, monitors, ducking, app context.
- [ ] Full check as in earlier close-outs.
- [ ] STATUS.md: M5 done; "Waiting on cmc": merge, tag `v0.7.0` if wanted.
- [ ] Hub post summarising M5.

## Done when

- [ ] One helper serves all three parts, on Windows at least.
- [ ] Follow and duck work and can be turned off.
- [ ] App context is off by default, with exclusions and README notes.
- [ ] M5 close-out done.

## Handoff notes

Perching on title bars stays parked (DECISIONS.md); note anything you learned that
would help it. Next session: **S20** (`sessions/S20-event-bus.md`).
