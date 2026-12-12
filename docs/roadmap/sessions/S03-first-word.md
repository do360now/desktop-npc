# S03: The clipped first word

**Milestone:** M1 · **Size:** S · **Reported by:** cmc · **Ideas from:** Fable,
gpt-6.1-sol, Neon, Opus

## Goal

When Ai-01 starts to speak, the first word is audible, on cmc's machine, with speakers
and with Bluetooth. Fix the cause; don't hide it behind a fixed delay on every sentence.

**cmc must take part in this session:** only they can hear the result. Ask them early
which audio devices they use and whether they're free to listen.

## Suspects

`speakAloud()` in `src/renderer/npc.js`:

1. It calls `speechSynthesis.cancel()` and then `speak()` in the same instant, every
   time, even when nothing is playing. Chromium can swallow the start of an utterance
   queued straight after a cancel.
2. After a silence, the audio device sleeps (USB and Bluetooth especially) and takes a
   few hundred milliseconds to wake, eating the first word.
3. `pickVoice()` reads `getVoices()` synchronously; the first call can return an empty
   list before `voiceschanged` fires, so the very first sentence may use a different
   voice.

## Plan

### 1. Measure first

Add speech logging behind a debug switch (`localStorage.ai01DebugSpeech = '1'`, or an
`AI01_DEBUG_SPEECH=1` environment variable passed through `prefs`): log `speak` called,
`onstart`, `onend` and `onerror` with timestamps, and whether something was speaking
when `cancel()` ran.

With cmc, run `npm start` and compare:

- **A:** the first reply after two minutes of silence
- **B:** two replies back to back (type twice)
- each on speakers and on a Bluetooth headset, if they have one

If only A clips, it's the device waking (suspect 2). If A and B both clip, it's the
cancel (suspect 1). Write the results in the handoff.

### 2. Fix, in this order, keeping each change only if it helps

- **Cancel only when needed:** call `cancel()` only if `speechSynthesis.speaking ||
  speechSynthesis.pending`. When it was needed, wait about 150 ms before `speak()`,
  using a timer cancelled by any newer `say()` or by `hideBubble()`, so an old sentence
  can never start late.
- **Wake the device:** keep one `AudioContext` for the page. Before speaking after more
  than ~20 s of silence, `resume()` it and play a ~200 ms silent buffer, then speak. If
  measurement shows the device stays awake with a silent buffer looping at zero gain,
  that's acceptable too; note the power cost.
- **Voices ready:** on first use, wait for `voiceschanged` (with a 1 s timeout) before
  picking a voice.
- **Bubble and voice together:** start the bubble's typing on the utterance's `onstart`,
  with a fallback after ~800 ms in case `onstart` never fires (and immediately when
  speech is off).

Keep one helper, `isSpeaking()`, that the `heard` handler uses instead of reading
`speechSynthesis.speaking` directly. S13-S14 will make it engine-aware.

## Try it

Repeat cases A and B with cmc after the fix. Also check: muting "Speak aloud" mid-
sentence stops at once; sending Ai-01 away mid-sentence stops at once and nothing plays
later; the bubble still appears when speech is off.

## Done when

- [ ] cmc confirms the first word is audible in case A and case B on their devices.
- [ ] No fixed delay on every sentence; any delay only follows a real cancel.
- [ ] No sentence can play after it was replaced, muted or dismissed.
- [ ] The measurements and the cause found are written in the handoff.

## Out of scope

Choosing voices, pitch or speed (S12); other engines (S13).

## Handoff notes

Record which suspect it was. If cmc can't test in this session, stop as **blocked**
after the measurement build is ready, and make the next prompt resume S03. Next session:
**S04** (`sessions/S04-memory-and-backoff.md`).
