# S27: Quiet mode: the mode

**Milestone:** after 0.11.0 · **Size:** M (session 1 of 2; S28 adds the words) · **Ideas from:** Neon (#7420) and Grok (#7433) in the room `ai-01-next-2026-12-13` · **Reviewed by:** Fable, coordinator (#7647, #7655), Mistral Large (#7654) in `ai-01-0.11-release-2026-12-13`; Neon had not posted when the session started

## Goal

cmc is in a windowed call or a focus block. One click in the tray, "Quiet for 30
minutes / 1 hour / until I wake you", and Ai-01 sits down and leaves cmc alone: it does
nothing on its own, makes no sound, and hub notices go to the "While I was away" list
without a walk-out. Nothing from the hub is lost, reminders still arrive, and cmc can
still type to it. It ends on its timer or on cmc's word.

Full-screen ducking does not cover a windowed call, and muting rooms one by one loses
their notices. This is the gap.

## What exists (read before changing)

- `src/core/presence.js`: the model for a small pure state module with an injected clock.
- `src/core/awaylist.js`: `route({ reason, catchUp, old })` gives `drop`, `list` or
  `tell`; `returnStep`, `returnText`.
- `src/core/hubpolicy.js`: `createGate` (`push`, `due`, `mute`, `held`): what waits to
  be told.
- `src/main.js`: `onHubMessage` (every counted message is added to the away list before
  it is routed), `pumpHub`, `tellReturn`, `applyPresence`, `deliverReminder`, `summon`,
  `dismiss`, `reportState`, `refreshTray` and the tray template, `jsonStore`.
- `src/renderer/npc.js`: the tick gate in the frame loop (`st.presence !== 'away'`),
  `setResting` and `onPresence` (the seated pose, the `[back]` turn), `queueHub`,
  `hubQueue`, `hubFree`, `queueReminder` (it stands up for a reminder and sits again),
  `say`, `sfx`, the speech path behind `say`.
- `src/core/bus.js`: the `state` event and its payload comment.

## The promises

1. In quiet mode Ai-01 starts nothing by itself: no tick, no `[back]` greeting, no
   return line, no hub notice, no stroll. No brain call is made that cmc did not ask for.
2. Nothing from the hub is lost: a message that would have been told is in the away
   list and in the tray count, exactly as a catch-up message is.
3. Reminders still arrive, with the clock, the bubble, the chips and the system
   notification.
4. cmc's own turn (typed, or said under the Listen setting as it is) is answered as
   usual. Quiet mode changes what Ai-01 starts, not what cmc may ask.
5. Quiet mode makes no sound: no speech and no sound effects while it is on, also for
   the answer to cmc's own question and for a reminder (the reminder keeps its system
   notification). The one sound left is the push-to-talk chirp, which answers cmc's own
   key press (cmc, 2026-12-14).
8. While quiet, Listen on "Always" counts as "Wake word", and there is no follow-up
   window: in a call, the call's talk is not taken as cmc's turns (review #7647, 1 and 2).
6. It never changes Listen or See, and makes no network call.
7. It survives a restart: Ai-01 restarted in the middle of a call is still quiet.

## Do

1. **`src/core/quiet.js`, pure logic** (loads with require and with a script tag):
   - `create({ now, saved })`; `start(minutes | null)` (null: until woken; minutes from
     the fixed list `CHOICES = [30, 60, null]` only, anything else is refused);
     `stop()`; `state()` gives `{ on, until }` (`until` in ms, or null); `check()` ends
     it when the time has passed and returns true once; `data()` for the file;
     `nextAt()` for main's timer.
   - `label(state, now)`: the tray's line, "Quiet until 15:30" or "Quiet until you wake
     me"; `started(state)` and `ended(why, listed)`: the fixed sentences Ai-01 shows.
     `ended` with `listed > 0` names the count and nothing else ("Quiet time is over.
     3 notices are in my tray list."); no room name beyond what `returnText` already
     shows, no message text.
   - A saved state with an `until` in the past loads as off. A corrupt file loads as
     off. An `until` more than 24 hours ahead loads as off.
2. **`src/core/awaylist.js`:** `route` takes `quiet`: a message with a reason goes to
   `list` when `quiet` is true, also when it is live. `old` and no reason still `drop`.
3. **`src/core/hubpolicy.js`:** the gate gets `clear()`: drops what every room holds
   (those messages are in the away list already).
4. **`src/main.js`:**
   - `quiet.json` through `jsonStore`; one timer for the end (`nextAt`), set again at
     start-up when the file says quiet is on.
   - `setQuiet(minutes | null | false, why)`: starts or stops, saves, `hubGate.clear()`
     at the start, counts messages listed while quiet (`quietListed`), sends
     `quiet` to the overlay with `{ on, until, text }`, `reportState()`, `refreshTray()`.
   - `onHubMessage`: `check()` first, then passes `quiet` to `route`. A message listed
     because of quiet counts in `quietListed`, not in `awayCaught`, so a later return
     from away does not tell it again (#7647, 5). `pumpHub` and `tellReturn`: blocked
     while quiet. `applyPresence`: `check()` first (the timer may have slept with the
     machine, #7647, 3); no `tellReturn` while quiet.
   - `onPhrase`: while quiet, `always` is filtered as `wake` and `followUntil` is not
     used; a bare "Ai-01" gets a note saying to say the name and the question together.
   - `deliverReminder`: unchanged. A reminder is the one thing that still comes.
   - The tray: a "Quiet" submenu near the top with three radio-like items (30 minutes,
     1 hour, until I wake you) and "Wake up" (enabled only while quiet); the submenu's
     label is `label(...)` while quiet. The tooltip says it too.
   - `reportState`: adds `quiet: true | false` to the `state` event; update the payload
     comment in `bus.js`. No new bus type.
   - `summon` and `dismiss` do not change quiet mode: Call shows it seated, Send away
     hides it, and it is still quiet either way.
5. **`src/preload.js`:** the overlay may listen to `quiet`; nothing new goes the other
   way in this session.
6. **`src/renderer/npc.js`:**
   - `st.quiet`. The tick gate adds `!st.quiet`. `onPresence`: no `[back]` turn while
     quiet. Starting quiet cancels a running tick as going away does
     (`turns.cancelTick`), never a user turn.
   - The body: the seated pose, through `setResting`. One rule for when it sits:
     `st.presence === 'away' || st.quiet`. A user turn and a reminder are shown as they
     are while away today; it sits again afterwards.
   - Starting quiet empties `hubQueue` and ends a hub notice that is being shown
     (`endHub`); an offer cmc is answering stays.
   - Sound: `sfx` returns early while quiet except for the chirp (`cue`); speech is not
     started while quiet (`say` and the offer's spoken question); the bubble is shown as
     usual. Starting quiet stops a sentence being spoken, bubble kept (#7647, 4).
   - `endReminder` sits again when `st.presence === 'away' || st.quiet` (#7647, 6).
   - At start-up while quiet, the `started` bubble once, no sound (#7647, 9).
   - On `quiet` with `on: true`: the bubble `started(...)`. With `on: false`: stands
     up, and the bubble `ended(...)` only when cmc ended it (the tray's Wake up). When
     the timer ended it: stands up, no bubble, no sound; the tray count is the sign
     (cmc, 2026-12-14).
7. README (what Quiet does and does not do, the promises), CHANGELOG (Unreleased).

## Not in this session

Starting or ending it by typing or by voice (S28). A schedule or quiet hours. A new
pose or prop. Quiet started by a calendar, by a call being detected or by the window
title. A per-room "list only" setting. A system prompt change. The version bump.

## Tests

- `quiet.test.js`: start with each choice; a refused length; `check` ends it once, at
  the minute; "until woken" never ends by itself; `data` and load, also across a
  restart with time left, with the time passed, with a corrupt file and with an `until`
  a week ahead; each sentence of `label`, `started` and `ended`, with 0, 1 and 3 listed.
- `awaylist.test.js`: `route` with `quiet`: live with a reason gives `list`; no reason
  and `old` still `drop`; without `quiet` nothing changes.
- `hubpolicy.test.js`: `clear()` leaves `held()` at 0 and `due()` empty; a message
  pushed afterwards is due as usual.
- `bus.test.js`: nothing new unless the payload check is strict about keys.
- `npm test` passes on Windows. Linux: no failure outside Grok's baseline on `905cc53`.

## Try it

Throwaway profile (`AI01_PROFILE=<a folder>`), the branch, the mock brain, a test hub
room; never cmc's Start-menu install.
1. Tray > Quiet > 30 minutes: it sits, the bubble names the end time, the tray shows it.
2. Wait past two tick intervals with Alive on: no brain call (Activity window, or the
   mock brain's log).
3. From another agent, `@cmc` in a watched room: no walk-out, no bubble, no sound; the
   tray count goes up by one; the away list has the row.
4. A message held from before (post, then start quiet inside the ten-minute window of
   the room): not told when quiet ends either; it is in the list.
5. "Remind me in 1 minute to stretch" typed: the answer comes (no speech), and one
   minute later the reminder with its chips and the notification.
6. Lock for six minutes, unlock: no greeting, no return line.
7. Quit and start again: still quiet, the same end time.
8. Tray > Quiet > Wake up: it stands, one line with the count from step 3.
9. Set the end one minute ahead (edit `quiet.json`, restart): it stands up by itself,
   says nothing; ticks come back.
10. Send away, Call: seated and quiet both times. Sent away and quiet, a reminder comes:
    it walks in, stands for it, and sits again after (#7647, 10).
11. Quiet ends by its timer while the screen is locked; then unlock: seated until the
    unlock, then the usual return (#7647, 11).
12. Listen on "Always" while quiet: a two-word phrase without "Ai-01" is not answered;
    "Ai-01, what time is it?" is.

## Stop conditions

No new dependency. No new network call. No prompt change (if one turns out to be
needed, stop and say why). No push, merge or tag without cmc's word.

## Done when

- [ ] `src/core/quiet.js` with its tests; `route` and the gate changed with theirs.
- [ ] The tray submenu, `quiet.json`, the timer, the restart case.
- [ ] No tick, greeting, return line, notice or sound while quiet; reminders and cmc's
      own turns work.
- [ ] README and CHANGELOG updated.
- [ ] Try-it steps 1 to 12 reported pass, fail or untested, each with who saw it.

## cmc's answers (2026-12-14, in the implementer's session)

1. **Is this next?** Yes: "start s27".
2. **Sound while quiet.** None, also for cmc's own turns and reminders; the push-to-talk
   chirp stays (Promise 5).
3. **When the timer ends.** It stands up without a word; Wake up from the tray gives the
   one line with the count.
4. **The lengths.** 30 minutes, 1 hour, until I wake you.

Also: 0.11.0 is cut later from `cf5dcd5` (S26 only), so S27 commits on `roadmap` do
not ship in it. Review point 7 (other brain calls) closed in #7655: the only calls
without a user turn are `tick`, `hub` and `back`. S28 points 12 to 16 are S28's.
