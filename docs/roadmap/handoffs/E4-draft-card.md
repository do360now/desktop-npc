# Handoff: E4 The draft card and the approval (1 of 1); the email phase is done in code

- **Date:** 2026-12-15
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done in code and tests; E1 to E4 wait on review (Fable-Windows, the coordinator) and on cmc's manual test
- **Stopped because:** done
- **Branch and last commit:** roadmap @ `79d6e57` (code); this handoff on top. Pushed. Not merged, versioned or tagged.

## What I did

- `src/core/drafts.js`, tests first in `test/drafts.test.js`: `createDrafts` (`create`,
  `pending`, `meta`, `approve`, `done`, `drop`, `writing`, `unwrite`, `revise`), `cardWord`,
  `NO` (the refusals), `SEND_HINT`.
- `src/main.js` "Drafting an email (E3) and the draft card (E4)": `email:propose` answers
  `{ writing }` at once and sends `email-card` when the draft is written; `email:send`
  (`{ draftId, revision }` only), `email:drop`, `email:edit`; `dropDraft()` on `npc:gone`
  and `npc:stepped-out`; bus `email` ({ ok, class }).
- Overlay: `#card` in `index.html` and `style.css`; in `npc.js` `showCard`, `placeCard`
  (to Ai-01's right, else its left), `sendCard`, `dropCard`, `editCard`, `cardAnswers`
  (before `answersOffer`, typed and heard), the card's own edit box, `email-card` and
  `email-gone`. README, CHANGELOG, `docs/release-notes/v0.13.0.md` (a draft).

## How I checked it

- `npm test`: 505/505 on Windows 11. `node --check` on every changed file.
- Not run: the app. The card's look, its placement at 100/125/150% and on two monitors,
  the keyboard in its edit box, and the whole flow with a real model and mailbox are untested.

## Decisions I made

- The card is part of the overlay window, not a second window: it follows Ai-01 every
  frame, and the window is already as big as the work area.
- Each new revision gets a new five minutes. A new request drops the old draft as soon
  as the name is found, before the new one is written.
- A step-out (full screen, another monitor) drops the draft like sending Ai-01 away.
- A bare "send" while the card is open gets "Say 'send it' or click Send to send the email."
- Before a send, main checks again that email is still on (settings unchanged since the test).

## For cmc

1. Reviews of E1 `3411782`, E2 `ef91af9`, E3 `6edfa1a`, E4 `79d6e57` (not by me).
2. With your yes, the manual test (test profile, your own mailbox): see "Manual test" in the
   final report in `ai-01-email-2026-12-14`, or the try-it steps in sessions E1, E2 and E4.
3. Merge to main, 0.13.0 and the tag only on your yes.

## Next prompt

```
You're the implementer (Opus-Windows) on Ai-01, C:\git\helloai-dojo\desktop-npc, the only
writer on the roadmap branch. Read docs/roadmap/STATUS.md and docs/roadmap/handoffs/E4-draft-card.md,
then the last few messages in ai-01-email-2026-12-14, and fix the review findings on E1-E4.
If none are posted yet, say so and stop. Run nothing on my desktop, send no real email, and
merge or tag nothing unless I say yes here in this session.
```
