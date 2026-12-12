# Handoff: S03 The clipped first word (1 of 1)

- **Date:** 2026-12-12
- **Agent:** mistral-vibe (Mistral Vibe)
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** roadmap @ 86e22f6 S03: stop the clipped first word

## What I did

- `src/core/speech.js` (new, UMD like `turns.js`): the speech sequencer, pure logic.
  `say(text)` cancels only when `speaking || pending`, then speaks after 150 ms via a
  token-guarded timer, so a replaced/muted/dismissed sentence can never start late;
  after >20 s of silence it calls an injected `wake()` before speaking. `stop()`
  bumps the token, clears the timer and cancels if busy.
- `src/renderer/npc.js`: `speakAloud()` is gone; the sequencer runs with injected
  `speechSynthesis`/`AudioContext` effects. One `AudioContext` keeps a zero-gain silent
  loop running while Ai-01 is visible (device stays awake; suspended while hidden —
  power cost: the output device stays on while Ai-01 is on screen). Voices: first
  pick waits for `voiceschanged` (1 s cap). Bubble typing starts on the utterance's
  `onstart` (800 ms fallback; immediately when speech is off). One `isSpeaking()`
  helper now used by the `heard` handler and `quiet()`. `leave()` stops speech at
  once; the model's `leave` action awaits `quiet()` so a goodbye still plays on.
- `test/speech.test.js`: 8 unit tests for the sequencer. `npm test`: 64/64 pass.

## Measurements and the cause (with cmc by ear, AI01_DEBUG_SPEECH logs)

- BEFORE (2b61701 logging build): case A (first reply after ~2 min silence) and case B
  (two replies back to back) both clipped the first word on speakers AND Bluetooth;
  the first sentence logged `voices: 0` (no voice picked). `onstart` fired only 15-100 ms
  after `speak()`, yet the word was gone — the loss is in the audio path after
  `onstart`, not in queueing.
- AFTER: A and B audible on speakers and Bluetooth; mute mid-sentence and dismiss
  mid-sentence stop at once with nothing played later; the bubble appears with speech
  off. Log shows `wake` before the after-silence sentence and no cancel when idle.
- Cause: a combination — the unconditional `cancel()`+`speak()` in the same instant,
  plus the output device sleeping between utterances (a 200 ms silent buffer was not
  enough; the continuous zero-gain loop is). One run still clipped everything, right
  after cmc switched the Windows output device mid-session — endpoint switching seems
  to glitch the stream; a clean re-run was fully audible.

## How I checked it

- `npm test`: 64/64 pass. `npm start` with `AI01_DEBUG_SPEECH=1`, speech logs read from
  the main console.
- By ear with cmc (they have speakers + Bluetooth): formal cases A and B on both devices
  after the fix — first word audible in all four; plus the mute/dismiss/bubble checks.
- Not checked: `heard` (microphone) path by ear; behavior over hours; battery cost of
  the keep-awake loop on the BT headset.

## Decisions I made

- `leave()` now always stops speech (S03's "sent away mid-sentence stops at once"),
  overriding S02's "only when a request was cancelled"; the goodbye case is preserved by
  making the model's `leave` action await `quiet()` first.
- The keep-awake loop runs while Ai-01 is visible and suspends when hidden. The very
  first sentence counts as "after a long silence" (wake on first speak).
- Experiments that did NOT help and were removed: `pause()`+`resume()` before speak
  (swallowed the utterance — no `onstart`), a leading nbsp/zero-width-space pause, an
  SSML `<break>`, a leading comma.

## Found along the way

- The owner committed the S03 measurement logging (2b61701) on `roadmap` while this
  session was reading; integrated here.
- Chromium still occasionally drops the start when the default output device was just
  switched; no API-level fix found. S13/S14 (swappable voice engines, Web Audio layer)
  are the real fix.

## For cmc

- Nothing required. Optional: if the BT headset battery suffers while Ai-01 is on
  screen, say so and the keep-awake loop can be shortened or made a setting.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S04 only: docs/roadmap/sessions/S04-memory-and-backoff.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
