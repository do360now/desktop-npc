# Handoff: S37 Bring a ticked app's open window forward (1 of 1)

- **Date:** 2026-12-18
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done in code, tests and a driven try-it on Windows
- **Stopped because:** done
- **Branch and last commit:** roadmap @ `34b4ac2` S37: ask a second time when Windows keeps the window back (the feature is `b2183a1`). Not pushed.

## What I did

- `src/windows.js`: `RAISE_SCRIPT`, `raiseWindow` -> `raised`, `blocked`, `none`, `error`.
- `src/core/desk.js`: `front`, `frontSaid`, `WHY.blocked`; `open` unchanged.
- `src/main.js`: a front offer's yes (`desk:open`) calls `Desk.front`. README, CHANGELOG.

## How I checked it

- `npm test`: 735/735 on Windows 11; one test runs the real script for a program that isn't running.
- Try-it, with cmc's yes: the app, throwaway profile, stand-in brain, volume 0, a script typing. Results read from window lists, not by eye.

| Step | Said | Windows |
| --- | --- | --- |
| Notepad closed | found no open window, opened it | 0 to 1 |
| VS Code open, behind | in front | 3 to 3 |
| Notepad open, behind | in front | 1 to 1 |
| Notepad minimised | in front | 1 to 1 |
| Notepad already in front | in front | 1 to 1 |

- First version (one attempt): VS Code was refused by Windows; Ai-01 said so and opened nothing. Helper alone, 12 alternating tries: one attempt 3 of 6, with the second attempt 6 of 6.
- From the yes to the answer: 1.4 to 1.8 s, mostly PowerShell starting.
- Not checked: a real spoken or clicked yes, an app running as administrator, a second monitor, another virtual desktop, a Mac.

## Decisions I made

- cmc said "let's proceed" after I recommended this session; I took that as the yes to S37, not to S33 or a release.
- The second attempt uses `AttachThreadInput` to get past Windows' focus protection. No key or click is sent, and it runs only after the user's yes to that app.
- A Store program counts by its file name (Windows 11 Notepad), every other program by its full path.
- Several windows: the one used last comes forward.

## Found along the way

- With the Snipping Tool running, it took the front back right after VS Code was raised: "Editor is in front" was true when checked, not a moment later.
- A window on another virtual desktop is not found, so the app is opened again. By design of the filter, not tried.
- S31's "Click it for me" gap is still open, and matters before S33.

## For cmc

1. "bring <app> to the front" with your own apps, by voice and by clicking Bring. This replaces the S32 check of "bring".
2. The S30, S31, S32 ("what's in <folder>") and S34 checks in STATUS are still open.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. No session is free to start: S33, S35 and S36 are blocked. S30, S31, S32, S34 and S37
   wait for cmc's checks (STATUS, "Waiting on cmc"). Ask cmc what they found and fix that;
   release only on cmc's word. Do not start S33 without cmc's own yes to it.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
