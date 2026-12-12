# S12: Voice settings

**Milestone:** M4 Voice · **Size:** S · **Ideas from:** Neon (voice, language, volume),
Fable (picker, pitch back to 1.0), gpt-6.1-sol (audition voices at their natural pitch
first). Asked for by cmc: "a little less robotic".

## Goal

The user can pick Ai-01's voice, language, speed, pitch and volume, and hear a preview.
The default sounds less robotic than today's pitch 0.8.

## Today

`pickVoice()` in `src/renderer/npc.js` keeps only English voices and prefers
David/Mark/Guy/Daniel/Alex/Fred; `speakAloud()` fixes `rate = 1.05`, `pitch = 0.8`.
In Electron on Windows, `getVoices()` lists the installed SAPI voices (David, Zira,
Mark and any language packs); the Edge "Natural" online voices aren't available. Say so
in the settings window so nobody hunts for them; S13 adds natural voices.

## Plan

### 1. Settings storage

- `voiceCfg = { voiceURI: '', lang: '', rate: 1.0, pitch: 1.0, volume: 1.0 }`, saved in
  `userData/voice.json` by `main.js` (same pattern as `brain.json`) and sent to the
  overlay with `prefs`. Empty `voiceURI` means "pick automatically".
- Automatic choice: a voice whose language matches `lang`, or the system language
  (`navigator.language`), preferring the system default voice (`voice.default`);
  English male-sounding voices as today only if nothing else matches.
- **The new default pitch is 1.0 and rate 1.0.** Before settling, audition the installed
  voices at natural pitch with cmc and pick the best default together; record it.

### 2. Voice window

Tray: "Voice settings..." opens `src/renderer/voice.html` (+ `voice.js`, the same
preload pattern as Brain settings). It's a renderer, so it can list
`speechSynthesis.getVoices()` itself (wait for `voiceschanged`):

- Language (from the voices available), Voice (filtered by language), Speed (0.7-1.4),
  Pitch (0.6-1.4), Volume (0-100%).
- **Preview**: speaks a sample sentence in the chosen language. Ship a few short
  samples (English, Spanish, German, French, Portuguese, Dutch); fall back to English.
- **Save** and **Reset to defaults**.
- A note: "More natural voices are coming: see Voice engine" (until S13 lands, keep it
  vague or omit).

### 3. Language for the model

When `lang` isn't English, add one line to the bracketed note (or the system prompt):
"Speak to the user in <language>." Bump `PROMPT_VERSION` and add a fixture. Listening's
language is S15.

### 4. Use it

`speakAloud()` uses `voiceCfg`; keep S03's first-word handling intact.

## Tests

The automatic voice choice as a pure function (`src/core/voices.js`, UMD) given a fake
voice list: matching language, system default, fallback, a saved `voiceURI` that no
longer exists.

## Try it

With cmc: open Voice settings, audition voices, pick one, save, talk to Ai-01. Change
language to one with an installed voice and check Ai-01 answers in it.

## Done when

- [ ] Voice window works; settings persist across restarts.
- [ ] Default is pitch 1.0 and the voice cmc chose; the first word still isn't clipped.
- [ ] Non-English language makes Ai-01 answer in that language.
- [ ] README: "Voice settings" in the tray table.

## Handoff notes

Next session: **S13** (`sessions/S13-voice-engines.md`).
