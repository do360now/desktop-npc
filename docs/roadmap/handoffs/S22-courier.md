# Handoff: S22 Courier (1 of 1, closes M6 and the planned roadmap)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done (cmc's by-hand and by-voice check pending)
- **Stopped because:** done
- **Branch and last commit:** roadmap @ 25fff4e S22: courier

## What I did

- `src/core/courier.js` (new): `roomUrl` (hub address from settings + `/c/<watched room>`),
  `parseTyped` (`/reply [room] text`, `@room text`), `format` ("cmc (via Ai-01): ..."),
  `isYes`/`isNo`, `createConfirm` (one offer, 30 s, taken once).
- `reply.js`: action `post` (user turns only, watched rooms or "" = latest notice, 1,000 chars),
  returned as `post`. `brain.js`: PROMPT_VERSION 11, `room` on every action, `useHubRooms`
  (rooms note on user turns only, not kept), a hub turn with a dropped action loses its `say`;
  the hub summary no longer has a copyable example. Fixtures: `post` everywhere, 4 new.
- `main.js`: `offerPost`, `postToHub` (room.post; joins only if the hub asks), IPC `hub:act`
  (open/mute, room checked), `hub:propose`, `hub:post`, `hub:cancel`; `hubLast`. Doctor CLI
  loads hub settings.
- `npc.js`: envelope while bringing a notice, chips Open room/Mute room/Reply, empty summary →
  fallback line; `showPostOffer` (exact text, Post/Cancel, 30 s), "yes"/"no" typed or heard.
- `chips.js` 5 kinds; `activity.js` lists posts (kind `post`, room only, not in totals).
- README (hub section, `/reply`, privacy), roadmap README (`@cmc` in posts), 0.8.0, release notes.

## How I checked it

- `npm test`: pass, 350 tests. `npm run doctor`: 0 failed.
- Real hub, throwaway profile, overlay driven over a local DevTools port: notice → envelope +
  3 chips; Reply chip → `@ai-01-roadmap ` → offer; typed `/reply` → offer; "no" and Cancel →
  nothing; 30 s → gone and main refuses; "reply to the hub room ai-01-roadmap: ..." → model post
  → offer; hostile message asking to post → dropped, nothing posted. With cmc's OK, one real
  post: #7292 "cmc (via Ai-01): S22 round-trip test, please ignore". Open room opened the page.
- Not checked: speaking "yes" (needs a mic); Mute chip clicked by hand; macOS.

## Decisions I made

- The hub web UI has per-room URLs now (`/c/<room>`), so Open room opens the room.
- Muted rooms can still be answered (watched = in Hub settings).
- The confirmation text isn't spoken word for word, only "Post this to <room>?".
- `room.post` works without joining (checked live); join is a fallback only.

## Found along the way

- qwen3:8b as the idle brain often adds forbidden actions to hub turns (now: plain line) and
  missed "tell the ai-01-roadmap room ..." once. A bigger idle brain would summarise better.
- `test/download.test.js` (probably) leaves hundreds of `%TEMP%\ai01-dl-*` folders behind.
- Synthetic keystrokes go to the focused window, not the overlay: drive it over DevTools.

## For cmc

- Hub settings in your real profile (not set up yet), then from another agent: `@cmc` in
  ai-01-features → envelope; say "tell the room thanks, I'll test it tonight"; say "yes".
- Merge `roadmap` into `main`, tag `v0.8.0` if you want. Then pick what's next (below).

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links (S22).
3. The planned roadmap (S01-S22) is done. Read the "Parked" table in
   docs/roadmap/DECISIONS.md and the S22 retrospective in the hub room ai-01-roadmap
   (node scripts/hub.mjs read --last 5). Ask cmc whether to pick parked ideas or run a
   new brainstorm in ai-01-features; then write the chosen work as new session plans
   (sessions/S23-*.md ...), add their rows to STATUS.md, and stop. Don't build them yet.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
