# S02: Turn lifecycle: no lost input, cancellation, epoch fence

**Milestone:** M1 · **Size:** M · **Ideas from:** Fable (queue instead of drop),
gpt-6.1-sol (epoch fence, acceptance cases). Both agreed these ship as one change.

## Goal

What the user types or says is never silently lost. A user turn pre-empts an idle tick.
A reply from before a reset or brain change can never speak, move or get into memory.

## The bugs today

- `think()` in `src/renderer/npc.js` returns at once when `st.busy`, and the Enter
  handler has already cleared the text box: the message vanishes.
- The `heard` handler drops speech while busy.
- `useBrain()` and "Start a fresh conversation" in `src/main.js` call `brain.forget()`,
  but a `think()` already running in `brain.js` still finishes, pushes its old exchange
  into the cleared `history`, and the renderer plays it.

## The rule (from gpt-6.1-sol)

Only a request from the **current conversation epoch**, and the **current request id**,
may commit history or trigger speech or actions.

## Plan

### 1. Main process and brain: ids, epochs, aborts

- `brain.js`: add `let epoch = 0;` and `currentEpoch()`. `forget()` does
  `history.length = 0; epoch++`. `think(event, body, rt, remember, signal)` records the
  epoch at the start; after the model answers, if the epoch changed, return
  `{ ok: false, stale: true, say: '', actions: [], next: 0 }` and **don't touch
  history**.
- Pass `signal` down: `postJson(url, body, headers, signal)` uses
  `AbortSignal.any([signal, AbortSignal.timeout(120000)])` when a signal is given. The
  Claude SDK takes `{ signal }` as the second argument of `messages.create`. An abort
  becomes `{ ok: false, aborted: true }`, not a spoken error.
- `main.js`: `npc:chat` takes `(event, body, requestId)`. Keep a `Map` of
  `requestId → AbortController`; delete the entry when the call settles. Add
  `ipcMain.on('npc:cancel', (_e, id) => controllers.get(id)?.abort())`.
- On `useBrain()` and "Start a fresh conversation": abort every controller and
  `send('reset')` to the renderer.
- `preload.js`: `chat(event, body, requestId)`, `cancel(id)`, and allow the `reset`
  channel in `on()`.

### 2. Renderer: a turn manager

Put the decisions in a small pure module, `src/core/turns.js`, written in the UMD style
of `src/sprite.js` so it loads with a `<script>` tag in `index.html` (the CSP allows
`'self'`) and with `require` in tests. It decides; `npc.js` does the effects.

State: `inflight` (`{ id, kind }` or `null`) and `pending` (at most one user turn).

| Situation | Decision |
| --- | --- |
| Tick due, nothing in flight | start the tick |
| Tick due, anything in flight or pending | skip |
| User turn, nothing in flight | start it |
| User turn, a **tick** in flight | cancel the tick, start the user turn |
| User turn, a **user turn** in flight, slot empty | put it in `pending` |
| Typed turn, slot already holds a turn | refuse: keep the text in the box and show a short note ("Still answering, one moment"), never discard |
| Heard turn, slot holds a heard turn | replace it (old speech is stale) |
| Heard turn, slot holds a typed turn | drop the heard one |
| Result arrives for a request that isn't `inflight` | ignore it completely |
| Result is `stale` or `aborted` | ignore it; don't speak, don't move |
| In-flight request finishes | then start `pending`, if any |
| `reset` from main | cancel in flight, clear `pending` |
| Ai-01 leaves (`leave()`) | cancel in flight, clear `pending`, stop speech; keep the conversation |

`npc.js` changes:

- Replace `st.busy` checks with the turn manager. Request ids: a counter in the renderer.
- The Enter handler clears the box **only if** the turn was accepted.
- `heard`: still ignored while Ai-01 is speaking (it would hear itself), but no longer
  dropped just because a request is in flight.
- `showThinking()` only for user turns, as today.

### 3. Tests: `test/turns.test.js`

The acceptance cases from gpt-6.1-sol and Fable, as unit tests of the turn manager:

- type during a slow tick → tick cancelled, user turn answered
- two messages typed in a row while busy → both answered, in order
- a third typed while the slot is full → refused, text kept
- reset during a slow reply → reply ignored, nothing in history (also a brain test:
  `forget()` while a stubbed fetch is pending → `stale`, history empty)
- brain switch mid-request → same as reset
- dismiss and re-summon mid-request → the old reply doesn't play
- abort racing with completion → whichever comes first, no double play

## Try it

Make the brain slow so you can race it: point Brain settings at a big local model, or
use the stub from `test/brain.test.js` with a delay. Then type while it ticks, type
twice quickly, and pick "Start a fresh conversation" while it's thinking.

## Done when

- [ ] All the cases above pass in `npm test`.
- [ ] No path drops typed input without telling the user.
- [ ] A reset or brain change during a request leaves history empty and the robot quiet.
- [ ] `npm start` works; ticks and conversation behave as before otherwise.

## Out of scope

Error backoff (S04), what ticks keep in memory (S04), speech timing (S03).

## Handoff notes

Describe the turn manager's states and where `requestId` and `epoch` flow, since S04,
S08 and S11 build on it. Next session: **S03** (`sessions/S03-first-word.md`).
