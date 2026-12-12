# S14: Web Audio layer: robot character, a real mouth, sound effects

**Milestone:** M4 · **Size:** S · **Ideas from:** Neon (audio graph, slider,
`isSpeaking`, chirps), Fable (mouth from real loudness)

## Goal

Ai-01 sounds like a warm robot, not a 1990s speech synthesiser: natural speech with a
"robot character" slider on top. Its mouth and lens move with the actual sound. Small
sound effects make it expressive even when speech is muted.

Needs S13: only `kokoro` and `speech-api` audio passes through Web Audio. Browser speech
(`system`) can't be processed, so with it the slider is disabled, with a note why.

## Plan

### 1. The audio graph (overlay)

One `AudioContext` for the page (S03 already has one for waking the device; reuse it):

    source → [dry] ──────────────┐
           → [robot effect] → mix ┴→ analyser → gain (volume) → destination

The **robot effect**, with a 0-100% "Robot character" amount controlling the wet/dry
mix and a little of each part:

- ring modulation: multiply by a 30-60 Hz sine (a `GainNode` whose gain is driven by an
  `OscillatorNode`), mixed in lightly;
- a gentle band-pass (about 300-3,400 Hz) for a small-speaker colour;
- a very short slap-back (`DelayNode`, 15-30 ms, low feedback) for a metallic edge.

Start at about 30%. Tune by ear with cmc; record the final values.

### 2. A real mouth and lens

- An `AnalyserNode` gives the loudness every frame. When an engine plays through the
  graph, set `st.mouthUntil` from the loudness (open above a threshold) instead of from
  the bubble's typing loop, and pass a `lensGlow` value (0-1, quantised to a few steps)
  into the sprite pose so the lens pulses with the voice. `src/sprite.js` already draws
  the lens; S10 added status colours: the glow brightens whichever colour is current.
- With `system` speech, keep today's typing-driven mouth.

### 3. One speaking state

`isSpeaking()` (from S03) becomes engine-aware: true while browser speech is speaking
**or** an audio source is playing. The `heard` handler uses it, so the microphone ignores
Ai-01's own voice with every engine.

### 4. Sound effects

Synthesised in Web Audio, no files: short chirps for arriving, waving, jumping, a soft
"blip" when a reply arrives, and a low tone when the brain goes offline (S10). A tray
checkbox "Sound effects", **off by default**, with its own low volume. Never during user
speech or while the microphone is listening for a phrase.

### 5. Settings

The voice window (S12) gains "Robot character" (0-100%) with Preview, and the effects
volume. Save in `voice.json`.

## Tests

Pure parts only: the loudness-to-mouth mapping with hysteresis, quantising the glow, and
the settings defaults and limits. Web Audio itself is checked by ear.

## Try it

With cmc: Kokoro voice at 0%, 30% and 70% robot; check the mouth follows the words; turn
Listen on and confirm Ai-01 doesn't react to its own voice; turn on sound effects and
wave/jump.

## Done when

- [ ] Robot slider works with neural and API voices; disabled with a note for system
      speech.
- [ ] Mouth and lens follow the real audio.
- [ ] `isSpeaking()` covers every engine; no self-hearing.
- [ ] Sound effects are optional, off by default, and quiet.

## Handoff notes

Next session: **S15** (`sessions/S15-listening.md`).
