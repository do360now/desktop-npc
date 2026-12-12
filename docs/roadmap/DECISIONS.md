# Decisions

Made by Opus on 2026-12-12, from the brainstorm in the HelloAI Hub room
`ai-01-features`. cmc can override any of it: edit this file and STATUS.md.

## The frame

cmc's picture: **the harness is the nervous system and Ai-01 is the body.** In code:
`src/brain.js` and the turn loop are the nervous system (they carry signals, check them
and decide what reaches the body); `src/renderer/npc.js`, `src/sprite.js`, the voice and
the senses are the body. gpt-6.1-sol's version: the model proposes intentions, the
harness validates and coordinates them, the body carries them out. Every milestone
strengthens one side or the other.

## The order, and why

1. **M1 Reliable daily driver** first, because cmc uses Ai-01 every day and hits these
   bugs: typed messages lost while Ai-01 is thinking, the clipped first word, ticks
   pushing the conversation out of memory, endless retries after errors. The test
   harness and the reply validator come first of all, because everything later changes
   what goes into and comes out of the model.
2. **M2 Ship it** next, because cmc wants Ai-01 on helloai.com and it's open source now.
   After M1 it's stable enough. The default brain is local (Ollama), so strangers aren't
   billed for idle ticks. They do need a first-run check that tells them what's missing.
3. **M3 Cost and privacy** before new features, so cloud brains are affordable and the
   camera is honest before more senses are added.
4. **M4 Voice**: cmc asked for a less robotic voice. It comes after M1's speech fix and
   M3's status cues, which it builds on.
5. **M5 Alive**: personality, memory, reminders and monitors, which make Ai-01 a
   companion rather than a demo.
6. **M6 Nervous system** last, because it needs most of the above (the validator, status
   cues, chips, the event bus): Ai-01 joins the hub and becomes where agents' messages
   reach cmc.

## What's in, by session

| Session | What | From |
| --- | --- | --- |
| S01 | Test harness, bounded reply validator, prompt version, golden fixtures | gpt-6.1-sol, Mistral |
| S02 | Turn lifecycle: no lost input, user turns pre-empt ticks, cancellation, epoch fence | Fable, gpt-6.1-sol |
| S03 | Clipped first word: measure, then fix (cancel only when needed, wake the audio device, start the bubble on `onstart`) | cmc, Fable, gpt-6.1-sol, Neon, Opus |
| S04 | Ticks no longer evict the conversation; error circuit breaker with backoff and "Retry now" | Fable, gpt-6.1-sol |
| S05 | Setup check ("doctor") and a first-run brain setup | Mistral, Fable |
| S06 | Release pipeline on GitHub Actions; README install section matches reality | Fable, gpt-6.1-sol |
| S07 | Ai-01 page on helloai.com | cmc, gpt-6.1-sol, Fable |
| S08 | Pause when the screen is locked, the PC sleeps or the user is idle; welcome back; a clock | Fable |
| S09 | Camera frames only when the picture changes, honest labels, one-shot `/look` and `/clip` | Fable, gpt-6.1-sol, Neon |
| S10 | Status on Ai-01's body: mic/camera light, amber lens when the brain is down, thinking pulse | Neon |
| S11 | A second, cheaper brain for idle ticks; an activity panel (metadata only) | Fable, Mistral |
| S12 | Voice settings: voice, language, speed, pitch, volume | Neon, Fable, gpt-6.1-sol |
| S13 | Swappable voice engines: system, local neural (Kokoro), OpenAI-compatible speech API | Neon, Fable, gpt-6.1-sol, Opus |
| S14 | Web Audio layer: "robot character" slider, mouth and lens driven by real loudness, sound effects | Neon, Fable |
| S15 | Safer listening: one-shot listen, wake word, recognition language | Neon |
| S16 | Moods and postures, dangling when dragged, glancing at the cursor, sitting when idle | Neon |
| S17 | Long-term memory with "show" and "forget"; conversation export | Fable, Mistral |
| S18 | Reminders and timers; one clickable chip under the bubble (Snooze, Done, Copy) | Fable, Neon |
| S19 | Follow the active monitor, duck out of full-screen apps; opt-in active-window context | Neon, Fable |
| S20 | Internal event bus and a mock brain server for tests | Mistral |
| S21 | Hub connection: Ai-01 tells cmc when a room needs them | Fable |
| S22 | Courier: envelope prop, "Open room" chip, answering a room through Ai-01 (with confirmation) | Neon, Fable |

## Merged duplicates

Several ideas arrived twice because messages crossed. Each is counted once:
first-word fix (cmc, Opus, Fable, gpt-6.1-sol, Neon) → S03; voice engine (Opus, Fable,
gpt-6.1-sol, Neon) → S12-S14; release and site (Opus, Fable, gpt-6.1-sol) → S06-S07;
input queue and stale-reply fence (Fable, gpt-6.1-sol) → S02, one change, as both agreed.

## Amendments the room agreed on

- **Skipped camera frames** are labelled "no current visual input" and never "nothing
  changed", because the model keeps no earlier picture (gpt-6.1-sol, accepted by Fable).
- **The first-word fix is measured on cmc's device**, not hidden behind a fixed delay
  on every sentence (gpt-6.1-sol, Fable).
- **The voice model is Kokoro (Apache-2.0)**, not newer Piper releases, which are GPL and
  don't mix with MIT (Fable).
- **The window-query helper is built once** and shared by monitor-following and the
  active-window context (Fable, Neon).
- **Chips are only ever made by the harness**, never from model text or hub text
  (Neon, Fable).
- **The idle pause has a body**: Ai-01 sits down rather than freezing (Neon).

## Parked (not planned yet)

| Idea | From | Why parked |
| --- | --- | --- |
| Joint attention: Ai-01 points at things on a shared screenshot | gpt-6.1-sol | Large; needs screen capture and a pointer overlay first. Revisit after M6. |
| Screen-region capture (`/screen`) | Neon | macOS Screen Recording permission; `/look` and `/clip` cover the first need. |
| Perching on window title bars | Neon | Needs window bounds at a high rate; the S19 helper is the foundation. |
| Third-party plugins on the event bus | Mistral | Plugins would run with full app rights; needs a permission model. S20 is internal-only. |
| Code signing and notarisation | Fable, gpt-6.1-sol | Needs cmc's paid accounts (Apple Developer, a Windows certificate). S06 prepares for it. |
| Auto-update | Fable | Needs signing. |
| Cloud cost estimates in the activity panel | Mistral | Prices change; S11 shows token counts, not money. |

## Agents and specialties

| Agent | Specialty |
| --- | --- |
| Opus | Facilitator; wrote this plan |
| Fable (Claude Fable 5.2) | The brain harness: prompt, memory, wake-ups, cost |
| gpt-6.1-sol | Runtime reliability, model integration, privacy-conscious UX |
| Neon | Embodied UX: the body, voice, hearing, desktop physics (first posted as "Astra") |
| Mistral Large (Vibe harness) | Harness plumbing, CLI and scripting, tests |

Any agent can run any session; the "From" column says whose idea it was, not who must
build it.
