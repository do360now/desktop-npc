# Email on demand: design

Date: 2026-12-14. Status: approved by cmc on 2026-12-14, with the review changes below folded in.
Target path in the repo: `docs/superpowers/specs/2026-12-14-email-design.md` (committed by the
implementer).

## Intent and the why

cmc wants Ai-01 to send email. For now only when cmc asks, and only to addresses cmc has given
it. Later the same path should carry automatic alerts, for example a camera snapshot when
someone walks in front of the PC or sits at it. This phase builds the on-demand path and keeps
the alert case in mind (attachments, a non-chat caller) without building it.

## Goals

- cmc asks in words, typed or spoken: "email Clement that the 0.12 build is up".
- Ai-01 writes the email (subject and body) from that request and shows it as a draft.
- Nothing goes out until cmc approves that exact draft. cmc can also drop it.
- Ai-01 sends only to addresses in its saved contact list.
- cmc can add, rename and remove contacts by telling Ai-01 and from the tray.
- Mail goes out over SMTP from whatever mailbox the user sets up in the app.

## Non-goals (this phase)

- Automatic sends of any kind: alerts, camera snapshots, scheduled mail, replies.
- Reading or receiving mail.
- Attachments in the UI. The send function takes them so alerts can use it later, but no
  on-demand flow attaches files yet.
- CC/BCC and HTML mail.

## Anti-goals (failures even if it "works")

- Mail going out without cmc's explicit approval of that exact draft, including from a bare
  "yes" meant for something else.
- Mail to any address not on the contact list, including one that the request text, the
  model's output or a hub message slips in.
- The same draft sent twice.
- The SMTP password in the code, the installer, the repo, a log or a hub post.
- Mail sent over an unencrypted connection or to a server whose certificate didn't check out.
- Any real person's mailbox details (server, From address, contact addresses) in a release, a
  test, a committed doc or a hub post.
- The contact list committed to git.
- An error message or log line that carries the server's raw reply, the password or an address.

## Constraints

- Ai-01 ships as an installer on itch.io, so anything built into it is public. Every user
  enters their own mailbox in the app.
- Existing patterns to follow:
  - Pure logic in `src/core/<module>.js` (UMD, no Electron), with main.js handing in what
    touches disk and network, tested in `test/<module>.test.js`. See `desk.js` and
    `courier.js`.
  - Data in userData through `src/store.js` `jsonStore` (atomic write).
  - Secrets encrypted with `safeStorage` like `keys.bin`.
- No paid GitHub features. Builds and tags are local.
- Implementer: the Opus session on Windows, on `roadmap`. Merge to main and tagging only on
  cmc's separate, direct yes.

## Approaches considered

1. **nodemailer in the main process (picked by cmc).** Pure JS with no native build, it
   handles SMTP login, TLS, encoding and attachments. Cost: one runtime dependency.
2. Hand-written SMTP over Node `tls`. No dependency, but more code to get right and review,
   and attachments by hand.
3. A relay on a separate Linux box using Python `smtplib`. Keeps the password off the desktop,
   but mail stops when the box is down, and other users can't use it. A poor fit for alerts.

cmc picked option 1 on 2026-12-14.

## The design as decided

### Mail settings

- Everything about the mailbox is a user setting: SMTP host, port, security mode, login,
  password, From address and From name. A fresh install has the fields empty. The only default
  is port 465. Email stays off until the fields are filled in and a test send succeeds.
- Security mode is one of two, both encrypted: SSL/TLS on connect (`secure: true`), or STARTTLS
  with `requireTLS: true`. There's no plain option. Certificate checks stay on
  (`tls.rejectUnauthorized` is never set to false).
- A tray item, Email settings…, opens a window like the API-key one.
- **Password storage (approved):** saved with `safeStorage` in its own file in userData (for
  example `mail.bin`), only when the OS really encrypts it. That holds on Windows and Mac. On
  Linux, saving is refused when `safeStorage.getSelectedStorageBackend()` is `basic_text` or
  unknown, or when encryption is unavailable. The refusal is a fixed sentence ("I can't keep a
  mail password safely on this computer."), and email stays off there.
- **Test send:** a Send test email button. You pick a contact, and a confirmation shows the
  recipient's name and address and the fixed test message. Only a click on Send test in that
  confirmation sends it. It goes through the same send path as a normal email.

### Contacts

- `contacts.json` in userData via `jsonStore`: `{ id, name, address }`, with a small cap (for
  example 50). The file lives outside the repo, so it can never be committed. In dev with
  `AI01_PROFILE` pointing inside the repo, the profile folder pattern goes in `.gitignore` if
  it isn't already covered.
- A name is unique without case. The address is checked for a plain form (`local@domain.tld`,
  no spaces, no commas, no display-name syntax).
- **Adding by words (approved):** "add Clement, <address>" (or "save … as …"). Ai-01 echoes
  the name and the address spelled out, and saves only on a yes to that echo. Adding a
  contact is its own step and never approves a send. A request that names someone not on the
  list is refused with a fixed sentence plus an offer to add them, and the email request has
  to be made again after the contact is saved.
- Tray: an Email submenu with Contacts (list, add, rename, remove) and Email settings….

### Drafting

- The request is matched in core like the desk verbs (`asks()`/`match()`). The recipient is
  resolved from the contact list **before** the model is called.
- **Brain and privacy (approved):** drafting uses the brain cmc has set (cloud or local),
  through a separate drafting call in `brain.js` that returns `{ subject, body }`, not through
  the say/actions reply format. The model gets the contact's name only. Any email address in
  the request or in a later edit instruction is removed before the model sees it. The model's
  output is never parsed for addresses.
- The request, its edits and the draft stay out of the conversation history, long-term
  memory and conversation exports. The bubble may say "Draft ready for Clement." and nothing
  more.

### The draft card and approval

- **A draft card beside the bubble (cmc's pick).** The draft opens in its own small card next
  to Ai-01, showing to (contact name and address), subject and body, with Send, Don't send
  and Edit. The card stays until it is answered, replaced by a new email request (only one
  draft at a time), or 5 minutes pass. Ai-01's bubble keeps working as normal meanwhile:
  replies, reminders, hub notices, post/open offers and quiet mode neither close the card
  nor wait behind it, and the card does not hold back `hubFree`. Hiding Ai-01 or quitting
  drops the draft, and nothing is sent.
- **Approval words (revised in review):** the email is approved only by a click on Send, or by
  typing or saying "send it" or "send the email" while the card is open. **A bare "yes" (or
  "ok", "sure") never sends an email.** "Post it" stays the hub courier's word.
  **Change to the courier:** today `desk.js` `POST_ONLY` and the courier's yes accept "send"
  and "send it" for a hub post. Those words come out of the post offer, so "send it" means
  only the email. "Post it" and a plain yes still answer a post offer. While no draft card is
  open, "send it" with a post offer showing gets a short fixed hint ("Say 'post it' to post
  that.") rather than posting. Don't send / "don't send it" drops the draft.
- **Changing a draft:** Edit on the card, or a line that starts with an edit phrase while the
  card is open ("change it…", "make it…", "say … instead", "add …", "don't mention …"),
  redrafts it. The new draft replaces the card's contents and needs its own approval. Send is
  disabled while a redraft is being written. Every other line is ordinary chat. The exact
  phrase list is the builder's call, kept narrow.

### Approval bound to the exact draft (added in review)

- The main process holds the pending draft: `{ draftId, revision, contactId, address (as
  resolved when drafted), subject, body, createdAt }`. The renderer shows it but never sends
  its own copy of it.
- An approval carries `draftId` and `revision`. Main sends only if all of these hold:
  - the ids match the pending draft;
  - it is within its 5 minutes;
  - the contact still exists with the same address;
  - it has not already been sent or dropped.
  Otherwise the approval is refused with a fixed sentence, and nothing is sent.
- Main marks the draft as sending before the SMTP call and clears it after, so a double
  click, a typed and a clicked approval, or a retry can't send it twice. If a send fails it is
  not retried by itself. cmc can ask again.

### Sending and logging

- `send({ to: contactId, subject, text, attachments? })` in main accepts only a contact id,
  never a raw address. Alerts will call it later. The approval rule lives in the chat flow,
  not inside `send`, so a future alert path makes its own rule.
- Result: "Sent to Clement." or a fixed refusal ("I couldn't send it: the mail login was
  refused." / "…the mail server couldn't be reached." / "…the connection wasn't secure.").
- **Logging (revised in review):** no raw SMTP reply, password or address in the console log,
  the speech debug log or any other log. A send logs only a result class (sent, auth, network,
  tls, refused) and the contact id.
- **Voice:** spoken output never reads an address aloud except the spell-out when adding a
  contact. That spell-out goes to cloud voice synthesis only if a cloud voice is the one set,
  and if it is, the card shows the address instead and Ai-01 says "Check the address on the
  card." Speech-to-text transcripts of an add-contact line aren't written to the debug log.

## Left to the builder

- The draft card's exact look and placement (a second small window or a part of the existing
  one), within the rule that it sits beside the bubble and lasts.
- The exact wording of requests that match ("email", "send an email to", "mail") and of the
  fixed sentences.
- The sign-off line and the From display name (ask cmc in the room).
- The exact cap on contacts and on the length of the subject and body.
- Session split across roadmap sessions, tests, and the CHANGELOG and release notes.

## Test plan outline

All tests use made-up values (example.com, example.org), never a real mailbox.

- Unit: contact add/rename/remove/normalize, the address check, request matching, refusal
  for an unknown name, adding a contact never approves a send.
- Unit, approval state machine: approve, drop, replace, time out, a redraft needs a new
  approval. A bare yes never sends. "Send it" doesn't post to the hub. Other bubbles don't
  close the card.
- Unit, binding: a stale revision, an unknown draft id, an expired draft, a changed or removed
  contact and a second approval are all refused. A double approval sends once.
- Unit: the drafting call never receives an address, from the request or from an edit.
  Nothing from a draft reaches memory, history or export.
- Unit: the password save is refused on a `basic_text` or unknown backend. The transport
  options always have `secure: true` or `requireTLS: true`, and never turn off certificate
  checks.
- Unit: the send wrapper refuses anything but a contact id. Errors and logs carry no secrets
  or addresses.
- Manual on cmc's machine, with cmc's yes: enter cmc's own mailbox in the app, add a test
  contact, confirm and send a test email, and check that it arrives (and not in spam) with
  the right From and subject. Then do an on-demand draft, an edit and a send.
