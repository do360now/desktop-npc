# E4: Email, part 4: the draft card and the approval

**Milestone:** email on demand · **Size:** M to L (session 4 of 4; needs E1-E3) · **Design:** [2026-12-14-email-design.md](../../superpowers/specs/2026-12-14-email-design.md) · **Room:** `ai-01-email-2026-12-14`

## Goal

The draft shows in its own card beside Ai-01's bubble with Send, Don't send and Edit. Only
a click on Send, or "send it" / "send the email" while the card is open, sends that exact
draft, once, to the contact it was written for.

## What exists (read before changing)

- `src/core/email.js` and the draft call (E3), `src/mail.js` `send` (E2),
  `src/core/contacts.js` (E1).
- `src/renderer/npc.js`: `showOffer`, `answersOffer`, `hubFree`, `quietWords`, the Enter
  handler and `heard`; `src/renderer/index.html` and `style.css`.
- `src/windows.js` and how the overlay window is sized and placed.

## The promises

1. Main holds the one pending draft `{ draftId, revision, contactId, address, subject,
   body, createdAt }`. The renderer shows it and never sends its own copy.
2. An approval carries `draftId` and `revision`. Main sends only when the ids match, it is
   within 5 minutes, the contact still exists with the same address, and it was not sent
   or dropped. Otherwise a fixed sentence and nothing is sent.
3. Main marks the draft as sending before the SMTP call and clears it after: a double
   click, a typed and a clicked approval or a retry send once. A failed send is not
   retried by itself.
4. Approval words: a click on Send, or "send it" / "send the email" typed or said while
   the card is open. A bare "yes", "ok" or "sure" never sends. "Don't send" / "don't send
   it" drops the draft. An edit line redrafts; the new draft needs its own approval, and
   Send is disabled while it is being written.
5. The card stays until answered, replaced by a new request, or 5 minutes. Replies,
   reminders, hub notices, offers and quiet mode neither close it nor wait behind it, and
   it does not hold back `hubFree`. Hiding Ai-01 or quitting drops it, and nothing is sent.
6. Voice: the bubble says "Draft ready for <name>."; no address is read aloud.

## Do

1. **`test/drafts.test.js` first**, then **`src/core/drafts.js`**: the pending-draft state
   machine with an injected clock: `create`, `revise` (new revision), `approve({ draftId,
   revision }, contacts)` -> `{ ok, draft }` or `{ refused: why }`, `markSending`, `done`,
   `drop`, `expire`. Every refusal a fixed sentence.
2. **`src/main.js`**: `email:propose` (E3) creates the pending draft; `email:send`,
   `email:drop`, `email:edit`; hiding the overlay or quitting drops it; a send through
   E2's `send` with a result sentence.
3. **The card** (the builder's choice of a part of the overlay or a second window,
   recorded in DECISIONS.md): to (name and address), subject, body, Send / Don't send /
   Edit, a "writing..." state.
4. **`src/renderer/npc.js`**: while the card is open, "send it" / "send the email" approve
   it and "don't send it" drops it, before any offer; an edit line redrafts; everything
   else is ordinary chat. A post offer and no card: E1's hint.
5. README (how to email), CHANGELOG, release notes draft (not released).

## Tests

- `drafts.test.js`: approve, drop, replace, time out, redraft needs a new approval, a
  stale revision, an unknown id, an expired draft, a changed or removed contact, a second
  approval, a double approval sends once.
- Word routing: a bare "yes" never approves; "send it" with a card and a post offer goes
  to the card; with no card it gives the hint.
- `npm test` passes on Windows.

## Try it (cmc's, with cmc's yes: real email)

1. "email Test that the build is up": the card. "yes": nothing sent. "make it shorter":
   a new draft. Send: "Sent to Test." It arrives once.
2. Another request, wait 5 minutes: the card goes, nothing sent.
