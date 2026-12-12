# Handoff: S18 Reminders, timers and chips (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done (cmc's by-hand check pending)
- **Stopped because:** done
- **Branch and last commit:** roadmap @ 64285c7 S18: reminders, chips and props

## What I did

- Reply shape: action `remind`; every action item now has `seconds` and `text` (strict
  schema). `reply.js` takes it out of `actions` and returns `reminder: null | { seconds, text }`:
  user turns only, 30 s to 7 days, text 1-120 chars, one per reply. `PROMPT_VERSION` 8;
  every fixture has `reminder`, plus 11 `remind-*` fixtures.
- `src/core/when.js` (UMD): reads the due time from the user's words ("in an hour and a
  half", "at 5 pm", "at 6:30", "tomorrow at 9am"); `brain.think` uses it over the
  model's seconds when it finds one. English only; otherwise the model's seconds.
- `src/reminders.js` (no Electron): `createReminders({ store, onFire, onChange })` →
  `load/add/cancel/snooze/list/stop`; `reminders.json` via `jsonStore`; chunked timers.
- `main.js`: `loadReminders()` after the overlay loads; `deliverReminder` summons (even
  away / Alive off), sends `reminder`, shows a `Notification`; fired ones wait in
  `delivered` (memory) for the chip. `reminder:act`, `reminders:get/cancel` IPC; tray
  **Reminders...** (`renderer/reminders.html/.js`); `setAppUserModelId` on Windows.
- `src/core/chips.js`: the only source of chips (Snooze 10 min, Done, Copy >25 words).
- `npc.js`: `#chips` row tied to one speech id (hides with the bubble, ends the
  reminder, restores click-through if it vanishes under the pointer); reminder queue,
  walk to the front with `st.prop = 'clock'`, text said directly, 60 s bubble; ticks
  ignored while one shows; `#note` line "Reminder set for <real time>".
- `sprite.js`: `pose.prop` 'clock' | 'envelope', own outline ring, front and side; hidden from behind.
- README: usage rows, tray row, privacy bullet, file table.

## How I checked it

- `npm test`: 269/269 (new: reminders with `mock.timers`, chips, when, props, a brain test).
- Live qwen3:8b: four reminder requests all set one; none on other turns or ticks.
- App, throwaway profile, driven over DevTools: an overdue seeded reminder delivered at
  start as missed, with clock and chips (screenshot); Snooze re-saved it +10 min; sent
  away with Alive off, the next one brought it back; Done; typed "at 6:30" → saved for
  6:30 PM; note "Reminder set for tomorrow, 9:00 AM"; Copy put a long answer on the clipboard.
- Not checked: real mouse clicks through the transparent overlay on the chips (CDP clicks
  bypass click-through), the Windows toast itself, the Reminders window by eye (its IPC was
  checked), the tray item.

## Decisions I made

- The harness, not the model, works out the time when it can: qwen3:8b got "at five pm"
  (at 4:54 PM) as 5 h and "an hour and a half" as 1 h. The note under the bubble shows
  the time actually set, so a wrong fallback is visible.
- A set reminder stays in the model's history as a `remind` action: with it stripped,
  qwen3:8b started promising reminders without setting them.
- A reminder is delivered even if the user is away (it stands up, sits again after);
  the notification covers an empty desk. Fired reminders aren't persisted for Snooze.
- If Ai-01 is sent away mid-walk, the reminder is requeued for its next visit.

## Found along the way

- A user reply arriving while a reminder shows replaces the bubble and so its chips
  (the notification remains). Fine for now.

## For cmc

- "Remind me in 2 minutes to stretch", Ctrl+Alt+N it away, wait: back with the clock,
  a Windows notification, chips. Click Snooze (does the click land, not the window behind?), then Done.
- Set one for 5 minutes, quit, start after 6: delivered marked missed. Tray > Reminders...: Cancel one.
- Ask a long question, click Copy, paste.
