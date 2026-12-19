# Handoff: the 0.16.3 release

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done
- **Stopped because:** done; cmc chooses the next session
- **Branch and last commit:** `main`, `roadmap` and tag `v0.16.3` at `8d0bf48`, pushed. This handoff and its STATUS change are on `roadmap` only, not pushed.

## What I did

- Had a fresh agent review S46 (`e2874f4`): no serious finding, three minor ones.
- Fixed two of them before the release (`8257e53`, `src/store.js`):
  - `jsonStore` (memory, reminders, contacts and more) had gained the fallback of writing in
    place, which could leave an empty file if that failed too. It saves as in 0.16.2 again.
  - `brain.json` and `voice.json` are saved also when another program holds their `.tmp` file. If
    writing in place fails, the `.tmp` is kept.
- Released S45 and S46 as 0.16.3 on cmc's yes, given in this session. Installer of record and
  checksum are in STATUS.

## How I checked it

- `npm test`: 810/810 on the version commit's files; the merge has the same files.
- The packaged app has version 0.16.3, stamp `8d0bf48`, clean; it started and quit cleanly in
  self-test mode, in a throwaway profile.
- The reviewer ran 4 processes with 2 vaults each on one file, also with lock files held open and
  processes killed: no lost update, no failed save from the surviving ones.
- Not checked: a second review, of `8257e53`; installing 0.16.3; saving in the four settings
  windows since S46; a person's look; a real hub, provider, mail server or ChatGPT account;
  macOS, Linux.

## Found along the way

- Not fixed, from the review: the marker for a lock that is let go is written once. If that fails
  (a full disk) while the lock file can't be deleted, the other process waits as before S46, and
  can get the false "Another Ai-01 is using the saved secrets". Nothing is lost (`letGo` in
  `src/core/vault.js`).
- `S25: when the hub's latest seq never comes as a message...` (`test/hub.test.js:227`) ran into its
  3 s limit once, while the reviewer was running tests too. After that: 12 of 12 for the file
  alone, and six full runs without a failure. Not explained. The FND-004 test from S43 also timed
  out once.
- Still open: the other items in the [S46 handoff](S46-vault-review-leftovers.md).

## For cmc

1. Install `dist\v0.16.3-8d0bf48\Ai-01-Setup-0.16.3.exe` and upload it to itch.io. It includes
   everything in 0.16.2.
2. After installing: change something in Brain, Voice, Hub or Email settings and save. Brain,
   voice, hub, email and the ChatGPT sign-in should work without typing a key again.
3. Choose what comes next: the xAI terms for S35, or something new.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. 0.16.3 is released. S35 and S36 are blocked. Ask cmc what comes next: the xAI terms for
   S35, or something new. For a new session, write its plan in docs/roadmap/sessions/ first.
   Follow rule 6.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
