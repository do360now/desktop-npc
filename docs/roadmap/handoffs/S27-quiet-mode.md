# Handoff: S27 Quiet mode: the mode (1 of 1)

- **Date:** 2026-12-14
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine)
- **State:** done in code and tests; the tray menu by hand and the microphone are cmc's
- **Stopped because:** done
- **Branch and last commit:** roadmap @ b8bbf0a S27: quiet mode (plan: b658f18)

## What I did

- `src/core/quiet.js` (new): `create`, `start`/`stop`/`check`/`state`/`nextAt`,
  `CHOICES` [30, 60, null], load rules (past, corrupt, over 24 h ahead: off); `label`,
  `started`, `ended`; `listenArgs` (Always as Wake word, no follow-up window).
- `awaylist.js` `route({ quiet })`; `hubpolicy.js` gate `clear()`; `bus.js` comment.
- `main.js`: `quiet.json`, `setQuiet`, `quietChanged`, `checkQuiet` (timer, every
  `applyPresence` incl. the 30 s poll, before `onHubMessage` routes), `quietMenu` in the
  tray, the tooltip, `quiet` in the `state` event, `onPhrase` through `listenArgs`,
  `pumpHub` and `tellReturn` blocked while quiet, `quietListed` (not `awayCaught`),
  the start-up line. `preload.js`: the `quiet` channel.
- `npc.js`: `st.quiet`, `onQuiet`, `quietLine`; tick gate, `sfx` (chirp kept), `say`
  and the offer's spoken question, `endReminder`, `hubFree`, `deliverHub` (an
  interrupted notice is not re-queued while quiet), `onPresence` (no `[back]`).
- README (tray table), CHANGELOG (Unreleased), tests: `quiet.test.js`, route, gate.

## How I checked it

- `npm test`: 414 pass on Windows (406 before). Linux: not run.
- In the app, on cmc's yes in my session: branch, throwaway profile (deleted), mock
  brain, audio muted, test room `ai-01-s27-quiet-2026-12-14`; driven by me through the
  debugging ports and main's scope, read from the bus, the overlay state and the logs,
  not watched by a person. Try-it 1 to 12: all pass. 6 and 11 with presence changes fed
  to `applyPresence` (6: lock-shaped changes; 11: `presence.suspend()`/`resume()`, as
  the idle poll undoes a fake lock); 9 and 11 with the end loaded 15-20 s ahead through
  `Quiet.create({ saved })`; 5 with `setReminder` (the mock brain sets none); 12 with
  `onPhrase` and `listenMode` set, the microphone never opened.
- **Not checked:** the tray menu and tooltip by hand; the microphone; the reminder's
  Windows notification; the seated pose by eye; Linux.

## Decisions I made

- Starting quiet while quiet changes the length; `quietListed` counts from the first start.
- A start or end line while a reminder or an offer is in the bubble goes to the note
  line instead, so the offer the user is answering stays.
- A bare "Ai-01" heard while quiet gets "I'm being quiet: say my name and the question
  together." instead of "Yes?" (there is no follow-up window).
- `tellReturn` treats quiet as blocked (like full screen): the tray count is the sign.

## Found along the way

- With Speak aloud on, a "yes" said while Ai-01 still speaks its question is dropped by
  the self-hearing guard (seen in the S26 run, #7652); a person may need to repeat it.

## For cmc

1. From the branch in a test profile: tray > Quiet > For 30 minutes; look at the seated
   pose, the menu line and the tooltip; Wake up. With a microphone: Listen on Always,
   quiet on, talk without "Ai-01" (no answer), then "Ai-01, what time is it?".
2. Push `roadmap` (`b658f18`, `b8bbf0a` and this handoff): on your word.
3. S28's open point for you: #7647 point 13.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S28 only: docs/roadmap/sessions/S28-quiet-words.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
