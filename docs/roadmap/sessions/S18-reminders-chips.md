# S18: Reminders, timers and chips

**Milestone:** M5 · **Size:** M · **Ideas from:** Fable (reminders), Neon (chips and
props: "hands" on the desktop)

## Goal

"Remind me in 20 minutes to call Sam" works, survives a restart, and Ai-01 delivers it
by walking to the front holding a little clock. Under the speech bubble, one small
clickable chip lets the user act on it (Snooze 10 min, Done), and later Copy or Open.

## Part 1: reminders

### Reply shape

- A new action type `remind`. Strict JSON schema needs every field on every action, so
  each action item gains `seconds: number` and `text: string` (0 and `""` for other
  types), in `required`. Update `JSON_HINT`, the prompt ("use remind when the user asks
  to be reminded; confirm in say what and when") and fixtures; bump `PROMPT_VERSION`.
- `src/reply.js`: `remind` only on user turns; `seconds` between 30 and 7 days; `text`
  1-120 characters; at most one per reply.

### Scheduling (main process)

- `src/reminders.js`: `userData/reminders.json`, a list of `{ id, at, text, created }`,
  using the storage helper from S17. `setTimeout` for each pending one (re-armed on
  start; timers over 24 days need re-arming in chunks since `setTimeout` caps near 2^31
  ms).
- On start, overdue reminders fire at once, marked "(while I was switched off)".
- When one fires: if Ai-01 is away, **summon it**, even if Alive is off. This is the one
  case where it comes back uninvited. Then send `reminder` to the overlay. Also show a
  system notification (`new Notification(...)` in main) in case the user isn't looking.
- Tray **Reminders...**: a small window listing pending reminders with Cancel.

### Delivery (overlay)

Ai-01 walks to the front, holds the clock prop, says the reminder text (directly, not
through the model, so it's exact), and shows the chips **Snooze 10 min** and **Done**.

## Part 2: chips

- One chip row under the bubble (`#chips` in `index.html`, styled in `style.css`), at
  most two or three small buttons, fading with the bubble.
- **Chips are only ever created by harness code** with fixed actions: snooze or finish
  a reminder, copy Ai-01's last answer, and later (S22) open a known hub room. Never from
  model text, never a URL or command from a reply.
- Click-through: the overlay ignores the mouse except over Ai-01 and the text box (the
  `mouseenter`/`mouseleave` handlers in `npc.js`); add the chip row to that list.
- **Copy** chip: on replies longer than about 25 words, offer "Copy" (the overlay asks
  main to `clipboard.writeText` it).

## Part 3: props

`src/sprite.js`: `pose.prop = null | 'clock' | 'envelope'` (envelope used by S22), held
in the claw in front and side views. Small (5-6 pixels), readable at the smallest scale,
matching the palette.

## Tests

Reminder validation fixtures; scheduling with fake timers (`node:test` has
`mock.timers`): firing, re-arming on start, overdue, cancel, snooze; chip creation only
from the allowed list; props render in every facing.

## Try it

"Remind me in 2 minutes to stretch", send Ai-01 away, wait: it returns with the clock and
the chips. Snooze, then Done. Set one for 5 minutes, quit, restart after 6: it fires
marked as missed. Ask a long question and use Copy.

## Done when

- [ ] Reminders validated, scheduled, persisted, delivered (even when away or Alive is
      off), snoozed and cancelled.
- [ ] Chips are harness-only, clickable, and fade with the bubble.
- [ ] Clock prop drawn; envelope ready for S22.
- [ ] README: reminders and chips; tests pass; `PROMPT_VERSION` bumped.

## Handoff notes

Next session: **S19** (`sessions/S19-displays-context.md`).
