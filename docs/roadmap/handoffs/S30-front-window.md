# Handoff: S30 Look at the front window (1 of 1)

- **Date:** 2026-12-18
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done in code, tests and a driven try-it on Windows; cmc's checks by hand are below
- **Stopped because:** done
- **Branch and last commit:** roadmap @ `99c5001` S30: the picture is the visible window, without the resize border (the feature is `169a12f`). Not pushed.

## What I did

- `src/core/screen.js` (new, `test/screen.test.js`): `asks`, `allow`, `crop`, `preview` (the order of the checks around the one capture), the confirm (ids `s1`...), `refuseSend`.
- `src/main.js`: tray **See the screen** (`seeScreen` in `screens.json`, off), `captureWindow`, `screen:preview` / `screen:send` / `screen:cancel`.
- `src/renderer/npc.js`: `proposeScreen`, `showScreenOffer`, `answerScreen`. `Desk.answer(text, 'screen')` takes "send it"; chip `shot`.
- `src/windows.js`, `winctx.js`: the helper also reports `frame`, the visible part of the window. `GetWindowRect` counts an invisible border, and the first try-it picture had strips of the window behind in it.
- Prompt v14, one doctor line, README, CHANGELOG. The page's CSP allows `data:` images.

## How I checked it

- `npm test`: 692/692 on Windows 11, Node v24.19.0.
- Try-it, with cmc's yes: this branch, a throwaway profile, a stand-in brain, a test window. A script drove the overlay with real key events and I read the results: 21/21. cmc did not watch it.

| Step | Result |
| --- | --- |
| 1 checkbox off | pass |
| 2 preview, Send, Esc | pass, with my test window, not Notepad; a stand-in brain answered, so no model has read a picture |
| 3 thirty seconds | pass |
| 4 private window, password manager | pass by window **title** on my test window; no real browser or password manager tried |
| 5 quiet | pass, also when quiet starts during the preview |
| 6 lock | pass with a **simulated** lock state; a real lock is untested |
| 7 "look at this" from a room | pass with a **simulated** notice in the overlay; no real post |

- **The robot is not in the picture: content protection was enough on Windows.** It is set on all of Ai-01's windows for the shot (about 0.2 s) and taken off again. A capture without it, moments later, did show the robot. Not needed there: hiding the overlay.
- Not checked: anything said aloud, the tray click by hand (the script called the menu item), a minimized window in the app (unit test only), two monitors, scaling other than 100%, a Mac.

## Decisions I made

- With the checkbox off, "look at this" stays an ordinary message; only `/screen` says it is off.
- After "look at this" a question needs a comma or a colon.
- After the shot, main waits 1.3 s for the helper's next look and drops the picture if the window changed. The preview takes about 2 s because of it.
- While a picture shows, "send it" and "yes" go to it before an open email card. "send the email" still goes to the card.
- The question aloud does not name the app: the voice may be a cloud one.
- Also refused: password and permission prompts, and a browser with no known title (always so on a Mac, where private windows can't be told apart).
- On a Mac the overlay is also made transparent for the shot, because recent versions ignore content protection. Written from knowledge, not tried.

## Found along the way

- **For S31:** its plan says S30 stored the crop rectangle for the offer. It does not: the confirm keeps the app and pid only. `captureWindow` has it (`cut`, with `info.monitorBounds`).
- The picture is a crop of the screen, so a notification or an always-on-top window over the app is in it. The README says so; the preview shows it.
- Private windows are known only by title. Whether Chrome's and Edge's window titles say so on Windows is not checked.
- If you minimize the front window, Windows brings the next one forward, and that one is offered.

## For cmc

1. Tick **See the screen** in the tray, open a private window in the browser you use, and type `/screen`: it must refuse. If it shows a picture, press Esc and tell the next session.
2. `/screen` with your real vision model: is the answer about that window, and is the text readable to it?
3. Say "look at this" with the microphone, then "send it". Lock and unlock once.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S31 only: docs/roadmap/sessions/S31-point.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
