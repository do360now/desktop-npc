# C1: Tell the truth about a click

**Owner go:** cmc chose C1 for the first run of [the charter](../AUTONOMY-CHARTER.md), 2026-12-27.
**Base:** `cc9407e`. **Branch:** `c1-click-outcome`. **Tests:** [C1-click-outcome-tests.md](C1-click-outcome-tests.md).
Taken from C1 of the draft `2026-12-19-noca-click-reliability.md`; this file replaces that text for C1.

## The bug

`clickOnce()` in `src/click.js` waits for the PowerShell helper to close before it reads the answer. If the
helper says `#clicked back` and then hangs, or dies after getting its order, the result is `failed` and Ai-01
says "I couldn't click there." The click may have happened, so the user may click twice.

## Requirements

- **R1 Three outcomes.** Confirmed, definitely not clicked, and `unknown`. The boundary is the moment just before
  the one order line is written to the helper. Before it, a problem is `failed` or its own reason. After it,
  anything without a valid answer is `unknown`: close, child error, a write that throws, timeout, bad line.
- **R2 First valid answer wins.** Read complete lines as they arrive (split chunks, CRLF, several per chunk).
  After the order, accept exactly `#clicked back`, `#clicked away`, or `#` and one other word of `WORDS`. Settle
  at once; nothing later changes it. Ignore blank lines and a repeated `#ready`. Any other complete line is
  `unknown`. An answer before the order proves nothing and never counts as a click. An unfinished last line
  counts for nothing. Keep at most 4096 characters; more is `unknown` after the order, `failed` before it.
- **R3 One order at most.** Never a second write, helper or retry.
- **R4 Clean up.** A helper that answered and then hangs is killed within 2 seconds. No timer is left behind
  after close. A late `error` event throws nothing.
- **R5 The helper's own count.** In `CLICK_SCRIPT`, `SendInput` returning 0 or 1 is `failed`, 2 is `unknown`
  (keep the extra button-up and the pointer restore), 3 or 4 is `clicked`. Every existing check stays, in order.
- **R6 The words.** `unknown` says exactly: "I couldn't confirm the click. Check the app before trying again."
  Other sentences stay as they are. The overlay says it too when the answer to `click:go` is lost.
- **R7 No false success.** Only a confirmed click sets `lastClick`; a new attempt clears the old one first. The
  bus still sends only `{ ok }`, true only when confirmed. The log says `unconfirmed` for `unknown`, not
  `not clicked`. Nothing logged holds helper output, an app name, a title, a place or an offer id.
- **R8 Docs.** README's Clicks row and `docs/architecture.md` say what an unconfirmed click means.

## Not in this task

C2 and C3 of the draft, the prompt or reply schema, permissions, defaults, dependencies, a version bump, STATUS.

## Allowed files

`src/click.js`, `src/core/click.js`, `src/main.js` (click handling only), `src/renderer/npc.js` (the click
branch of `settleOffer` only), `test/click.test.js`, one new `test/click-outcome.test.js`, `README.md`,
`docs/architecture.md`, `docs/roadmap/handoffs/C1-*.md`.

Two existing assertions in `test/click.test.js` describe the bug and must change from `failed` to `unknown`:
closing after the order without an answer, and answering `#constructor`. No other existing assertion changes.

## Risks

- `unknown` could hide a real refusal. So every valid refusal word keeps its own sentence (T4).
- Settling before close could let a second helper start while the first can still click. The helper prints its
  answer only after its last input, and a timeout kills it before the result is given (T5, T6).
- Linux can't run the helper. R5 is checked by reading the script; a real click is cmc's check.
