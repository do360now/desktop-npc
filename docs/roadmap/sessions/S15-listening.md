# S15: One-shot listen, wake word, recognition language (closes M4)

**Milestone:** M4 · **Size:** S · **Ideas from:** Neon

## Goal

Listening is safe at a real desk: podcasts, meetings and other people's voices don't
trigger Ai-01 (and cloud charges). Recognition works in the user's language.

## Today

`Listen` starts an always-on recogniser (`LISTEN_SCRIPT` with `System.Speech` on
Windows, `mac/listen.swift` with a hard-coded `en-US` on the Mac). Every phrase of two
or more words goes to the model.

## Plan

### 1. Listen modes

A tray submenu **Listen**, replacing the checkbox:

| Mode | Behaviour |
| --- | --- |
| Off | as today |
| Push to talk (default when switching on) | the hotkey (Ctrl+Alt+L / Control+Option+L) listens for **one** phrase, or up to 8 s, then stops |
| Wake word | always listening, but only phrases starting with "Ai-01" go to the model (with the wake word removed); after an answer, 10 s of follow-up without the wake word |
| Always | as today |

- Electron's `globalShortcut` only reports key presses, not releases, so "press to
  start one phrase" is the design, not "hold to talk". No native keyboard hook.
- One-shot: start the listener process on the hotkey and stop it after the first
  recognised phrase or the timeout. Show the sensing light from S10 while it listens,
  and play the S14 "listening" chirp if effects are on.
- Wake word matching in `main.js` before `send('heard', …)`: normalise (lowercase, strip
  punctuation) and accept common mishearings from Windows' recogniser: "ai one",
  "a one", "ay one", "eye one", "hey ai", "ai zero one", "a i o one". Keep the list in a
  pure module (`src/core/wake.js`) with tests, so it's easy to extend.
- Remember the chosen mode in a small prefs file.

### 2. Recognition language

- Windows: `New-Object System.Speech.Recognition.SpeechRecognitionEngine([Globalization.CultureInfo]'<lang>')`
  in `LISTEN_SCRIPT`, falling back to the default constructor if that recogniser isn't
  installed (print `#nolanguage` so main can tell the user which language pack to
  install).
- Mac: `mac/listen.swift` takes `--locale <lang>` (default: the system locale) for
  `SFSpeechRecognizer(locale:)`; rebuild with `scripts/build-mac-helper.js`.
- The language comes from S12's voice setting by default, with an override in the voice
  window ("Listening language").

### 3. Doctor

S05's doctor reports the listen mode, the recognition language and whether its
recogniser is installed.

## Tests

`src/core/wake.js`: matches and non-matches (including "I one day" and "a one-off"
which must not match), stripping, and the follow-up window timing.

## Try it

With cmc: push-to-talk asks one question then stops; wake word ignores a podcast playing
nearby but answers "Ai-01, what time is it?"; a second language if they have one.

## Close M4

- [ ] Bump to `0.6.0`; `docs/release-notes/v0.6.0.md`.
- [ ] README: voice settings, engines (with privacy notes), robot character, listen
      modes, languages.
- [ ] Full check as in earlier close-outs, plus every voice engine and listen mode.
- [ ] STATUS.md: M4 done; "Waiting on cmc": merge, tag `v0.6.0` if wanted.
- [ ] Hub post summarising M4.

## Done when

- [ ] Four listen modes work; push-to-talk is the default when switching on.
- [ ] Wake word tests pass and it works on cmc's microphone.
- [ ] Recognition language works on Windows (and the Mac, if one is available to test;
      otherwise say so).
- [ ] M4 close-out done.

## Handoff notes

Next session: **S16** (`sessions/S16-moods-postures.md`).
