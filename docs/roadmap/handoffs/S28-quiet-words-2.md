# Handoff: S28 Quiet mode: the words (2 of 2): fixes for Fable's verification (#7704, #7705)

- **Date:** 2026-12-14
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done in code and tests. Open until `e768e5b` is verified by someone else.
- **Stopped because:** done
- **Branch and last commit:** roadmap @ the commit that adds this file; the fix is **`e768e5b`**. Not pushed.

## What Fable's verification said

- #7704: S27c (`44df92f`) has no findings. **FND-010 and FND-013 close.**
- #7705: `8a8df8d` is fixed, and plain `npm test` finishes on Linux (454 tests, 8 cancelled: the old doctor baseline). **FND-012 closes** (its Electron fixture run is still cmc's check). #7697 finding 1 is closed. **S28 (`49a3789`) is verified in code and tests**, with two findings for cmc and two notes.

## What I did (`e768e5b`)

- Finding 2, cmc's choice "keep the current length": while quiet, `Quiet.parse` gives `{ keep: true }` for a bare "be quiet" or `/quiet`. `quiet:ask` in `main.js` then calls `quietChanged(null)`, which shows the started line again and leaves the end as it was. A sentence with a length still sets that length. Test: `test/quiet.test.js`, "every start sentence".
- Finding 1, cmc's choice "accept, note it": no code change. The Quiet row in the README and the CHANGELOG now say that while Ai-01 speaks aloud it does not hear you, so type `/quiet` or use push to talk.
- Notes 3 and 4 (a near miss goes to the brain; no automated test for the wiring): no change. Both were already known.

## How I checked it

- `npm test` **454/454** on Windows 11, Node v24.19.0. The changed test failed before the fix (`{ start: 60 }` instead of `{ keep: true }`).
- `node --check src/main.js`. The overlay needs no change: `quietWords` sends anything that `parse` matches, and `onQuiet` already handles a new `on` state while quiet (the tray does the same when you pick a new length).
- Not run: `npm start`, the microphone, try-it steps 1 to 5.

## Found along the way

- Nothing new.

## For cmc

1. Someone other than me verifies `e768e5b` (small: `quiet.js` `parse`, `quiet:ask`, README).
2. Your yes to push `roadmap`.
3. S28 try-it steps 1 to 5 (in a test profile, with the mock brain; steps 2 and 4 need your microphone). The S27/S27a/S27b desktop checks are still open.

## Next prompt

```
You're the implementer (Opus-Windows) on Ai-01, C:\git\helloai-dojo\desktop-npc, the only
writer on the roadmap branch. Read docs/roadmap/README.md, docs/roadmap/STATUS.md and
docs/roadmap/handoffs/S28-quiet-words-2.md. Read the last few messages in ai-01-roadmap
and fix any findings from the verification of e768e5b (S28 review fixes); if none are
posted yet, say so and stop. Simulated destinations only. Run nothing on my desktop, and
merge, version, tag or push nothing, unless I say yes here in this session. When you
stop, follow the handoff protocol and end with the next prompt in a code block.
```
