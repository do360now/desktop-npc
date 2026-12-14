# S27b · Reconnect and report uncertain delivery

**Scope.** Follow the S27 review repairs. Read `createHub` and pending requests in `src/hub.js`, `postToHub` and `hub:post` in `src/main.js`, and `test/hub.test.js`. The independent reviewer saw an error without a close event on Node 22.21.1. Electron behavior remains unknown.

## Done when

- [ ] **FND-012** — Bound connection and welcome time. With a fake clock and socket, test error alone, no welcome, and error followed by close. Each failure produces one retry. Stop cancels it, successful welcome clears the deadline and an explicit refusal remains distinct. Ignore retired callbacks. Retain the Linux unreachable-Hub test.
- [ ] Record the Electron 45 main-process result with an isolated local fixture when desktop testing is authorized. Report it as untested until observed. Track Doctor cancellations separately.
- [ ] **FND-011** — Distinguish never sent, refused, confirmed and unknown. Disconnect just after send. A saved post with a missing acknowledgement and an unsaved post must both show uncertainty until there is reliable evidence. Offer room inspection, preserve unread state and avoid automatic resend. Test explicit refusal and success too.
- [ ] Run the Hub tests and the normal suite. Record the platform, fixing revision, regression results and remaining checks in the handoff. No real messages are needed.

Return to [S28](S28-quiet-words.md) when cmc has decided #7647 point 13. Keep the S29 Linux probe separate.

---

*Implementer's note (2026-12-14):* the text above is the prepared file from `ai-01-roadmap-032af4e.patch`, word for word from #7688. The review's FND-011 and FND-012 sections are in [reviews/REVIEW-DEFENDER-AI01-2026-12-14-FND-011-012.md](../reviews/REVIEW-DEFENDER-AI01-2026-12-14-FND-011-012.md). Since S27a, `postToHub` is `confirm` in `src/hublink.js`. cmc's session prompt runs S27b before the S27 review repairs (the patch has them the other way round).
