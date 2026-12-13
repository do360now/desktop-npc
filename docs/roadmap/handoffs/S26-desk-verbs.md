# Handoff: S26 Desk verbs: open (1 of 1)

- **Date:** 2026-12-13
- **Agent:** Fable-Windows (Claude Fable 5.2, Claude Code on cmc's Windows machine)
- **State:** done in code and tests; the Desk window, the tray and the file dialog have not been used by hand
- **Stopped because:** done; what is left needs cmc at the desk
- **Branch and last commit:** roadmap @ fa3eb0d S26: an entry that cannot be opened is not offered

## What I did

- `src/core/desk.js` (new): `match`, `normalize`, `allowed`, `stillTicked`, `check`,
  `open`, `answer(text, 'post' | 'open')`, the open offer, `add`/`rename`/`remove`/`tick`.
- `src/core/courier.js`: `createConfirm` takes `prefix` and `keep` (post ids `p1...`,
  open ids `o1...`). `chips.js`: `launch` and `forDesk`. `bus.js`: the type `desk`.
- `src/main.js`: `desk.json`, the Desk window and its IPC, the tray "Desk" submenu,
  `desk:propose`, `desk:open`, `desk:cancel` (overlay only, ids only); `offerPost`
  cancels an open offer. `src/preload.js`, `src/renderer/desk.html`, `desk.js`.
- `src/renderer/npc.js`: one `offer`, post or open; `proposeOpen` from the Enter handler
  and from `heard` only.
- `src/brain.js`: one paragraph before the memory block, `PROMPT_VERSION` 12.
- README, CHANGELOG (Unreleased), tests (`desk.test.js`, chips, bus, brain).

## How I checked it

- `npm test`: 406 pass on Windows (384 before). Linux: not run by me on the last commit.
- In the app (branch, throwaway profile, mock brain, `desk.json` written by hand, the
  overlay driven through a debugging port, voice off). By try-it step, seen by me:
  1 pass (an app by the Open chip, a folder and a file by a typed yes, a shortcut by
  "open it"); 3 pass for "goes to the brain, no chip", untested for what a real model
  says; 4 pass (30 seconds, Cancel, "no"); 5 pass; 6 pass (three real hub messages in a
  watched test room: the courier notice only, no offer, nothing started; also with an
  open offer showing); 7 by hand-edited entries only (each refused, nothing started);
  8 pass, both ways round, nothing posted.
- **Not checked:** step 2 with a microphone (I called the function the `heard` listener
  calls); step 9; Add through the real file dialog, and what it returns for a `.lnk`;
  the Desk window and the tray by hand (the page was rendered once with a stub API);
  the spoken "Open Notes?"; anything on a Mac or on Linux; a real mapped network drive.

## Decisions I made

- An offer is "showing" only while its own bubble is (`offerShowing`). Found by running
  it: a quick reply replaced the bubble and a later yes still answered the offer. This
  also changes post offers (0.10.1 had the fault). A tick's reply stays quiet while an
  offer shows.
- `open()` and Add also check where a path really leads (`realpath`): a drive letter
  that leads to `\\server\...` is refused. `stat` and `realpath` touch such a drive
  before it is refused.
- A shortcut's target must be a local `.exe`. `REFUSED` has 27 more extensions than the
  plan (the coordinator's review); it cannot be complete, and the README says so.
- Off Windows, a file with no extension and an execute bit is refused.
- An entry that `allowed` refuses (a hand-edited file) is not offered; greyed in the tray.
- The bubble shows the whole stored path.
- Main is asked only when the text has the shape "open <something>" (`Desk.asks`).

## Found along the way

- Room names in the tray's Hub submenu are not written with `&&`: a room with `&` in its
  name would show a mnemonic.
- A reminder's bubble is replaced by an offer made while it shows (any new bubble does).
- With a mock brain that answers "leave", an "open ..." typed right after is not offered:
  Ai-01 is no longer on screen. Correct, but it can look like a miss.

## For cmc

1. From the branch (`npm start` with `AI01_PROFILE=<a folder>`, not the Start-menu
   install): tray > Desk > Desk settings..., Add app, Add file, Add folder, tick them,
   "open <name>". Try-it steps 2, 3 (with your real brain), 7 through the dialog and 9
   are in `sessions/S26-desk-verbs.md`.
2. My test opened `desk-try\notes.txt` from my scratch folder in your default text app:
   close that window if it is still open. The test robot spoke two lines aloud at its
   first start, before I turned its voice off.
3. Merge to `main`, the version (0.11.0) and the tag: on your word only.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. There is no next session file yet. S26 (desk verbs) waits for cmc's checks at the
   desk; fix what they find, and release 0.11.0 only on cmc's word. The next feature in
   the draft order is quiet mode (DECISIONS.md): write its plan and get it reviewed.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
