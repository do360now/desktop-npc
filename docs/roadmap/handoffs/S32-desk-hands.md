# Handoff: S32 Desk hands: list a folder, bring an app forward (1 of 1)

- **Date:** 2026-12-18
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done in code, tests and a driven try-it on Windows; cmc's checks by hand are below
- **Stopped because:** done
- **Branch and last commit:** roadmap @ `7438d77` S32: the bring-forward answer says a second window may have opened (the feature is `fcae8a0`). Not pushed.

## What I did

- `src/core/desk.js`: `listAsks`, `frontAsks`, `matchList`, `matchFront`, `refuseList`, `refuseFront`, `listNames`, `listText`, `list`; `answer(text, 'front')`. `asks` and what `match` accepts are unchanged.
- `src/main.js`: `desk:list`, `desk:front`; a front offer's yes is `desk:open`. `src/core/chips.js`: `Bring`.
- `src/renderer/npc.js`: `proposeDesk` (was `proposeOpen`), `showList`, offer kind `front`.
- `src/brain.js`: prompt v16. `src/core/sayguard.js`, `src/reply.js`: `claimsList`, `claimsFront`; such a reply is replaced by a fixed line. "I opened it" was already caught; "I listed it" was not.
- README, CHANGELOG, the Desk window's text.

## How I checked it

- `npm test`: 728/728 on Windows 11.
- Try-it, with cmc's yes: this branch, throwaway profile, a stand-in brain, four desk entries (S26's three kinds, plus VS Code), no sound. A script typed the sentences; cmc did not watch. I read the results and two screenshots.

| Step | Result |
| --- | --- |
| 1 list | pass: 30 names "and 4 more" in under 0.1 s, the brain not asked, no dot name |
| 2 unticked | pass: it went to the brain, whose made-up list was replaced by the fixed line |
| 3 bring | the offer and Bring work, but see below: **a second window each time** |
| 4 "yes" at a post offer | pass, with a post offer put on screen by the script, not a real Hub's: nothing opened |
| 5 hub message | the calls refuse the kind `hub`; not run with a real Hub message |

- **What `shell.openPath` did:** Notepad (`C:\Windows\notepad.exe`, the Windows 11 one): not running, one window; running, a second window. VS Code (`Code.exe`, single-instance, already open): a new window, both times. The new window was in front each time. Neither app's existing window was raised.
- Not checked: the microphone, the spoken lines by ear, a real model, a Mac, Linux, a folder with thousands of files.

## Decisions I made

- File names are never read aloud: a cloud voice would send them away. The voice says "Here's what's in Projects."
- A ticked name of the wrong kind gets a fixed sentence from the app; an unticked name goes to the brain, as with open.
- Past 30 names the bubble adds "and 4 more"; a name over 40 characters is cut there.
- After Bring it says "Opened Notepad. If it was already running, this may be a second window."
- A desk entry can no longer be called "bring it" (it answers an offer); one with that name is dropped on load, as "open it" is.

## Found along the way

- The open path is the wrong tool for raising a running window, for both apps tried. The design says a real foreground helper waits for this note: that is now a decision for the room.
- S31's "Click it for me" gap (the guard covers only the turn with the picture) is still open, and matters before S33.

## For cmc

1. From the branch: tick a folder and an app under Desk, then "what's in <folder>" and "bring <app> to the front", typed and, if you can, said aloud.
2. Is a second window acceptable for "bring", or do you want a real "raise the window" helper?
3. One Notepad window may be left from my test; close it if it isn't yours.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. No session is free to start: S33, S35 and S36 are blocked. S30, S31, S32 and S34 wait
   for cmc's checks (STATUS, "Waiting on cmc"). Ask cmc what they found and fix that;
   release only on cmc's word. Do not start S33 without cmc's own yes to it.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
