# Handoff: S15 One-shot listen, wake word, recognition language (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done (cmc's microphone checks pending); M4 closed with v0.6.0 on `roadmap`
- **Stopped because:** done
- **Branch and last commit:** roadmap @ ca4028a S15: listen modes (push to talk, wake word, always), listening language; M4 close-out v0.6.0

## What I did

- `src/core/wake.js` (UMD `NpcWake`): `match` (wake word plus Windows mishearings, cut at
  word boundaries; "a one-off" and "I one day" don't match), `filter(text, { mode, now,
  followUntil })` → `{ send } | { wake } | { drop }`, `FOLLOW_UP_MS` 10 s, `PTT_MS` 8 s.
- `main.js`: `listenMode` ('off' at every start) and `listenLast` in `listen.json`
  (push to talk the first time). Tray > Listen submenu (radio). `listenHotkey()`: in push
  to talk it listens for one phrase (8 s after `#ready`; press again to stop early), sends
  `stop-talking` (barge in) and a `cue` (chirp) at `#ready`; in wake/always it switches off;
  from off it switches on in `listenLast`. `onPhrase()` runs `Wake.filter`. `npc:replied`
  (sent by the overlay when a reply to the user finishes) opens the follow-up window.
  `RECOGNIZER_PS(lang)` picks the installed recogniser (exact tag, then base language),
  else prints `#nolanguage` and uses the default. Same snippet in the doctor probe, which
  also lists installed recognisers (`voice:recognizers`).
- `voices.js`: `listenLang` and `listenLanguage(cfg, systemLang)`. Voice window: Listening
  language select with a note when Windows has no recogniser for it.
- `doctor.js`: speech check shows listen mode and language; warns when its recogniser is missing.
- `audiofx.js`: `listen` effect; `effectAllowed({ cue })` lets only that cue play on an open mic.
- `mac/listen.swift`: `--locale <tag>` (default system locale), `#nolanguage` fallback.
- M4 close-out: version 0.6.0, `docs/release-notes/v0.6.0.md`, README (modes, language, privacy).

## How I checked it

- `npm test`: 206/206 (new `test/wake.test.js`; voices, audiofx and doctor tests extended).
- App (throwaway profile; main driven through the inspector, hotkey through SendKeys):
  push to talk: light on, chirp at `#ready` (+0.35 s), mic closed after 8.0 s with no
  phrase; second press stops early. Always and wake start the listener; wake drops "and
  the weather today is sunny", sends "Ai-01, what time is it?" as "what time is it?",
  "Ai-01" alone says "Yes?", a follow-up without the name goes through; `replied` opens
  10 s. Hotkey from wake: off, then back to wake. Starts Off with `last` remembered;
  dismiss closes the mic. de-DE: one note saying it isn't installed, listens in en-US;
  doctor warns; voice window marks it. Self-test launch OK.
- Not checked: real speech on cmc's mic (wake word through the recogniser, a podcast
  nearby); a second installed language (this PC has en-US only); the Mac helper (not
  built, no Mac); the tray clicks themselves (same functions as the checks above).

## Decisions I made

- The mode is never restored at start (mic promise); only which mode switching on picks.
- The hotkey from Off uses the last mode, so after choosing Wake word it turns wake on.
- Push to talk accepts one-word phrases; always and follow-ups need two or more words.
- The missing-language note replaces "I'm listening." (two notes in a row hid the first);
  push to talk skips it (voice window and doctor show it).

## Found along the way

- Windows' dictation may write "AI01" as one word; not matched yet (add to `wake.js` if seen).
- Stopping the background `npx electron` task leaves electron.exe running; kill it by PID.

## For cmc

- Tray > Listen > Push to talk, Ctrl+Alt+L, ask a question: one answer, then the light goes
  off. With Sound effects on, do you hear the chirp?
- Wake word: play a podcast nearby for a minute (should stay quiet), then "Ai-01, what time
  is it?" and a follow-up without the name. If it misses your "Ai-01", tell me how the
  recogniser wrote it (run with `AI01_DEBUG_SPEECH=1`: `[heard]` lines in the terminal).
- A second language if you have one (Windows speech pack + Voice settings > Listening language).
- M4: merge `roadmap` into `main` and, if you want, tag `v0.6.0`.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S16 only: docs/roadmap/sessions/S16-moods-postures.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
