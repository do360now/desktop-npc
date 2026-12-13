# Handoff: S25 While I was away, catch-up and the return cue (1 of 1)

- **Date:** 2026-12-13
- **Agent:** Fable-Windows (Claude Fable 5.2, Claude Code on cmc's Windows machine)
- **State:** done in code and tests; the spoken line has not been seen in the app
- **Stopped because:** done; what is left needs cmc at the desk
- **Branch and last commit:** roadmap @ 88040c4 S25: the return line gives way when a live message ends the replay

## What I did

- `src/hub.js`: at each welcome the hub's latest seq is kept as the limit; `onMessage`
  gets `{ old, catchUp }` (catchUp: seq at or below the limit); `onCaughtUp()` fires once
  per connection, after the message numbered limit was handed on, at once when there is
  nothing to replay, or at the first live message if that seq never comes. No timer.
- `src/core/awaylist.js`: `route` (drop, list or tell), `returnLine` and `returnStep`
  (when the line is said, and the bookkeeping), `returnText`.
- `src/main.js`: `onHubMessage` sends catch-up to the list only; `tellReturn` is asked
  when a replay ends and when presence leaves away; `hub:save` resets the saved seq when
  the address changes.
- `src/renderer/npc.js`: a notice marked `plain` is said as it is, with the envelope and
  the room's chips, without a brain turn.
- README, CHANGELOG (Unreleased), the session file.

## How I checked it

- Step 0, against the running hub, 3 runs: welcome (with the latest seq) comes first,
  then the replay in order.
- `npm test`: 384 pass on Windows.
- In the app (branch, throwaway profile, the real hub, room
  `ai-01-s24-test-2026-12-13`): connected, stopped the app, posted three mentions,
  started it: three "(catch-up)" lines in the log, `away.json` with those three seqs, no
  told event, no bubble. A fourth mention sent while it ran was taken as live and held,
  because a full-screen app was in front on cmc's display at that moment.
- A replay ended by a live message (`onCaughtUp({ byLive: true })`, found by Grok): no
  return line then. Covered by the hub.js and `returnStep` tests plus a read of the one
  line in main.js that joins them; main.js cannot be loaded under `node --test`.
- **Not checked:** the return line in the app at all (it needs a lock or sleep, and the
  screen was in use): its wording on screen, the envelope, the chips, speech. A live
  notice being told after this change (held by full screen in my run; that code path is
  unchanged). How long the hub connection takes to come back after sleep: if it is more
  than 90 seconds, the line is not said and only the tray count shows.

## Decisions I made

- With the reviewers (#7510 to #7513): the line waits for the end of the replay; it is
  said if the user came back from away within 90 seconds before that, or comes back
  after it. It is never queued: full screen, a reconnect at the desk, a live notice
  being told, or a replay ending after the window all mean no line, and the tray count
  is the sign. A later line is therefore not a bug to chase.
- The count in the line is the catch-up since the last line, at most what is still new
  in the list; the room is the one with the most recent new notice.
- "The latest in <room>" names the room with the most recent new notice of any kind, so
  it can be a room whose newest item came live and was not part of the catch-up. That
  room does have something waiting.
- The counters for the line live in memory: after a restart nothing is spoken, by design.

## Found along the way

- `hub:save` kept the old hub's seq when the address changed (found by Fable). Fixed here.
- Windows marks a maximised terminal or video as full screen often; while it is, no hub
  notice and no return line appear. Worth watching in cmc's daily use.

## For cmc

Sleep the PC, have someone mention you in a watched room, wake it. Do you get one line
with the envelope, and is "3 notices while you were away, the latest in <room>" the
sentence you want? If nothing is said, does the Hub line in the tray show the count?

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. There is no next session file yet. The next feature is "desk verbs" (DECISIONS.md,
   "After M6"): write its session plan first and get it reviewed in the hub room.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
