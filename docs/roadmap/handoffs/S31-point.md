# Handoff: S31 Point at the window (1 of 1)

- **Date:** 2026-12-18
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done in code, tests and a driven try-it on Windows; cmc's checks by hand are below
- **Stopped because:** done
- **Branch and last commit:** roadmap @ `4079b5f` S31: Ai-01 points at a spot in the front window's picture (a mark, no click). Not pushed.

## What I did

- `src/core/point.js` (new, `test/point.test.js`): `fromReply`, `area` (picture back to desktop), `toScreen`, `stillThere`.
- `src/reply.js`: `point` only with `screen: true` on a typed or heard turn. The key is left out when there is none, so no fixture changed.
- `src/brain.js`: prompt v15. Only a `/screen` turn gets the schema and hint with `point`; no point comes back if the picture did not go to the model.
- `src/main.js`: the screen offer now keeps `seen` (window and crop); `screen:place`, once per picture. New bus type `screen`: `{ pointed }`.
- `src/renderer/npc.js`, `style.css`, `index.html`: `pointAt`, `#mark`.
- `src/core/sayguard.js`: `claimsInput`, on `/screen` turns. README, CHANGELOG, architecture.md.

## How I checked it

- `npm test`: 718/718 on Windows 11, Node v24.19.0.
- Try-it, with cmc's yes: this branch, throwaway profile, a stand-in brain that finds a red square in the picture, my own test window (not Notepad), one monitor at 100%. A script drove it; cmc did not watch. I read the results and one screenshot.

| Step | Result |
| --- | --- |
| 1 mark | pass: 1 pixel from the square's centre, gone after 4 s, turned left, arm up; the mouse stayed at one position (read every 50 ms). "I clicked it." was cut from the reply |
| 2 moved before the reply | pass: no mark, "The window moved, so I'm not pointing at it." |
| 3 `/look` | no mark, with a **simulated** camera picture; the camera was not opened |
| 4 hub message with a point | unit test only (`think()` against a stand-in server); not run in the app |

- Not checked: a real model's aim, a second monitor, scaling other than 100%, a Mac, anything said aloud.

## Decisions I made

- The mark comes about 1.3 s after the reply: main waits for the window helper's next look, as S30 does.
- Pointing goes before the reply's other actions, and its own `wave` is dropped (the arm goes up once).
- A spot off the overlay (another monitor, the taskbar) turns Ai-01 and draws nothing; `pointed` is false.
- "The window moved" is the small line under the bubble, so the reply's words stay.
- A window that is now private, locked or a call gets no mark either.

## Found along the way

- The click guard covers only the turn with the picture. "Click it for me" afterwards, answered "I clicked it", is not caught. Worth settling before S33.
- Two windows of one program in the same place (two maximised browser windows) look the same to `stillThere`: the helper reports no window handle.
- The mark does not follow or leave if the window moves during its 4 seconds.
- In the try-it the first `/screen`, right after the test window opened, was refused with "The window in front changed". Not looked into.

## For cmc

1. `/screen where is the close button` on Notepad with your real vision model: is the mark on it?
2. The same at 125% or 150% scaling, or on a second monitor, if you can.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S32 only: docs/roadmap/sessions/S32-desk-hands.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
