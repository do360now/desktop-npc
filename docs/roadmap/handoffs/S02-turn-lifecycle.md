# Handoff: S02 Turn lifecycle: no lost input, cancellation, epoch fence (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), owner
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** roadmap @ 0a1ad6f Test the epoch fence and aborts in brain.think()

## What I did

- `src/core/turns.js` (new, UMD like `sprite.js`, loaded in `index.html`): the turn
  manager. Pure decisions, no effects. State: `inflight` (`{ id, kind }` or null) and
  `pending` (at most one user turn). API: `tick(event)` → `{ id, event }` or null;
  `user(event)` → `{ accepted, start?, cancel?, queued?, note? }`; `settle(id, result)`
  → `{ play, start? }` (only the in-flight id plays; stale/aborted never play; `start`
  is the pending turn, marked `after: true`); `clear()` → `{ cancel }`; `busy()`.
- `src/renderer/npc.js`: `st.busy` and `think()` are gone. `ask(start)` sends a request
  and `present(tick, result)` acts on it; `userTurn(event)` and `clearTurns()` wrap the
  manager. Enter clears the box only if accepted; refused text stays, with
  "Still answering, one moment." under the box (`#ask-note`). `heard` is ignored only
  while speaking. `leave()` and the new `reset` message clear turns.
- `src/brain.js`: `epoch`, bumped by `forget()`; `currentEpoch()`. `think(event, body, rt,
  remember, signal)`: the signal goes to every fetch (`AbortSignal.any` with the 120 s
  timeout) and to the Claude SDK (`{ signal }`). After the call: aborted →
  `{ ok:false, aborted:true, say:'' }`; epoch changed (remember only) → `{ stale:true }`.
  Neither touches history; an abort that lands after the answer still wins.
- `src/main.js`: `npc:chat(event, body, requestId)` keeps a `Map` id → AbortController;
  `npc:cancel`; `resetConversation()` (abort all, `forget()`, `send('reset')`) is used by
  `useBrain()` and "Start a fresh conversation". `src/preload.js`: `chat(…, id)`,
  `cancel(id)`, `reset` channel.
- Tests: `test/turns.test.js` (10 cases), 5 new in `test/brain.test.js`.

## Where requestId and epoch flow

Renderer `turns` counter makes the id → `api.chat(…, id)` → main's controller map →
`brain.think(…, signal)`. `api.cancel(id)` aborts one. The epoch lives only in
`brain.js`; the renderer never sees it, it just gets `stale` back and ignores it.
S04's backoff should count failures in `present()` (only played results reach it).

## How I checked it

- `npm test`: 56/56 pass.
- In the app (Electron via a launcher with a throwaway profile, a slow stub brain:
  ticks 5 s, turns 2.5 s; driven over DevTools, voice muted): typed during a tick →
  tick's connection aborted, answer to the typed text spoken; typed two, three, four
  fast → two and three answered in order with history growing, four refused and kept in
  the box with the note; "Start a fresh conversation" (the real tray item) mid-reply →
  request aborted, nothing said, next request had empty history; dismiss and re-summon
  mid-request → aborted, nothing played, conversation kept.
- Not checked: real model and voice by ear; `heard` (needs a microphone); Claude path's
  abort (SDK `{ signal }` per its types, no key used).

## Decisions I made

- A queued turn is sent only after the reply before it is fully said (`quiet()`: bubble
  typed out, voice done, max 30 s), so answers never talk over each other.
- `leave()` stops speech only when it cancelled a request (stops the thinking dots); a
  goodbye already being said plays on, as before.
- `remember: false` (the Brain settings Test) is not fenced by the epoch.

## Found along the way

- Other agents ran S02 at once in their own worktrees: `roadmap-s02-codex` (one commit),
  `roadmap-s02-fable2`, `roadmap-s02-mistral`. mistral-vibe said it saw "uncommitted S02 work"
  here (it was mine) and planned to finish it; the checkout was clean at hand-off.
  Not integrated: `roadmap` holds S02.
- Electron warns that `safeStorage.isEncryptionAvailable` is deprecated (already noted in S01).

## For cmc

- Try typing twice quickly while Ai-01 thinks, and say something while it ticks (mic).
- Delete or keep the other S02 branches and worktrees above, and the S01 ones in STATUS.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S03 only: docs/roadmap/sessions/S03-first-word.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
