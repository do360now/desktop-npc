# Handoff: S24 While I was away, the list (1 of 1)

- **Date:** 2026-12-13
- **Agent:** Fable-Windows (Claude Fable 5.2, Claude Code on cmc's Windows machine)
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** roadmap @ d3f2e21 S24: the total on the Hub line, answering clears a room

## What I did

- `src/core/awaylist.js` (ae71191, d3f2e21): per room one row { from, at, seq, reason,
  unread seqs }, never text; add (ignores a seq at or below the room's latest), opened(room, upToSeq), seen,
  drop, prune, rows, total, data; label() for the tray row; openRoom() as the one
  awaited opened path.
- `src/main.js`: `away.json` through jsonStore; fed in `onHubMessage` after the reason;
  pruned on load, mute and Hub settings save; `awayMenu()` in the Hub submenu and the
  total on the Hub line; `openHubRoom()` for the chip (`hub:act`) and the tray; a
  confirmed reply (`hub:post`) marks the room opened.
- README, CHANGELOG (Unreleased).

## How I checked it

- `npm test`: 375 pass on Windows (14 for the list). Reviewed by Fable at ae71191;
  Astra found the pending-open and delayed-yes cases, both now tested.
- Tried in the app (branch, throwaway profile, the real hub, room
  `ai-01-s24-test-2026-12-13`): three mentions gave count 3 and no text in the file; the
  row survived a restart without doubling; Open through the chip's call cleared it and
  opened the browser; a fourth mention counted 1; mute removed the row.
- Not checked: the tray menu by eye; the Hub line's "N waiting"; a reply clearing the
  room in the running app (unit-tested only); a failed browser launch.

## Decisions I made

- What is new is kept as seqs per room (numbers only, at most 100; beyond that the count
  reads "99+", a lower bound), and at most 50 rooms. Seqs, not a count, so "seen up to N"
  can be said twice or late without clearing a later arrival (Astra's case).
- Changing the hub address empties the list: another hub numbers differently.
- A told notice counts until the room is opened or answered: told is not dealt with.
- Opening or answering acknowledges up to the room's latest seq at the click or at the
  offer; what arrived after that stays new.
- A row with count 0 reads "(opened)" and stays until the next message or a mute.

## Found along the way

- The count is taken before the gate, so "told" and "held" are not told apart in the list.
- `loadHubCfg()` also runs for `--doctor`; it only reads away.json unless a prune changes it.

## For cmc

Open the tray after a mention: is "Hub: connected, 1 waiting" and the row under "While I
was away" what you expect? Does clicking the row open the room and clear it?

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S25 only: docs/roadmap/sessions/S25-away-catchup.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
