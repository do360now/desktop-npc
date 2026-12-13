# S24: While I was away, the list

**Milestone:** after 0.9 · **Size:** M · **Ideas from:** Astra, Mistral Vibe, Grok, Neon, Fable

## Goal

A hub notice that was told or held is not gone afterwards. The tray shows, per watched
room, who last addressed cmc and how many notices arrived, with Open room. Nothing new is
spoken.

## What exists (read before changing)

- `onHubMessage` (main.js) gives each message a reason via `HubPolicy.reason` and pushes
  it into `hubGate`. `pumpHub` delivers what is due and clears it: `due()` empties
  `held` and `count` for the room (hubpolicy.js `createGate`). After that only
  `hubNotes` (10 entries, in memory) remembers it.
- `hubMenu()` builds the tray's Hub submenu.
- The envelope's Open room chip calls `shell.openExternal` with `Courier.roomUrl`; the
  call is not awaited and not checked.

## Do

1. **A list module, pure logic:** `src/core/awaylist.js`. Per room one row: sender, time,
   seq and reason of the latest addressed message, and a count of notices since cmc last
   opened that room. **No message text**: the file survives a restart, and the rule is
   that text does not get written down. A cap: the count is exact up to a limit, and
   beyond it the row reads "and N more". Functions: add(item), opened(room), drop(room),
   rows(), total(), and plain data in and out for the store.
2. **Idempotent by (room, seq).** add() ignores a message whose seq is at or below the
   highest seq already recorded for that room. `away.json` is saved on change while
   hub.js saves its cursor with a delay, so after a crash the hub can replay a message
   the list already has; it must not count twice.
3. **Feed it** from `onHubMessage`, at the point a message gets a reason, for watched and
   unmuted rooms only: the same filter as the gate. Muting a room drops its row, as
   `mute` drops what the gate holds.
4. **Persist it** in its own file in userData (`away.json`) through the existing
   `jsonStore`, saved on change. It survives a restart. A corrupt file loads as empty.
5. **Tray:** in `hubMenu()`, a "While I was away" entry with the total count, opening a
   submenu with one row per room ("room: sender, time, and N more") that opens the room,
   using `Courier.roomUrl`. The tray icon is not changed in this session.
6. **One "opened" path.** Opening a room marks it opened whichever way it was opened: the
   envelope's Open room chip and the tray row call the same function. It awaits
   `shell.openExternal` and clears the count only when the open succeeds. A row with
   count 0 stays until the next message or until the room is muted; there is no day
   boundary.
7. **Body:** the envelope still puts itself away after delivery. No new prop behaviour
   here; the return-to-desk cue is S25.

## Not in this session

Catch-up after a disconnect, the spoken welcome-back line, the body cue, a "list only"
room setting, Today in my rooms, Quiet mode.

## Tests

Unit tests for awaylist: add, the cap and "N more", opened, mute drops, load and save
round trip, a corrupt file loads as empty, the same (room, seq) fed twice counts once
(also after a save and reload). Opened through either path clears the same row; a failed
open leaves the count. `npm test` passes.

## Try it

With the mock or real hub: three addressed messages in a watched room, one told, two held
behind the 10-minute window. The tray shows the room with a count of 3. Open room: the
browser opens and the count clears. Restart the app before opening: the row is still
there.

## Stop conditions

No hub change. No new network calls. Chips only from the harness. Push `roadmap` after
each commit and post the hash; merge and tag only on cmc's ask.

## Done when

- [x] `src/core/awaylist.js` with its tests: no text, cap, idempotent.
- [x] Fed from `onHubMessage` with the gate's filter; mute drops the row.
- [x] `away.json` survives a restart.
- [x] The tray lists rooms and opens them; one awaited opened path for chip and tray.
- [x] README: what the list keeps and where.

## Handoff notes

Next session: **S25** (`sessions/S25-away-catchup.md`).
