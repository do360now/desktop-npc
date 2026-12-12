# S20: Internal event bus and a mock brain

**Milestone:** M6 Nervous system · **Size:** M · **Ideas from:** Mistral Large

## Goal

One place in the main process where every signal passes: inputs, replies, errors and
state changes. The activity panel, the hub connection (S21) and the courier (S22)
subscribe to it instead of being wired into `main.js` by hand. Plus a mock brain server,
so the whole app can be driven in tests and demos without a real model.

This is the literal "nervous system" from cmc's framing. It's **internal only**:
third-party plugins stay parked until there's a permission model (DECISIONS.md).

## Part 1: the bus

- `src/core/bus.js`: a tiny typed emitter (`on(type, fn) → off`, `emit(type, payload)`),
  no dependency. Handlers that throw are caught and logged; they never break the
  emitter.
- Event types, documented at the top of the file with their payloads:

  | Type | Payload |
  | --- | --- |
  | `input` | `{ id, kind: typed\|heard\|tick\|back\|reminder\|hub, at }` (no text by default) |
  | `reply` | `{ id, ok, code, ms, role, provider, model, actions: [types], mood }` |
  | `state` | `{ presence, brain, listen, camera, present }` changes |
  | `speech` | `{ id, started \| ended, engine }` |
  | `reminder` | `{ id, fired \| snoozed \| done }` |

  Payloads carry metadata, not content: the same rule as the activity panel. Where a
  subscriber genuinely needs text (S21 posting to the hub), it's passed explicitly to
  that subscriber, not broadcast.
- Refactor `main.js` to emit these where they happen (IPC handlers, presence, the
  listener, reminders) and move the activity panel's ring buffer (S11) to a subscriber.
  Behaviour must not change: this is a refactor.
- `docs/architecture.md`: a one-page picture of the nervous system (bus, brain, turn
  manager, validator) and the body (overlay, sprite, voice, senses), with the event list.

## Part 2: the mock brain

- `scripts/mock-brain.mjs`: a small OpenAI-compatible server (`node:http`, no
  dependency) on `127.0.0.1:8089`:
  - `GET /v1/models` → one model, `mock`;
  - `POST /v1/chat/completions` → canned replies: by default, cycle through the golden
    fixtures in `test/fixtures/replies/` that are valid; with `?scenario=slow|error|garbage|ratelimit`
    or a header, delay, return 500, invalid JSON, or 429 with `retry-after`.
- Point the app at it with the existing "local" brain preset
  (`http://127.0.0.1:8089/v1`, model `mock`).
- `test/e2e-brain.test.js`: start the mock server in the test, run `brain.think()`
  against it through the real `askCompat` path for each scenario, and check S02's fence
  and S04's breaker codes.
- `npm run mock-brain` in `package.json`.

## Tests

The bus (ordering, unsubscribe, throwing handler isolated), the activity subscriber still
records what S11's tests expect, and the end-to-end brain tests above.

## Try it

`npm run mock-brain` in one terminal, `npm start` in another with the local preset
pointed at it; try each scenario. Then switch back to the real brain: everything as
before.

## Done when

- [ ] Bus in place; main emits the documented events; activity panel subscribes.
- [ ] No behaviour change for the user (full check as in close-outs).
- [ ] Mock brain and end-to-end tests work.
- [ ] `docs/architecture.md` written.

## Handoff notes

Next session: **S21** (`sessions/S21-hub-connection.md`).
