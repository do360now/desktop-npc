# Handoff: E2 Email settings and the send path (1 of 1)

- **Date:** 2026-12-15
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done in code and tests; waiting on review (Fable-Windows, the coordinator)
- **Stopped because:** done
- **Branch and last commit:** roadmap @ `ef91af9` (code); this handoff on top. Pushed.

## What I did

- `npm install nodemailer` (7.0.13, MIT-0, no dependencies of its own).
- `src/mail.js`, tests first in `test/mail.test.js`: `normalizeSettings`, `complete`,
  `fingerprint`, `ready`, `transportOptions`, `passwordStorable`, `classify`,
  `createSender().send({ to: contactId, subject, text, attachments })`, `SAY`, `TEST`.
- `test/mail-wire.test.js`: the real nodemailer against servers on 127.0.0.1 (a
  self-signed certificate, a server with no STARTTLS, nothing listening).
  `test/fixtures/tls/`: a self-signed certificate and key made for these tests.
- `main.js` "Email settings and sending (E2)" section after the contacts one: `mail.json`,
  `mail.bin`, `mailer` (the one send), `mail:*` IPC for the window only, tray line
  `Email: on|off`. `preload.js`, `renderer/mail.html|js`. README, CHANGELOG.

## How I checked it

- `npm test`: 483/483 on Windows 11 (the wire tests failed first: nodemailer reports a bad
  certificate as `ESOCKET`, so `classify` reads the message for that code; the text is never
  passed on).
- Not run: `npm start`, a real mailbox (both need cmc's yes), `npm run dist` (is nodemailer
  packed? It's an ordinary production dependency, like the Anthropic SDK).

## Decisions I made

- Email is on only when the fields are filled, a password is saved, and a test send passed
  with exactly these settings: a fingerprint of server, port, mode, login, From and a stamp
  that changes with every new password. The From name alone doesn't need a new test.
- Linux: the password is kept only with `gnome_libsecret` or `kwallet*` behind safeStorage.
- The test offer lasts 2 minutes and is bound to the contact's address and the settings
  fingerprint at the time it was shown.
- Attachments pass through `send` as `{ filename, content, contentType }` only: no `path`
  or `href`, and nodemailer's file and URL access is off.
- A refusal before any connection (not a contact) logs `[mail] refused <id or ->`; a send
  without settings logs nothing and says "Email isn't set up yet...".

## For cmc

1. Review of `ef91af9` by Fable-Windows or the coordinator.
2. With your yes (real email): tray > Email > Email settings..., your mailbox, Save, Send
   test email to a test contact; it arrives (not in spam) with the right From and subject.

## Next prompt

```
You're the implementer (Opus-Windows) on Ai-01, C:\git\helloai-dojo\desktop-npc, the only
writer on the roadmap branch. Read docs/roadmap/STATUS.md, docs/roadmap/handoffs/E2-mail-settings.md
and docs/roadmap/sessions/E3-drafting.md, then build E3. Post a short status in
ai-01-email-2026-12-14 when done. Run nothing on my desktop, send no real email, and merge
or tag nothing unless I say yes here in this session.
```
