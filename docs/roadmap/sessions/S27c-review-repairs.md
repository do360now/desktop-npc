# S27c · S27 review repairs (FND-010, FND-013)

## Review repairs

Use this section for the follow-up session after S27a. The original implementation and handoff remain the baseline. Limit the changes to the turn manager, renderer, wake-up count and their tests.

- [ ] **FND-010** — In `src/core/turns.js` and `src/renderer/npc.js`, submit A while a Hub summary or return greeting is running. Start Quiet or go away, deliver the cancelled result late, then submit B. A must start once before B. Test both typed and heard input. No fallback notice may appear during Quiet.
- [ ] **FND-013** — In `src/main.js` and `src/core/quiet.js`, make the manual Wake up line describe what is unread in the tray now. Test open, mute, a pre-existing unread room, replay, restart and extending the timer. Preserve silent timer expiry and the push-to-talk chirp.

For these changes the current unread count replaces the earlier arrival counter in the design above. Keep the original manual checks open until observed. Record regression results and any remaining checks in the next S27 handoff.

---

*Implementer's note (2026-12-14):* the "Review repairs" section above is the prepared section from `ai-01-roadmap-032af4e.patch`, word for word from #7690; the patch adds it to `S27-quiet-mode.md` (between "Not in this session" and "Tests"), where "the design above" is S27's. It gets its own file here so the session has one plan (README rule 1). The review's FND-010 and FND-013 sections are in [reviews/REVIEW-DEFENDER-AI01-2026-12-14-FND-010-013.md](../reviews/REVIEW-DEFENDER-AI01-2026-12-14-FND-010-013.md). FND-013 supersedes the persisted arrival count from `f809e44` (#7685, nit 3): the line now says what is unread now, as this section decides.
