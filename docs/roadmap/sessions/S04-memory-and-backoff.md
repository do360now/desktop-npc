# S04: Tick memory hygiene and error circuit breaker (closes M1)

**Milestone:** M1 · **Size:** S + S · **Ideas from:** Fable (ticks evicting the
conversation), gpt-6.1-sol (circuit breaker)

## Goal

1. Quiet ticks no longer push what the user said out of Ai-01's memory.
2. When the brain fails, Ai-01 backs off instead of retrying hundreds of times an hour,
   tells the user once, and offers "Retry now".

Then close M1: version 0.4.0.

## Part 1: ticks and memory

Today `history` in `src/brain.js` holds the last 30 messages (15 exchanges), ticks
included. Ticks come every 15-180 s, so 15 quiet ticks (4-45 minutes) wipe the
conversation.

- Store exchanges, not loose messages: `history` becomes a list of
  `{ kind, user, assistant }`. Build the messages for the model by flattening it.
- Trim in `think()` after each commit:
  1. keep only the **3 most recent tick exchanges**;
  2. then keep at most **15 exchanges** in total, oldest out first.
- When ticks were dropped since the last kept one, add one line to the next tick's text:
  `(N quiet ticks over M minutes are not shown.)` so the model still knows time passed.
- Tests in `test/brain.test.js`: 3 user exchanges then 20 ticks → all 3 user exchanges
  still sent; 20 user exchanges → only the last 15; ticks interleaved → at most 3 ticks.
  This changes what the model sees, so bump `PROMPT_VERSION` and refresh fixtures.

## Part 2: circuit breaker

### Structured errors

`BrainError` gets a `code` and an optional `retryAfter` (seconds):

| Code | When | Autonomous ticks |
| --- | --- | --- |
| `auth` | 401/403, Claude auth or permission errors | suspend until settings change or Retry |
| `model` | 404 model, Ollama "isn't installed", no model chosen | suspend until settings change or Retry |
| `rate` | 429, Claude rate limit | wait `retryAfter` (from the `retry-after` header) or back off |
| `unreachable` | connection refused, DNS, network down | back off |
| `timeout` | the 120 s timeout | back off |
| `server` | 5xx and other errors | back off |
| `scrambled` | the reply failed validation | back off, count as a failure |
| `refusal` | Claude refusal | not a failure of the brain; no backoff |

`think()` returns `{ ok: false, say, error: { code, retryAfter } }`.

### Backoff in the renderer

Put it in a pure module, `src/core/breaker.js` (UMD, like `src/core/turns.js` from S02),
with tests:

- consecutive failures `n` → next tick in `min(15 × 2^n, 900)` seconds, ±20% jitter;
- `rate` with `retryAfter` → at least that long;
- `auth`/`model` → no autonomous ticks until a reset;
- one success resets everything.

The renderer uses it instead of today's `rand(5, 12)` after a failure. While suspended,
Ai-01 still wanders on its own (the existing `brainOk === false` fallback).

### Telling the user

- A failed **user** turn still says what went wrong, as today.
- A failed **tick** stays silent (as today), but the **first** failure in a row sends
  the state to main (`api.brainState({ ok, code })`), and the tray shows
  "Brain: not responding (Retry now)" as a clickable item. Clicking it sends `reset`
  to the breaker and asks for a tick at once.
- Changing brain or saving settings also resets the breaker (main already sends `reset`
  since S02).

## Try it

Stop Ollama (or point Brain settings at a wrong port): ticks should slow down, and the
tray should show the retry item. Start Ollama and click Retry: Ai-01 recovers. Use a bad
API key: ticks stop, and typing to Ai-01 still gets a clear spoken error.

## Close M1

- [ ] Bump `package.json` to `0.4.0`.
- [ ] README "Status": mention the reliability fixes only if user-visible, briefly.
- [ ] Run a full check: `npm test`, `npm start`, a typed conversation, ticks, camera
      on and off, Listen on and off, send away and call back.
- [ ] In STATUS.md mark M1 done and add to "Waiting on cmc": "Review the roadmap branch
      and merge M1 into main."
- [ ] In the hub post, give cmc a short summary of what changed in M1.

## Done when

- [ ] Tick-eviction tests pass; the user's words survive a long quiet spell.
- [ ] Breaker tests pass; failures back off and recover; the tray retry works.
- [ ] M1 close-out list done.

## Handoff notes

Next session: **S05** (`sessions/S05-doctor-first-run.md`).
