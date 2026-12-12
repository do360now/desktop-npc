# Handoff: S19 Monitors, full-screen ducking, window context (1 of 1, closes M5)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done (cmc's multi-monitor check pending)
- **Stopped because:** done
- **Branch and last commit:** roadmap @ 40c7ab3 S19: follow across screens, hide during full screen, app context; v0.7.0

## What I did

- `src/windows.js`: the window helper. Windows: PowerShell + `user32` (foreground window,
  rect, title, class, pid -> process name and description, monitor rect, per-monitor DPI
  aware, so physical pixels), one JSON line on change, 1 s poll. `createWindowWatch`.
  macOS: `mac/window.swift` (app name only, no title), built by `scripts/build-mac-helper.js`
  into `build/ai01-window`, packaged via `extraResources`. **Never built or run.**
- `src/core/winctx.js` (UMD, tested): `parseLine`, `isFullscreen` (±2 px of the monitor),
  shell classes (desktop, taskbar, task switcher) never full screen, `displayFor`,
  `createDwell` (cursor fallback, 3 s), exclusions, `contextNote`, "(video call app)".
- `main.js` "screens" section: `screens.json` {follow, duck, appContext, exclusions}; the
  helper runs while follow (>1 display), duck or app context needs it, restarts up to 5×;
  cursor dwell when it isn't running. Moves: `wantDisplay` -> overlay `step-out` {wait} ->
  `npc:stepped-out` -> `setBounds(workArea)` -> `summon` again. Duck: full screen on Ai-01's
  own display only. `summon({ auto })`: reminders wait out full screen; the user's call
  overrides it. Our own windows (same pid) are ignored. Overlay starts on the cursor's screen.
- `npc.js`: `stepOut` (waits for turns/speech/bubble/reminder unless told now), steps out
  via `leave()` but reports `steppedOut` instead of `gone` (mic stays); `measure()` on
  arrive and on resize.
- App context: `npc:chat` sets `body.app` in main; `brain.note` adds ` | app: ...`;
  prompt paragraph; `PROMPT_VERSION` 9 (reply shape unchanged, fixtures still valid).
  Tray: 3 checkboxes + **App context and private apps...** (`renderer/apps.html/.js`, with
  a live preview of the line).
- Close-out: 0.7.0, `docs/release-notes/v0.7.0.md`, README (what it does, tray rows,
  privacy bullet, status lines 0.6.0/0.7.0, file table, Mac build note).

## How I checked it

- `npm test`: 282/282 (13 new in `test/winctx.test.js`, one in brain). `npm run doctor`: 0 failed.
- App, throwaway profiles, over DevTools: a borderless window covering the monitor ->
  `[screens] full screen on`, Ai-01 walked off, came back when it closed; calling it
  (second instance) during full screen brought it out. App context on: preview
  `app: Brave Browser, window: "Home / X - Brave"`; qwen3:8b answered "what am I working
  on?" from it. Default profile: context off, preview empty. Helper exits with the app.
- Not checked: following between monitors (this PC has one), a real full-screen game or
  video, scale changes on another monitor, the Mac helper, the tray and window by eye.

## Decisions I made

- A full-screen app on *another* screen neither moves nor hides Ai-01.
- Following waits until Ai-01 has finished speaking/the turn (wait up to 120 s), so a
  click into another screen doesn't lose an answer; ducking goes at once.
- Exclusion entries match app name, program name, or a substring of the title (over-matching
  is the safe side). Teams' title flags "(video call app)" even outside calls.

## Found along the way

- UWP apps report `ApplicationFrameHost` as the process; their title is still right.
- For perching on title bars (parked): the helper already has the foreground rect in physical
  pixels and the monitor; `screen.screenToDipRect` maps it to the overlay's DIPs.

## For cmc

- Two monitors: work on the second screen (click into a window there): Ai-01 walks off and
  in on that screen. Mixed scaling? Sharp and the right size?
- A full-screen YouTube video (F11 or the player's full screen) and a PowerPoint slideshow: it
  steps out and back. Tray > Hide during full-screen apps off: it stays.
- Tray > Tell Ai-01 which app I'm using; ask "what am I working on?". Open a private
  window: the preview in App context... says `app: (private)`.
- Merge `roadmap` into `main`, tag `v0.7.0` if you want.
