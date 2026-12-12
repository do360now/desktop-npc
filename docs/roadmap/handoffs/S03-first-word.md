# Handoff: S03 Clipped first word (1, blocked)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), owner
- **State:** blocked
- **Stopped because:** blocked on cmc's timed listening runs (cases A and B)
- **Branch and last commit:** roadmap @ 2b61701 Log speech timings behind AI01_DEBUG_SPEECH (S03 measurement)

## What I did

- Measurement build, no behaviour change. `src/renderer/npc.js`: `slog()` logs
  `[speech]` JSON lines (`t` ms, `what`) when `localStorage.ai01DebugSpeech === '1'` or
  `prefs.debugSpeech`. Events: `cancel` (speaking/pending at that moment), `speak`
  (head of text, `silence` ms since the last `onend`, voice count, voice name),
  `onstart` (`latency` from speak), `onend`, `onerror`, `hide`. `lastSpeechEnd` tracks
  the end of the last sentence.
- `src/main.js`: `DEBUG_SPEECH` from `AI01_DEBUG_SPEECH=1`, sent in `prefs`; when on,
  the overlay's `[speech]` console lines are printed to the main console.

## How I checked it

- `npm test`: 56/56 pass.
- One logged run (`AI01_DEBUG_SPEECH=1 npx electron . > log`), only lines Ai-01 said
  on its own:
  - greeting at t=2.7 s: `voices: 0, voice: null`, onstart latency 196 ms.
  - two later lines (silence 10 s and 62 s): voice David, latency ~20 ms.
  - every `cancel` ran with `speaking: false, pending: false`.
- cmc reports, from experience (not timed on this build): A and B both clip on
  speakers, Bluetooth and USB headset.
- Not checked: no timed A/B run was logged; the copy closed at 10:41 without one.

## What the evidence says so far

- Suspect 3 confirmed: the first sentence is picked before voices load (default voice).
- Suspect 1 unlikely: cancel never interrupts a playing sentence in these runs.
- B clipping on every device points to the start of each new audio stream being lost
  (Windows SAPI opens a stream per utterance), not only a device sleeping after long
  silence. A timed run should show `silence` for B in the low seconds.

## Left to do in this session

1. With cmc: launch the logging build, run A (2 min silence, Alive off, type) and B
   (type two quickly) on speakers and Bluetooth; save the log; write results here.
2. Fix per plan: voices ready (wait for `voiceschanged`, 1 s timeout); cancel only when
   speaking/pending, ~150 ms timer cancelled by newer `say()`/`hideBubble()`; one page
   `AudioContext`, resume + short silent buffer before speaking. If B still clips,
   try waking before every sentence after a short gap (e.g. > 1-2 s), not only > 20 s,
   or a zero-gain loop while active (note power cost); bubble starts on `onstart`
   (800 ms fallback, immediate when speech is off); `isSpeaking()` helper for `heard`
   and `quiet()`.
3. Re-run A and B with cmc; check mute and dismiss mid-sentence stop at once.

## Decisions I made

- Logging stays in the code behind the switch, for S13-S14 to reuse.

## Found along the way

- `AI01_SELFTEST`'s `console-message` handler in `src/main.js` uses the deprecated
  Electron signature `(e, level, message)`; Electron 45 passes details on the event.

## For cmc

- Set aside ~10 minutes to listen with speakers and Bluetooth when S03 resumes.
- Start it with: `$env:AI01_DEBUG_SPEECH='1'; npx electron .` and keep the console
  output, or let the session launch it.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S03 only: docs/roadmap/sessions/S03-first-word.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
