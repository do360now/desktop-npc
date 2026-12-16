# E3: Email, part 3: the request and the draft

**Milestone:** email on demand · **Size:** M (session 3 of 4; needs E1, E2) · **Design:** [2026-12-14-email-design.md](../../superpowers/specs/2026-12-14-email-design.md) · **Room:** `ai-01-email-2026-12-14`

## Goal

"email Clement that the 0.12 build is up", typed or said, gives a subject and a body
written by the brain cmc has set, for a contact on the list. The draft stays out of the
conversation. The card and the send are E4.

## What exists (read before changing)

- `src/core/desk.js` `asks` / `match`: the grammar model.
- `src/core/contacts.js` (E1), `src/mail.js` (E2: `mailReady`).
- `src/brain.js`: how a request is built and sent for each provider, and the say/actions
  reply format that the draft must not use.
- `src/main.js`: where history, memory notes and the conversation export are written.

## The promises

1. The recipient is resolved from the contact list before the model is called. A name
   not on the list gets "I don't have an address for <name>." and an offer to add them
   (E1's sentence); the email has to be asked for again after that.
2. The model gets the contact's name only. Every email address in the request or in an
   edit instruction is replaced by "[address]" before it reaches the model. The model's
   output is never read for addresses.
3. A separate drafting call in `brain.js` returns `{ subject, body }`. Subject at most 120
   characters, one line; body at most 4000. Anything else from the model is refused with a
   fixed sentence.
4. The request, its edits and the draft never reach the conversation history, long-term
   memory or the export. The bubble says "Draft ready for <name>." and nothing more.
5. The body ends with the sign-off "— Ai-01, for <From name>" (cmc, 2026-12-15), or
   "— Ai-01" when the From name is Ai-01. The harness adds it; the model is told not to
   sign.
6. With email off (E2's `mailReady()` false) a request gets "Email isn't set up yet: tray >
   Email > Email settings." and no model call.

## Do

1. **`test/email.test.js` first**, then **`src/core/email.js`** (UMD):
   - `asks(text)`: one line; "email <name> ...", "mail <name> ...", "send an email to
     <name> ...", "send <name> an email ...", "write an email to <name> ...", with an
     optional "please". Gives `{ name, what }` or null.
   - `match(event, contacts)`: only `typed` and `heard`; the longest contact name that the
     words after the verb start with. `{ contact, what }`, `{ unknown: name }` or null.
   - `stripAddresses(text)`.
   - `isEdit(text)`: the narrow edit list ("change it ...", "make it ...", "say ...
     instead", "add ...", "don't mention ...") for E4.
   - `signOff(fromName)`, `checkDraft(raw)` -> `{ subject, body }` or `{ error }`.
2. **`src/brain.js`**: `draft({ name, what, edits, previous })` on the brain cmc has set,
   with its own short instruction, asking for JSON `{ "subject", "body" }`; no history, no
   memory notes, no actions. A test with a fake provider sees no `@` in any request.
3. **`src/main.js`**: `email:propose` parses again itself and calls the draft; the result
   is held in main (E4 binds it); not added to history or memory.
4. CHANGELOG (Unreleased).

## Not in this session

The card, approval and send (E4).

## Tests

- `email.test.js`: every request form, null for other kinds and `hub-hostile.json`, an
  unknown name, an address in the request never reaches the fake brain, an edit with an
  address the same, `checkDraft` limits, `signOff`.
- A test that a draft turn leaves history, memory and export unchanged.
- `npm test` passes on Windows.
