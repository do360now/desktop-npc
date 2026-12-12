# S11: Idle brain and activity panel (closes M3)

**Milestone:** M3 · **Size:** M + S · **Ideas from:** Fable (two brains), Mistral
Large (activity panel)

## Goal

1. Idle ticks can use a small, cheap brain while conversation uses the best one.
2. The user can see what Ai-01 has been doing: which brain was asked, when, how long it
   took and whether it worked, without any message contents.

## Part 1: the idle brain

- `brainCfg` in `src/main.js` gains `idle: null | { id, model }`. `null` means "same as
  the main brain", so nothing changes for existing users.
- `runtime()` takes a role: `runtime('main')` as today, `runtime('idle')` resolves the
  idle setting (provider settings and keys from the same stores).
- `npc:chat` picks the role from the event: `tick` and `back` → idle; `typed` and
  `heard` → main.
- Both brains share one `history` in `brain.js`; it's already plain text, so this works.
  Changing the **main** brain still calls `forget()`; changing the idle brain doesn't.
- Brain settings window (`settings.html`, `settings.js`): a section "Brain for idle
  moments" with "Same as the main brain" and the provider/model choices, plus a Test
  button. If both are local Ollama models and different, warn: "Two local models may
  not fit in your graphics memory together; Ollama will swap them, which is slow."
- Tray "Brain" submenu: show both, for example "Brain: qwen3:8b · Idle: same".
- `brain.warmUp()` warms both when they're local.

## Part 2: activity panel

- Main keeps a ring buffer of the last 200 turns:
  `{ at, kind, role, provider, model, ms, ok, code, image: bool, clip: bool, inTokens, outTokens }`.
  Tokens come from the provider responses where available (`usage` in OpenAI-style
  responses, `prompt_eval_count`/`eval_count` from Ollama, `usage` from Claude);
  otherwise empty. `brain.think()` returns them in its result.
- **Never** store what was said, typed, heard or seen.
- Tray: "Activity..." opens a small window (`src/renderer/activity.html`) with the list
  (newest first), totals for the last hour and day (calls, failures, images sent,
  tokens), and the current presence state from S08. It refreshes every few seconds
  while open.
- No money amounts: prices change, and a wrong number is worse than none (parked in
  DECISIONS.md).

## Tests

Role routing (tick → idle, typed → main, idle null → main), the ring buffer (cap, order,
no text fields), and token extraction from canned responses for each provider kind.

## Try it

Set the idle brain to a small Ollama model (for example `qwen3:1.7b` if cmc has one) and
the main one to something bigger or a cloud brain. Watch the activity panel: ticks go to
the idle brain, questions to the main one.

## Close M3

- [ ] Bump `package.json` to `0.5.0`; add `docs/release-notes/v0.5.0.md`.
- [ ] README: idle brain, activity panel, the pause, camera behaviour, status cues;
      update "Privacy and cost".
- [ ] Full check as in S04's close-out, plus lock/unlock and camera on/off.
- [ ] STATUS.md: M3 done; "Waiting on cmc": merge and, if they want, tag `v0.5.0`.
- [ ] Hub post summarising M3 for cmc.

## Done when

- [ ] Idle brain setting works, defaults to "same", and shares history.
- [ ] Activity panel shows metadata only.
- [ ] M3 close-out done.

## Handoff notes

Next session: **S12** (`sessions/S12-voice-settings.md`).
