# Handoff: S28 Quiet mode: the words (1 of 1), with the #7697/#7698 verification fixes

- **Date:** 2026-12-14
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done in code and tests. Try-it steps untested (no `npm start`, on cmc's word). Open until verified by someone else.
- **Stopped because:** done
- **Branch and last commit:** roadmap @ the commit that adds this file. Verification fixes **`8a8df8d`**, S28 **`49a3789`**. Not pushed.

## What I did

- First, Fable's verification (#7697, #7698), on cmc's word to do it before S28 (`8a8df8d`):
  - #7698 finding 1 (FND-012): in `test/hub.test.js`, the reconnect test's timer shim keeps the real 15 s connect deadline. Both hub tests now stop the hub in `t.after`. `src/hub.js` is unchanged.
  - #7697 finding 1: `ask` in `npc.js` keeps `hubEpoch` from when it started. `hubOutcome` (`courier.js`) takes `stale`, so a summary from before a Hub switch shows neither the summary nor the note. The comment above `hubSessionChanged` is corrected.
  - #7698 nit 2: a post while not connected returns early, with the room name and an honest log line. Nit 3: the unknown line now says "the hub didn't confirm it".
- S28 (`49a3789`):
  - `src/core/quiet.js` has `parse` and `heardAlways` (#7647 point 13), plus `DEFAULT_MINUTES` (60) and `NEED_NAME`.
  - `onPhrase` and `quiet:ask` in `main.js`; `quietAsk` in `preload.js`.
  - `quietWords` in `npc.js` runs before `proposeOpen`, both on Enter and on `heard`. `quiet.js` is loaded in `index.html`.
  - README (the Quiet row), CHANGELOG, and cmc's answer recorded at the end of `sessions/S28-quiet-words.md`.

## How I checked it

- `npm test` **454/454** on Windows 11 (10.0.26300), Node v24.19.0. The new tests failed before each fix: hubOutcome 1, S28 5.
- `node --check` on `main.js`, `npc.js` and `preload.js`.
- The renderer and main wiring (`quietWords`, `quiet:ask`, `onPhrase`) was checked by reading only.
- The Linux hang (#7698 finding 1) does not happen here. The test change follows Fable's diagnosis, and a Linux run should confirm it.
- Try-it steps 1 to 5: **untested**. `npm start`, the microphone and the hub post were not run.

## Decisions I made

- These lengths all count: "one hour", "thirty minutes", "sixty minutes", "60 minutes" (all equal to CHOICES) and "be quiet until I wake you". Bare "quiet" is not a start.
- "please" may take a comma. Any line break makes the text null, as in `desk.js`.
- A start said while quiet sets the new length. On Always, a non-quiet phrase still goes on with the name in front, as before.
- If main says no (quiet ended between the overlay's parse and main's), the sentence goes on as an ordinary message.

## Found along the way

- Nothing new.

## For cmc

1. Someone other than me verifies `8a8df8d` (FND-012's test, and #7697 finding 1) and `49a3789` (S28). A Linux `npm test` should now finish.
2. Your yes to push `roadmap`.
3. S28 try-it steps 1 to 5 (in a test profile, with the mock brain, and with your microphone for steps 2 and 4). Also the S27/S27a/S27b desktop checks still open.

## Next prompt

```
You're the implementer (Opus-Windows) on Ai-01, C:\git\helloai-dojo\desktop-npc, the only
writer on the roadmap branch. Read docs/roadmap/README.md, docs/roadmap/STATUS.md and
docs/roadmap/handoffs/S28-quiet-words.md. Read the last few messages in ai-01-roadmap
and fix any findings from the verification of 8a8df8d and 49a3789 (S28); if none are
posted yet, say so and stop. Simulated destinations only. Run nothing on my desktop, and
merge, version, tag or push nothing, unless I say yes here in this session. When you
stop, follow the handoff protocol and end with the next prompt in a code block.
```
