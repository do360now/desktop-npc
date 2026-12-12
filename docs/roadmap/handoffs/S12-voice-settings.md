# Handoff: S12 Voice settings (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** roadmap @ f792b03 S12: voice settings (language, voice, speed, pitch, volume, preview)

## What I did

- `src/core/voices.js` (UMD, `NpcVoices`): `DEFAULTS` (voiceURI '', lang '', rate/pitch/
  volume 1.0), `normalize()` (clamps: speed 0.7-1.4, pitch 0.6-1.4, volume 0-1),
  `pickVoice(voices, cfg, systemLang)`, `languageName`, `languagesOf`, `languageLine`,
  `sampleFor` (en, es, de, fr, pt, nl; English fallback).
- Automatic pick: saved voiceURI if installed; else voices in `lang` (or system
  language): Mark (English only, `FAVOURITE`), then `voice.default`, then exact region;
  else English, male-sounding first; else the system default.
- `src/main.js`: `voiceCfg` in `userData/voice.json` (`loadVoiceCfg`, `saveVoiceCfg`),
  sent with `prefs` (plus `systemLang`); tray "Voice settings..." → `openVoice()`; IPC
  `voice:get`, `voice:save`. `src/preload.js`: `voiceGet`, `voiceSave`.
- `src/renderer/voice.html|js`: Language, Voice, Speed, Pitch, Volume, Preview, Save,
  Reset to defaults (saves at once), and the note about installed voices / no Edge Natural.
- `src/renderer/npc.js`: `pickVoice()` and `speakAloud` use `voiceCfg`; S03 untouched.
- `src/brain.js`: `setLanguage(line)`; a `[language: Speak to the user in X.]` line after
  the note. `PROMPT_VERSION` 5; fixture `say-in-spanish.json`. README tray row.

## How I checked it

- `npm test`: 163/163 (new `test/voices.test.js`, two brain tests).
- In the app (throwaway profile, qwen3:8b, CDP): window lists David/Mark/Zira, screenshot
  OK; Save writes voice.json and the overlay picks it up at once; restart keeps it.
  Spanish → "¡Hola! Mi nombre es Ai-01..."; Reset → next answer in English.
- cmc by ear: auditioned David, Mark, Zira at pitch 1.0; chose **Mark**. First word of a
  spoken reply clear, "sounds good".
- Not checked: a non-English *voice* (only English voices installed here; Spanish was
  read by Mark); the tray item by eye (window opened from the main process directly).

## Decisions I made

- "Automatic" language = the system language (`app.getPreferredSystemLanguages()[0]`),
  for both the voice and the model's language line, so they agree.
- English gets no line, except while the history still holds another language's line:
  then `[language: Speak to the user in English.]` (else the model kept speaking Spanish).
- A saved language with no voice installed stays in the picker as "(no voice installed)".

## Found along the way

- With a language but no voice for it, an English voice reads the foreign text. S13's
  engines could fix this; the window could also warn.

## For cmc

- Tray > Voice settings... once by eye. If you install a language pack (e.g. Spanish),
  pick it and check Ai-01 speaks and answers in it.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S13 only: docs/roadmap/sessions/S13-voice-engines.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
