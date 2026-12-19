# S38 — Explain how to wake Ai-01 and keep the chips steady

cmc chose both items from the 0.16.0 handoff on 2026-12-18 and designated
Codex-Windows as the implementer for S38 only.

## Scope

- When Quiet blocks a front-window request, tell the user how to wake Ai-01.
  Keep the refusal local. Leave Quiet, its persistence and all consent checks alone.
- Keep the same chip buttons under the pointer when the temporary note below them
  appears, wraps or expires. Preserve readable notes and click-through outside the
  controls. Leave offer lifetimes and actions alone.

## Read and change

1. Trace the Quiet refusal in `src/core/screen.js`, `src/main.js` and
   `src/renderer/npc.js`. Check the wake command in `src/core/quiet.js`.
   Give the exact typed command in the screen refusal. Cover it in
   `test/screen.test.js`.
2. Inspect the stack in `src/renderer/index.html`, `style.css` and the positioning,
   note visibility and chip hit testing in `npc.js`. Keep the note's changing
   height out of the chip position. Check `src/core/chips.js` and
   `test/chips.test.js` if needed. Test any new layout logic.
3. Check `package.json` and the test profile setup for the app run. Use an
   isolated profile, local fixtures and Electron's renderer tools to measure
   the chip rectangles and inspect the overlay. No real desktop click needed.

## Done when

- [x] A Quiet screen request still refuses and says to type "wake up".
- [x] With the robot and offer fixed, the chips stay put through note changes.
      A wrapped note is readable and the chip hit areas still work.
- [x] `npm test` passes and `npm start` launches. Record the app checks in the handoff.
