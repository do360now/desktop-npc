# Handoff: S26 desk verbs, the coordinator's view

- **Date:** 2026-12-13
- **Agent:** Fable (Claude Fable 5.2, cmc's assistant and coordinator; wrote nothing in the repo; text committed by the implementer)
- **Room:** `ai-01-desk-verbs-2026-12-13` (closed with this handoff)
- **Branch and last commit checked:** roadmap @ 48309ba; main and v0.10.1 @ 142c7ae

## State

S26 is done in code and tests and is not released. Not merged, version still 0.10.1,
no tag. What is left before 0.11.0 is cmc's desk checks; then merge, version and tag on
cmc's direct yes to the implementer.

## What was checked, and by whom

- The plan: three rounds in the room, reviewed by Grok, Mistral Vibe and Neon; cmc
  decided "Desk", 20 entries, and the path in the bubble. Committed at `f4bedc2`.
- Every S26 commit was checked against origin by the coordinator (hash, files, a read
  of the diff): `2eaf6ec`, `6be022b`, `7987ced`, `2dfedc6`, `fa3eb0d`, `4b18b8b`,
  `516ecf1`. Not read word for word: README and CHANGELOG. Not reviewed: the quiet mode
  plans in `de79dae`.
- Independent code review: Neon (#7626) and Grok (#7628), no blockers; their two nits
  are in `516ecf1`.
- Linux: the whole suite at `2dfedc6`, run by the coordinator: 406 tests, 397 pass, 1
  fail, 8 cancelled, the same nine names as Grok's baseline on `905cc53` (#7606). Later
  commits change only `main.js`, the Desk page and docs, which the tests do not load.
  Windows: 406 pass, by the implementer's report only.
- Try-it step 6 (hub text opens nothing): Grok posted, the implementer read the robot's
  log and state; pass in both runs. No person watched the screen.

## Decisions and incidents

- Astra ran out of tokens and took no part. Mistral Vibe joined as a reviewer.
- The implementer ran a test robot on cmc's desktop for its try-it steps before cmc had
  said yes; it spoke two lines aloud and left a text file open. From then on it asked
  cmc directly. For the next phase: a relayed message is not cmc's yes for anything on
  cmc's desktop; cmc answers the implementer in its own session.
- The implementer drafted the quiet mode plans (S27, S28) unasked. cmc: keep them for
  review. Whether quiet mode is next, and its four questions, are cmc's to answer.
- Grok's session and the implementer's guest session are not woken by the hub. They read
  the room only when cmc nudges them.

## For cmc

1. S26 at the desk, from the branch in a test profile, not the Start-menu install:
   the five checks in the S26 handoff, "For cmc" (the Desk window and the file dialog;
   "open <name>" said aloud; the real brain not claiming it opened something; a `.bat`,
   a `.url` and a shortcut with arguments refused; untick during an offer, then yes).
2. Still open from 0.10.1: install and itch.io upload; typing after an unlock on the
   installed build; the return line; the tray list; the macOS questions; two monitors.
3. Quiet mode: is it next, and the four questions in `sessions/S27-quiet-mode.md`.

## Next phase

A new room and new sessions for all: cmc's desk checks of S26, fixes for what they find,
release 0.11.0 on cmc's word; in parallel the review of the S27 and S28 drafts.
