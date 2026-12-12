# Handoff: S14 Web Audio layer: robot character, real mouth (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done (cmc's by-ear tuning pending)
- **Stopped because:** done
- **Branch and last commit:** roadmap @ e676ece S14: Web Audio layer: robot character, real mouth, sound effects

## What I did

- `src/core/audiofx.js` (UMD `NpcAudioFx`): pure `robotParams`, `rms`, `createMouth`
  (hysteresis open 0.035 / close 0.018 RMS, 70 ms hold), `glowFor` (4 steps, full at 0.16),
  `follow`, `EFFECTS` recipes, `effectAllowed`; browser-only `createVoiceChain(ctx, out)`
  (input → dry + [high/low-pass 300-3,400 Hz → ring-mod/plain → slap-back] → mix →
  analyser → volume) and `playEffect(ctx, out, name, volume)`.
- `npc.js`: chain and an effects gain built in `wakeAudio()` on the one AudioContext;
  `playAudio` sends sources into the chain. `audioMouth()` drives `pose.mouth` and the new
  `pose.lensGlow` while a Kokoro/API reply plays; system speech keeps the typing mouth.
  `sfx(name)` on arrive, jump, wave (action and wander), reply blip (user turns), brain
  going offline (`syncBrainState`). `heard` also ignores 0.8 s after its own voice or an
  effect (`st.spokeAt`, `SELF_TAIL`). `isSpeaking()` already covered every engine (S13).
- `sprite.js`: `lensGlow` (0..1) mixes the current health colour toward its highlight.
- `voices.js`: `robot` 0.3, `sfx` false, `sfxVolume` 0.5 (clamped). `main.js`: tray
  "Sound effects" checkbox (saves `voice.json`); `voice:save` keeps the tray's `sfx`.
- Voice window: Robot character slider (disabled with a note for system voices), Preview
  goes through the same chain, Sound effects volume with Play (all five). README rows.

## How I checked it

- `npm test`: 196/196 (new `test/audiofx.test.js`; voices updated).
- App (throwaway profile with Kokoro, CDP): Kokoro reply plays through the chain; mouth
  opens on words and stays shut in gaps between sentences (RMS 0.03-0.17), glow takes all
  4 steps; robot 0% and 70% play at similar loudness; effects play with Listen off and are
  blocked with it on; mic tail closed right after an effect, open 1.5 s later; system voice
  path uses the typing mouth, no glow; voice window: slider disabled for system, Preview at
  70%, Save keeps `sfx`; a real typed turn with qwen3:8b: blip, then the spoken reply.
- Not checked: how it sounds (all of it is by ear); a real mic hearing its own voice;
  the tray checkbox click itself (code is one line).

## Decisions I made

- Effects never play while Listen is on (we can't tell when the user is talking). S15's
  one-shot listen can pass `userSpeaking` to `effectAllowed`.
- Effects skip the robot chain and the analyser, so they don't move the mouth.
- Robot amounts are first guesses (values in `robotParams`); not tuned with cmc yet.

## Found along the way

- With a per-sentence fallback to the system voice, the mouth uses typing for that sentence only.

## For cmc

- Voice settings > Kokoro: Preview at Robot character 0%, 30% and 70%. What sounds right?
  Tell me the number and I'll make it the default.
- Watch the lens while Kokoro talks; turn Listen on and check it doesn't answer itself.
- Tray > Sound effects on, then Show controls: jump (Space) and watch it wave. Too loud?
