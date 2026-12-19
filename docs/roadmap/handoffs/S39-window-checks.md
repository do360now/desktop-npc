# Handoff for S39: Each window may use only its own commands

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code)
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** `roadmap` @ `5237373` S39: each window may use only its own commands

## What I did

- `src/core/ipcguard.js`: the table of which window may use which command, and the guard.
- `src/main.js`: all 91 commands are registered through it (`ipc.handle`, `ipc.on`). The
  handlers themselves are unchanged.
- `test/ipcguard.test.js`: 7 tests. One compares the table with what each page calls; one
  fails if `main.js` uses `ipcMain` directly.

## How I checked it

- `npm test`: 761/761 pass (7 new).
- Tried in the app on Windows, driven by a script in a throwaway profile with an
  unreachable brain: all 13 windows opened and got their data, with no refusal and no page
  error; Memory closed and reopened still worked.
- Five calls from a wrong window (list reminders, read and clear memory, read the
  clipboard, load hub rooms from another address): all refused, and nothing connected to that
  address. The same script on the code before S39: all five answered, and the app connected.
  My listener hung up before the token would be sent, so a token leaving was not seen.
- `npm start` launched and quit cleanly in self-test mode.
- Not checked: every button by hand, a real hub, a real model, macOS, Linux.

## Decisions I made

- A refused call throws "Not available in this window." and logs the channel only.
- The older checks inside the Desk, Mail, Contacts and overlay handlers stay, as a second
  check. They can go in a later tidy-up.
- **Adding a command:** list it in `ipcguard.js`, or the app stops at start with a clear error.

## Found along the way

- The Hub and Brain windows themselves still send the saved token or key to whatever address
  is typed there when you press Load rooms or Test. Asking for the key again when the address
  changes would close that.
- `safeStorage.encryptString` and `decryptString` are deprecated in Electron 45 too, not only
  `isEncryptionAvailable` (S38). They hold the keys, so this needs its own session.
- CHANGELOG has no entry yet for S38 or S39; the version commit adds them.

## For cmc

- Choose what comes next. S38 and S39 are local and unreleased. S35 needs xAI's terms; S36
  needs Google's written permission.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. S38 and S39 are done locally on roadmap, unreleased. S35 and S36 are blocked. Ask cmc
   what comes next: a release with S38 and S39, one of the findings in the S39 handoff,
   the xAI terms for S35, or something new. For a new session, write its plan in
   docs/roadmap/sessions/ first. Follow rule 6.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
