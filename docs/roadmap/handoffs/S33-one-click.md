# Handoff: S33 One click inside a ticked app (1 of 1)

- **Date:** 2026-12-18
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done in code, tests and a driven try-it on Windows; "seen by a person" is open until cmc says so
- **Stopped because:** done
- **Branch and last commit:** roadmap @ `0201947` S33: a window that moved away is said to have moved (the feature is `8ac6f13`). Not pushed, not released.

## What I did

- `src/core/click.js` (new): `allowClick` (every floor), `entryFor`, `sameWindow`, `answer`, the offer. `src/click.js` (new): `CLICK_SCRIPT`, `clickOnce`. Tests in `test/click.test.js`.
- `src/main.js`: tray checkbox Clicks (off), `clickGate`, `offerClick` (from `screen:place`), `click:go`, `click:cancel`. Bus type `click`: `{ ok }`.
- `src/renderer/npc.js`: the card (picture and mark). `src/core/point.js`: `wantsClick`, the question must start with "click".
- `src/windows.js`: the helper also reports the window handle, so two windows of one program in one place are told apart.
- `src/core/sayguard.js`, `src/reply.js`, `src/brain.js`: prompt v17. "I clicked it" is also cut on the turns after a picture (S31's gap), unless main recorded a click in the last 2 minutes.

## How a button cannot stay down

Move, down, up and move back are one `SendInput` call, so the helper cannot die between down and up. If Windows takes only the first two, an up is sent at once.

## How I checked it

- `npm test`: 752/752 on Windows 11.
- Try-it, with cmc's yes: the app, throwaway profiles, a stand-in brain, Notepad's Edit menu (this Notepad has no Format menu), one monitor at 100%. A script drove it; a mouse hook counted presses. The last full run: 19/19.

| Step | Result |
| --- | --- |
| 1 Clicks off | no card, says Clicks are off |
| 2 Click button, 5 times; "click it" typed, once | each time one down and one up on Edit, the menu opened, the pointer back on the same pixel |
| 2 "yes" | clicks nothing; the card stays, with a hint |
| 3 window moved; another window over the spot | refused, no press |
| 4 close corner | no card, the window stayed |
| 5 quiet | the card goes; the same ask is refused |
| 6 hub event, old id | **simulated** calls, not a real hub message: no picture, no card, no click |

- Not checked: a person's eyes, a real model's aim, "click it" said aloud, scaling other than 100%, a second monitor, swapped mouse buttons, an administrator app (Windows drops such clicks silently, so it refuses), the put-back in a game that traps the pointer.

## Decisions I made

- cmc gave the yes to S33 before doing the S30 to S32 checks. The plan asked for them first; that was cmc's call.
- A mouse button, Shift, Ctrl, Alt or Windows key held for half a second: refused.
- The corner floor is in DIPs, so it grows with scaling.
- The helper compares the program's full path; the check in `click.js` has its name only.

## Found along the way

- The approved design also rules out a secure field (a password box). The S33 plan's floors don't list it, and it is **not built**.
- The chips move about 27 px when the small note line comes or goes, for every offer. A press just then misses, and can go through to the window behind.
- `/screen click ...` takes two yeses (Send, then Click). Intended, but worth hearing from cmc.

## For cmc

1. Did you see the Edit menu open and the pointer return during the try-it?
2. With your real model: tick See the screen and Clicks, tick an app under Desk, then `/screen click the <menu>`. Look at the mark before you click. Try "click it" by voice.
3. Should password boxes be refused before this is released? I recommend yes.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. No session is free to start: S35 and S36 are blocked. S30 to S34 and S37 wait for
   cmc's checks (STATUS, "Waiting on cmc"). Ask cmc what they found and fix that, and ask
   whether S33 should refuse password boxes before a release. S33 is on roadmap, not
   pushed or released; release only on cmc's word.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
