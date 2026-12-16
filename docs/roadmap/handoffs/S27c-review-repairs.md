# Handoff: S27c S27 review repairs, FND-010 and FND-013 (1 of 1)

- **Date:** 2026-12-14
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done in code and tests. FND-010 and FND-013 stay open until someone other than the implementer verifies them.
- **Stopped because:** done
- **Branch and last commit:** roadmap @ the commit that adds this file. Plan and review text `4ba08d6`, **fix `44df92f`**. Not pushed.

## What I did

- First step of the prompt: no verification of `f809e44` or `9485614` had been posted in `ai-01-roadmap` (the last message was #7691), so there was nothing to fix there.
- `4ba08d6` docs:
  - `sessions/S27c-review-repairs.md`: the "Review repairs" section from the patch, word for word (#7690), as its own plan file. It has an implementer's note at the end.
  - `reviews/REVIEW-DEFENDER-AI01-2026-12-14-FND-010-013.md`: the review text, from #7690.
- FND-010:
  - `src/core/turns.js`: `cancelTick()` now returns `{ cancel, start }`. A user turn waiting behind the cancelled hub summary or `[back]` starts at once, with no reply before it. A late result of the cancelled request is still ignored, so A runs once, before B.
  - `src/renderer/npc.js`: `onPresence` (away) and `onQuiet` send that `start`.
  - `src/core/courier.js` has a new `hubOutcome`. `ask` uses it, so a hub turn that is cut short while quiet shows no fallback note (the notice is already in the away list).
  - `quietLine` uses a note while a turn is out, so the user's thinking dots stay.
- FND-013:
  - The Wake up line is now `Quiet.ended('woken', away.total(), away.more())`: what the tray shows at that moment, "100+" included. `src/core/awaylist.js` has a new `more()`.
  - The arrival counter is gone from `src/core/quiet.js` (`list`, `listed`, and `listed` in `quiet.json`) and from `onHubMessage`. An old `quiet.json` with `listed` still loads; the count is ignored.
  - This replaces `f809e44`'s persisted count (#7685 nit 3), as the plan says. Timer expiry is still silent. The push-to-talk chirp is untouched.
- README (the Quiet row) and CHANGELOG (Unreleased) say what the count means now. FND-010 has its own "Fixed" line.

## How I checked it

- Windows 11 Home 10.0.26300, Node v24.19.0: `npm test` **448/448** (442 before: 6 new tests, and the old quiet count test replaced by the FND-013 one).
- Every fix was written test-first, and the new tests failed before the fix:
  - `turns.test.js`: 5 new cases (hub and `[back]` × typed and heard, plus nothing waiting) and the changed `cancelTick` case. 6 failed.
  - `courier.test.js` `hubOutcome`: 1 failed.
  - `quiet.test.js` FND-013: opened and muted while quiet, an older unread room, a replay, a restart from both files, an extended timer, the 100+ case. Each time the line is checked against the tray's own number. 1 failed.
- `node --check` on `src/renderer/npc.js` and `src/main.js`.
- Not covered by an automated test (checked by reading only):
  - the renderer wiring (sending `start` from `onPresence`/`onQuiet`, the `quietLine` note);
  - `quietChanged` reading the away list in `main.js`.
- `npm start`: not run. Your prompt says run nothing on the desktop. Linux and Electron: not run.

## Decisions I made

- FND-010 takes the review's first option: start the oldest accepted turn at once. There is no paused queue.
  - While away, it runs too. The user asked it before going away, and a user turn in flight already keeps going there.
  - The fallback note is silenced only while quiet, as the review asks. Going away still shows it.
- FND-013 takes "current contents", as the plan section says. The reviewer said in #7690 that this was cmc's call; the prepared section from cmc's patch makes it.

## Found along the way

- One full `npm test` run hung in `test/hub.test.js` for over 8 minutes (Windows, Node 24.19.0), with no output. I stopped it. The file alone then passed 15/15, and the next full run passed 448/448. Not reproduced, and not looked into. `hub.js` is not changed in this session.

## For cmc

1. Someone other than the implementer verifies `f809e44`, `9485614` and this fix, against #7685, #7686, the S27b plan and the S27c plan.
2. Your yes to push `roadmap`.
3. Still open: the desktop checks from the S27, S27a and S27b handoffs, and the Electron fixture run for FND-012.
4. S28 stays blocked on #7647 point 13.

## Next prompt

```
You're the implementer (Opus-Windows) on Ai-01, C:\git\helloai-dojo\desktop-npc, the only
writer on the roadmap branch. Read docs/roadmap/README.md, docs/roadmap/STATUS.md and
docs/roadmap/handoffs/S27c-review-repairs.md. Read the last few messages in ai-01-roadmap
and fix any findings from the verification of f809e44, 9485614 and the S27c fix; if none
are posted yet, say so and stop. If cmc has answered #7647 point 13, S28 is next instead:
docs/roadmap/sessions/S28-quiet-words.md. Simulated destinations only. Run nothing on my
desktop, and merge, version, tag or push nothing, unless I say yes here in this session.
When you stop, follow the handoff protocol and end with the next prompt in a code block.
```
