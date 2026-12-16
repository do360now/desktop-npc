# E1: Email, part 1: contacts and the courier word change

**Milestone:** email on demand · **Size:** M (session 1 of 4) · **Design:** [2026-12-14-email-design.md](../../superpowers/specs/2026-12-14-email-design.md), approved by cmc 2026-12-14 · **Room:** `ai-01-email-2026-12-14`

## Goal

Ai-01 keeps a list of people it may mail, and cmc fills it by words ("add Clement,
clement@example.com") and from the tray. "Send it" stops being a word for a hub post, so
that in E4 it can mean only "send the email". Nothing is mailed in this session.

## What exists (read before changing)

- `src/core/desk.js`: the model for a list in userData (`normalize`, `add`, `rename`,
  `remove`, names unique without case), for a strict one-line grammar (`asks`, `match`, only
  `typed` and `heard`), and for an offer taken once (`createConfirm`, ids with their own
  prefix). `answer(text, which)` and `POST_ONLY`.
- `src/core/courier.js`: `YES`, `NO`, `isYes`, `isNo`, `createConfirm`.
- `src/store.js` `jsonStore`; `src/main.js`: the Desk section (`desk:propose`, `desk:open`,
  `desk:cancel`, `deskMenu`, `fromOverlay`).
- `src/renderer/npc.js`: `showOffer`, `answerOffer`, `answersOffer`, `proposeOpen`, the Enter
  handler and `api.on('heard')`.
- `src/main.js` line ~272: the `[heard]` debug line (`AI01_DEBUG_SPEECH=1`).

## The promises

1. Only text cmc typed or said can add, rename or remove a contact. A hub message, a brain
   reply or a tick cannot.
2. A contact is saved, renamed or removed only on a yes to an echo that shows the name and
   the address. Adding a contact never approves a send, now or later.
3. The address is checked for a plain form: `local@domain.tld`, no spaces, no commas, no
   display-name syntax (`"Name" <a@b>`), no second `@`.
4. `contacts.json` lives in userData and never in the repo. Dev profiles inside the repo are
   in `.gitignore`.
5. "send" and "send it" never post to the hub. A post offer still takes "post it" and a
   plain yes; "send it" with a post offer showing gets "Say 'post it' to post that." and the
   offer stays.
6. An address is never read aloud except the spell-out of a contact echo, and only with a
   voice that stays on this computer. With a cloud voice (Speech API, or a system voice that
   is not local) Ai-01 says "Check the address on the screen." The `[heard]` debug line
   leaves out a line that matches a contact sentence.

## Do

1. **`test/contacts.test.js` first**, then **`src/core/contacts.js`** (UMD like `desk.js`):
   - `MAX = 50`, `NAME_MAX = 40`, `ADDRESS_MAX = 254`.
   - `isAddress(s)`, `cleanAddress(s)` (trim, lower-case the domain only).
   - `normalize(data)` -> `{ contacts: [{ id, name, address }] }`: ids `c1, c2...`, names
     unique without case, a name that is a yes or no word refused (as `Desk.cleanName`).
   - `add`, `rename`, `remove`, each giving `{ contacts }` or `{ error }` with a fixed
     sentence. A rename to a taken name, a 51st contact and a bad address are errors.
   - `find(name, contacts)`: without case, an optional "the"/"my" not stripped (names are
     people).
   - `parse(event)`: only `typed` and `heard`, one line. `add <name>, <address>`,
     `add <name> <address>`, `save <address> as <name>`, `add contact ...`; `rename <name>
     to <name>`; `remove <name> from contacts`, `forget <name>'s address`, `delete contact
     <name>`. Gives `{ op: 'add' | 'rename' | 'remove', ... }` or null. "add" followed by
     something without an address is null (it goes to the brain as before).
   - `spell(address)`: "c l e m e n t, at, example, dot, com" for the voice.
   - `createConfirm()`: `Courier.createConfirm` with prefix `k`, 30 s.
2. **Courier word change**: take `send` and `send it` out of `Courier.YES` and out of
   `Desk.POST_ONLY`; `Courier.isSendWord(text)` for "send", "send it", "send the email". Keep
   "don't send it" as a no to a post offer (dropping a post is harmless; E4 routes it to the
   draft card first when one is open). Update `courier.test.js` and `desk.test.js`.
3. **`src/main.js`**: `contacts.json` via `jsonStore`; `contacts:propose` (the overlay hands
   `{ kind, text }`, main parses again itself, makes a `k` offer, cancels a post or open
   offer), `contacts:answer` (id, yes), `contacts:cancel`; `contacts:get`, `:add`, `:rename`,
   `:remove` for a Contacts window, each checking its sender. A tray submenu **Email** with
   **Contacts...** (the window: list, add, rename, remove) and, from E2, Email settings....
   Log only `[contacts] added|renamed|removed <id>`, never a name's address.
4. **`src/renderer/contacts.html` / `contacts.js`**: like the Desk window.
5. **`src/preload.js`**: the new calls.
6. **`src/renderer/npc.js`**: a third offer kind, `contact`, shown with `showOffer`; in the
   Enter handler and `heard`, before `proposeOpen`: a contact sentence goes to main and
   starts no brain turn. `answersOffer`: a post offer and `isSendWord` gives the hint.
7. **`[heard]`**: not logged when `Contacts.parse` matches it.
8. `.gitignore`: `profile*/`, `.profile*/`, `test-profile*/`, `*.profile/` (dev profiles in
   the repo).
9. README (the sentences and the tray), CHANGELOG (Unreleased).

## Not in this session

Mail settings, sending (E2), drafting (E3), the draft card (E4). An "email <name>" request
is still an ordinary sentence.

## Tests

- `contacts.test.js`: add/rename/remove/normalize, the address check (good and bad forms:
  spaces, commas, `"A" <a@b.c>`, two `@`, no dot in the domain, over 254), the cap, unique
  names, `parse` for every sentence and null for every other event kind and for the text of
  `hub-hostile.json`, an add's offer is not a send (the offer holds no draft id and the
  module has no send), `spell`.
- `courier.test.js` / `desk.test.js`: "send it" is not a yes for a post; "post it" and "yes"
  are; `isSendWord`.
- `npm test` passes on Windows.

## Try it (cmc's, in a test profile, with cmc's yes)

1. "add Test, test@example.com" typed: the echo with the address; "yes": saved. Tray >
   Email > Contacts... shows it.
2. "rename Test to Tester", "remove Tester from contacts": an echo each, a yes each.
3. "/reply ai-01-roadmap hi", then "send it": the hint, nothing posted; "post it": posted.
