# Handoff for S42: Remove a saved hub token, and keep keys that can't be read

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code)
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** `roadmap` @ `131c084` S42: Remove saved token in Hub settings

## What I did

- Hub settings: **Remove saved token**, shown only while one is saved (`src/renderer/hub.html`,
  `hub.js`). It uses a new command, `hub:forget` (`src/main.js`, `src/preload.js`), which only
  the Hub window may call (`src/core/ipcguard.js`).
- `src/core/vault.js`: a file that couldn't be read since Ai-01 started is copied to
  `<file>.unreadable-<time>` before a save replaces it. No copy, no save.
- The Hub window shows "as <address>" only while connected. Before, it also did after a disconnect.
- 3 new tests in `test/vault.test.js`. README has both behaviours.

## How I checked it

- `npm test`: 779/779.
- A script drove the real app on Windows in a throwaway profile, with a fake hub and dummy
  secrets. An unreadable `keys.bin` was copied before the first save, and not again at the second.
  The button deleted the token and closed the connection, with no reconnect scheduled; another key
  and unsaved typing stayed. After a restart the token was still gone, and typing a new one
  connected again. The Brain window was refused the command. I looked at pictures of the window
  before and after.
- `npm start` launched and quit cleanly in self-test mode, before the one-line "as <address>" fix;
  the scripted runs after it also started and quit cleanly.
- Not checked: cmc's real profile and hub, a removal that fails, the packaged app, macOS, Linux.

## Decisions I made

- Removing the token leaves "Listen to the hub" ticked and the state at "not set up": typing a
  token and saving starts it again. To save other changes without a token, untick Listen first.
- Removing the token doesn't ask "are you sure", like the other Remove buttons.

## Found along the way

- Nothing in a window says a secrets file couldn't be read; only the log does. The copies are
  never read back or deleted by Ai-01.
- The "Saved token removed" line is at the bottom of the Hub window, below the fold at its
  default size. The button disappearing is what you see first.
- Still open from S41: Linux without a keyring. CHANGELOG has no entries for S41 and S42; the
  version commit adds them.

## For cmc

- Try the button if you like: run the branch in a test profile (`AI01_PROFILE=<a folder>`,
  `npm start`), tray > Hub > Hub settings...
- Choose what comes next: a release with S41 and S42 (0.16.2), the xAI terms for S35, or
  something new. Both are local and not pushed.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. S41 and S42 are done locally on roadmap, unreleased. S35 and S36 are blocked. Ask cmc what
   comes next: a release with S41 and S42 (0.16.2), the xAI terms for S35, or something new.
   For a new session, write its plan in docs/roadmap/sessions/ first. Follow rule 6.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
