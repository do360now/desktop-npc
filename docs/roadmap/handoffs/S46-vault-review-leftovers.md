# Handoff for S46: What the review of S45 left

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** `roadmap` @ `e2874f4` S46: what the review of S45 left. Not pushed, not released.

## What I did

- **A lock that is let go** but whose file Windows won't delete yet gets a marker file beside it
  (`keys.bin.free-...`), so the other process doesn't wait for it (`src/core/vault.js`).
- **A save that waits** looks for other claims before it makes its own, so waiting leaves no
  files. One timer deletes what is left, slowing down to one try every 10 s.
- **Lock files are deleted with `unlinkSync`**: a refused `rmSync` held up the whole app for about
  100 ms each time. Found while measuring.
- **`brain.json` and `voice.json`** go through a temporary file (`writeJson` in `src/store.js`, which
  `jsonStore` now uses too). If Windows refuses the swap, the file is written in place.

## How I checked it

- `npm test`: 807/807. Six of the eight new tests fail on S45's code; the other two check what
  already worked. One of those six only checks that `main.js` calls `writeJson`.
- Under Electron on Windows with real `safeStorage` and dummy secrets, another program holding
  every lock file open for 20 s:

  | | S45 | S46 |
  | --- | --- | --- |
  | a second process saves after the first | 21.4 s | 5 ms |
  | a save while the lock is really held | still waiting when cut off at 60 s | refused after 6.2 s |
  | lock files that save added | not measured | none |

- `writeJson` on a file held open so that Windows refuses the swap (EPERM): written, nothing left.
- `npm start` in self-test mode started and quit cleanly.
- Not checked: saving in the app's four settings windows (last driven in S45); a real scanner or a
  really full disk; the real `npm run doctor` beside the app (stand-in processes were used); the
  packaged app; macOS, Linux.

## Decisions I made

- A marker is a new file because a program that blocks deleting may block writing to the claim too.
  If the marker can't be made, the other process waits as before.
- One S45 test was changed: it had the lock taken before the save began, where a save now makes no
  claim. The other process now claims at the same moment instead.

## Found along the way

- `listen.json` and `screens.json` are still written in place.
- Deleting the mail password still uses `rmSync`: while its file is held open, each of up to 11
  tries may hold up the app for about 100 ms.
- The save handlers in `main.js` have no automated test (from the review).
- Still open from S43: the FND-004 test that timed out once, and the hub not connecting by itself
  when the keys become readable later in a run.
- CHANGELOG has no entry for S45 and S46; the version commit adds them.

## For cmc

1. Say yes or no to releasing 0.16.3 (S45 and S46).
2. From 0.16.2, if not done yet: install `dist\v0.16.2-faeac99\Ai-01-Setup-0.16.2.exe` and upload
   it to itch.io.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. S45 and S46 are done locally on roadmap, unreleased. cmc chose "S46, then 0.16.3": ask
   cmc for the yes to release 0.16.3, then do it the way 0.16.2 was done
   (docs/roadmap/handoffs/post-S44-0.16.2-release.md), with a fresh agent's review of S46
   (e2874f4) first. Follow rule 6.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
