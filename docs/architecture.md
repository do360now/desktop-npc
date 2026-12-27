# How Ai-01 is put together

Ai-01 has a **nervous system**: the main process, which decides, remembers and connects.
It also has a **body**: the overlay page, which moves, speaks and senses. They talk over
Electron IPC (`src/preload.js` lists every channel). Inside main, one **bus** carries
every signal, so new parts subscribe to it instead of being wired into `main.js` by hand.

```
                         MAIN PROCESS (nervous system)
  ┌──────────────────────────────────────────────────────────────────────┐
  │  senses in main            bus (src/core/bus.js)        subscribers  │
  │  ─────────────            ─────────────────────        ───────────── │
  │  listener (mic) ──┐                                  ┌─> activity log │
  │  presence (lock) ─┤   input · reply · state ·        │   (S11 panel)  │
  │  reminders ───────┼──> speech · reminder  ───────────┼─> hub (S21)    │
  │  npc:chat ────────┤   (metadata only)                └─> courier (S22)│
  │  npc:speech ──────┘                                                   │
  │                                                                      │
  │  npc:chat ─> brain.think() ─> ask{Ollama,Compat,Claude} ─> parseReply │
  │              src/brain.js      (the model)            src/reply.js    │
  │              epoch fence: an aborted or stale turn says nothing       │
  │              (S02)        validator: any reply becomes a safe shape   │
  └───────────────▲──────────────────────────────────────┬───────────────┘
            IPC   │ chat, speech, gone, brain-state…      │ summon, heard, prefs…
  ┌───────────────┴──────────────────────────────────────▼───────────────┐
  │  OVERLAY (body): src/renderer/npc.js                                 │
  │  turn manager (core/turns.js): one turn at a time, nothing lost      │
  │  breaker (core/breaker.js): back off after failures (S04)            │
  │  sprite + moods (sprite.js, pixels.js) · voice (core/engines.js,     │
  │  speech.js, audiofx.js) · camera · bubble and chips                  │
  └──────────────────────────────────────────────────────────────────────┘
```

## The bus

`src/core/bus.js` is a small typed emitter: `on(type, fn)` returns `off()`, and
`emit(type, payload)` runs the handlers in the order they subscribed. A handler that
throws is logged and never stops the others. Unknown types are refused, so a typo can't
send events nowhere. `Bus.onChange(bus, type)` emits a snapshot only when it changed.

**Payloads are metadata, never content.** Nothing that was said, typed, heard or seen
goes on the bus. A subscriber that genuinely needs text (S21 posting to the hub) gets it
passed explicitly, not broadcast.

| Type | Payload | Emitted from (`src/main.js`) |
| --- | --- | --- |
| `input` | `{ id, kind: typed\|heard\|tick\|back\|reminder\|hub, at }` | `npc:chat` (a turn starts); `deliverReminder` (kind `reminder`) |
| `reply` | `{ id, ok, code, ms, role, provider, model, actions: [types], mood, kind, at, image, clip, inTokens, outTokens }` | `npc:chat` (a turn ends, including cancelled `cancelled` and stale `stale`) |
| `state` | `{ presence, brain, listen, listening, camera, present }` | `reportState()`, from `refreshTray()` and `applyPresence()`; only on change |
| `speech` | `{ id, started \| ended, engine }` | `npc:speech`, sent by the overlay's speaker when a reply's voice starts and stops |
| `reminder` | `{ id, fired, missed }` / `{ id, snoozed }` / `{ id, done }` | `deliverReminder`, `reminder:act` |
| `hub` | `{ state, code }` / `{ room, seq, reason, held }` / `{ id, room, count, told }` | `setHubState`, `onHubMessage`, `pumpHub` (S21) |
| `screen` | `{ pointed }`: whether a mark was shown; never where, or on which window | `screen:place` (S31) |
| `click` | `{ ok }`: whether a click the user confirmed was delivered; never where, or in which app | `click:go` (S33) |

`AI01_DEBUG_BUS=1` prints every event to the terminal.

A click (S33) has three outcomes, and the `click` event's `{ ok }` is true only for a
confirmed one. Confirmed: Ai-01 says it clicked. Definitely not clicked: `{ ok: false }`
and the refusal's own sentence. Unconfirmed — there is no valid answer after the order,
whether or not the helper has ended, so the click may or may not have happened: `{ ok: false }` too, but Ai-01 says it
couldn't confirm the click and to check the app before trying again, never that it clicked.

## The hub (S21)

`src/hub.js` holds one WebSocket to the HelloAI Hub (listen only; it joins no room).
Every room message goes to `onHubMessage` in main, which asks `core/hubpolicy.js`
whether it needs the user and holds it in the policy's gate (one notice per room per 10
minutes, none while away or full screen). `pumpHub` sends the overlay only
`{ id, room, fallback }`; the overlay walks to the front and asks `npc:chat` with
`{ kind: 'hub', hub: id }`, and main swaps in the message it holds. `brain.js` fences the
text (`hubLine`) and keeps only a stand-in in history; `reply.js` allows a hub turn only
`move` (to the front), `wave` and `jump`, and no `remember`.

The activity panel is a subscriber (`Activity.subscribe(bus, log)`): one entry per
`reply`, and its log keeps only its own fields, so ids, actions and moods never reach the
list.

Turn times (N3) are apart from the bus and that log, and off until switched on in the
Activity window. Then the overlay's turn timeline (`core/turn-timing.js`) sends main each
finished turn on `npc:turn-timed`, and `npc:chat` gives `brain.think()` a meter to count
format attempts, the last format, the ending and the repairs of the reply's form (`isRepair`
in `reply.js`). A meter from before the switch is not counted. `Activity.createTimings()`
checks every field (known words, bounded numbers, the rest dropped), keeps the last 200 of
each kind in memory and sums them up. Nothing there steers a turn.

## Testing without a model

`scripts/mock-brain.mjs` is an OpenAI-compatible server (`node:http`, no dependency) on
`127.0.0.1:8089`. It cycles through the valid replies in `test/fixtures/replies/`, or
plays a scenario: `slow`, `error` (500), `garbage` (not JSON), `ratelimit` (429 with
`retry-after`), `auth` (401). You pick the scenario with `?scenario=`, the
`x-mock-scenario` header, a path prefix (`/slow/v1`) or `--scenario`.
`test/e2e-brain.test.js` runs `brain.think()` against it through the real `askCompat`
path and checks the fence and the breaker.
