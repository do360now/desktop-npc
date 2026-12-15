# Handoff: E3 The request and the draft (1 of 1)

- **Date:** 2026-12-15
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done in code and tests; waiting on review (Fable-Windows, the coordinator)
- **Stopped because:** done
- **Branch and last commit:** roadmap @ `6edfa1a` (code); this handoff on top. Pushed.

## What I did

- `src/core/email.js`, tests first in `test/email.test.js`: `asks`, `match`, `unknownSay`,
  `stripAddresses`, `draftPrompt`, `checkDraft`, `signOff`, `finish`, `isEdit`, `SAY`.
- `src/brain.js`: `draft(request, rt, signal)` with `DRAFT_SYSTEM`/`DRAFT_SCHEMA`/
  `DRAFT_HINT`; `askOllama`/`askCompat`/`askClaude` take `opts` (system, schema, hint,
  name), defaulting to the reply format as before. `test/draft.test.js`.
- `src/main.js` "Drafting an email (E3)" section: `email:propose`, `emailDraft` held in
  main, `drafting` (a new request aborts the one being written), Activity kind `draft`.
- `src/core/activity.js`: kind `draft`. Overlay: `proposeEmail` between contacts and open,
  `index.html` loads `email.js`, preload `emailPropose`. README, CHANGELOG.

## How I checked it

- `npm test`: 498/498 on Windows 11 (the new activity test failed first).
- Not run: `npm start` and a real model (cmc's yes); the draft prompt has been seen only
  by the stub. How well a small local model follows "no sign-off" is untested.

## Decisions I made

- An unknown name is refused only when the line is clearly a request: "send an email to
  X", "send X an email", or "email X" followed by "that/about/saying/:/,". "email is down
  today" stays ordinary chat. A "name" with `@` gets a sentence that doesn't repeat it.
- "An offer to add them" is a sentence that says how ("add Bob, name@example.com"), not
  a chip: an address has to be typed anyway.
- `email Ann` with nothing after it asks what to say; no model call.
- A draft over the limits (subject 120, body 4000) or not JSON is refused, not cut.

## For cmc

1. Review of `6edfa1a` by Fable-Windows or the coordinator.
2. Nothing to try yet without E4's card (the bubble says only "Draft ready for ...").

## Next prompt

```
You're the implementer (Opus-Windows) on Ai-01, C:\git\helloai-dojo\desktop-npc, the only
writer on the roadmap branch. Read docs/roadmap/STATUS.md, docs/roadmap/handoffs/E3-drafting.md
and docs/roadmap/sessions/E4-draft-card.md, then build E4. Post a short status in
ai-01-email-2026-12-14 when done. Run nothing on my desktop, send no real email, and merge
or tag nothing unless I say yes here in this session.
```
