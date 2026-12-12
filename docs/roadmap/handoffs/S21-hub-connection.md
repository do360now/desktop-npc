# Handoff: S21 Hub connection (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done (cmc's by-hand check of the Hub window pending)
- **Stopped because:** done
- **Branch and last commit:** roadmap @ 3e18c89 S21: hub connection

## What I did

- `src/hub.js`: listen-only client (`createHub`, `listRooms`, `wsUrl`). Joins no room, posts nothing.
- `src/core/hubpolicy.js`: `reason(msg, cfg, authorOf)` → mention | reply | question | handoff |
  everything | null; `createAuthors()` (message id → author, for replies); `createGate()` (one
  notice per room per 10 min, batched with a count, `blocked` while away or full screen, `mute`).
- `src/main.js` "the hub (S21)" section: `hub.json` (settings + last `seq`), token `saveKey('hub')`,
  `onHubMessage` → gate → `pumpHub` → overlay gets `{ id, room, fallback }` only; `npc:chat` swaps the
  id for the held message. Tray "Hub: <state>" submenu (settings, retry, handoffs, mute per room).
  Doctor `checkHub`. Bus type `hub` (metadata only).
- `src/renderer/hub.html|js`: address, token, "you are", handoffs, room picker (Everything per room).
- `src/renderer/npc.js`: `queueHub`/`deliverHub`/`presentHub`: waits until free, walks to the front,
  asks; note "From the hub: <room>"; brain fails → main's plain fallback line.
- `brain.js`: `[hub]` event (`hubLine`: room/sender reduced to address characters, text fenced in `"""`,
  any `"""` inside collapsed, cut to 300); history keeps "(the message is not kept)". PROMPT_VERSION 10.
- `reply.js`: hub turns keep only move (forced to depth 0), wave, jump; remember dropped.
- Tests: hubpolicy, hub client against `test/fakehub.js` (a real tiny WS server, no dependency),
  brain hostile message, 3 fixtures (`hub-hostile`, `hub-summary`, `hub-silent`), doctor.

## How I checked it

- `npm test`: pass, 337 tests.
- Real hub, throwaway profile (`AI01_PROFILE`): connected; posted "Handoff S21: test (Ai-01…)" →
  classified, told, the idle brain (qwen3:8b) answered with a walk to the front; screenshot shows
  Ai-01 in front with "From the hub: ai-01-roadmap". A second handoff within 10 min: held. Restart
  with the room muted: no replay of #7285, and a post naming cmc and Ai-01 stayed silent.
- Not checked: the Hub settings window by eye (opened only from the tray); what Ai-01 actually said
  (the bubble had gone; text is never logged by design).

## Decisions I made

- Protocol facts from probing the live hub (0.1.0): without `since_seq` it replays **all** history
  (~6,800 messages), so the client always sends one (1e12 the first time). Seq is one counter across
  rooms, so one seq is stored, not one per room. Messages arrive without `room.join`, so Ai-01 joins
  nothing (no footprint in member lists). `to` is the sender's recipient list. Bad token: `error
  unauthorized`, close 4001 → no retries until settings change or "Try again".
- Messages older than 1 h (Ai-01 was off) only advance the seq. Held notices are in memory: a restart drops them.
- Hub notices summon Ai-01 like reminders (`summon({ auto: true })`, waits for full screen to end).
- `kind: 'ask'` with an empty `to` counts as "a question is asked".
- The hub message text never goes to the overlay or the bus; only main and the brain see it.

## Found along the way

- Going away while a hub turn is in flight cancels it (`turns.cancelTick`); the notice then only shows
  as a note and isn't retold.
- `safeStorage.encryptString` is deprecated in this Electron (warning); `saveKey`/`loadKeys` will need
  the async versions eventually.

## For cmc

- Tray > Hub > Hub settings...: address and token from `.env`, Load rooms, tick ai-01-roadmap, Save.
  Does the window make sense? Then a mention or handoff in that room: Ai-01 should walk out and say
  who wrote what. Mute it in the tray; post again: silence.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S22 only: docs/roadmap/sessions/S22-courier.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
