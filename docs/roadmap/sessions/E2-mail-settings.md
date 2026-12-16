# E2: Email, part 2: mail settings and the send path

**Milestone:** email on demand · **Size:** M (session 2 of 4; needs E1) · **Design:** [2026-12-14-email-design.md](../../superpowers/specs/2026-12-14-email-design.md) · **Room:** `ai-01-email-2026-12-14`

## Goal

cmc enters their own mailbox in an Email settings window, saves the password safely, and
sends a test email to a contact after a confirmation. One send function, by contact id,
that E4 (and later alerts) use.

## What exists (read before changing)

- `src/main.js`: `loadKeys` / `saveKey` (`keys.bin`, `safeStorage`), `openSettings` and
  `src/renderer/settings.html|js` (the API-key window), the E1 contacts store and the
  tray's Email submenu.
- `src/core/contacts.js` (E1).

## The promises

1. Everything about the mailbox is a user setting: host, port, security mode, login,
   password, From address, From name. Empty on a fresh install except port 465 and the From
   name "Ai-01" (cmc, 2026-12-15). Email is off until the fields are filled and a test send
   has succeeded with those settings.
2. Two modes, both encrypted: SSL/TLS on connect (`secure: true`) or STARTTLS with
   `requireTLS: true`. No plain mode. `tls.rejectUnauthorized` is never false.
3. The password is in `mail.bin` via `safeStorage`, only when the OS really encrypts it:
   refused on Linux when `getSelectedStorageBackend()` is `basic_text` or unknown, and
   everywhere when encryption is unavailable, with "I can't keep a mail password safely on
   this computer." The password never goes back to a window; the window only learns
   whether one is saved.
4. `send({ to: contactId, subject, text, attachments? })` takes a contact id, never an
   address, and looks the address up itself. No approval rule inside it.
5. Results are fixed sentences ("Sent to <name>." / "I couldn't send it: the mail login
   was refused." / "...the mail server couldn't be reached." / "...the connection wasn't
   secure." / "...the mail server refused it."). Logs carry only the result class (`sent`,
   `auth`, `network`, `tls`, `refused`) and the contact id: no raw reply, password or
   address anywhere.
6. The test send: pick a contact, a confirmation shows the contact's name and address and
   the fixed test message; only Send test in that confirmation sends, through `send`.

## Do

1. `npm install nodemailer` (the only new dependency; check its licence and that
   electron-builder packs it).
2. **`test/mail.test.js` first**, then **`src/mail.js`** (Node, no Electron; main hands in
   `createTransport`, the contacts and the password):
   - `normalizeSettings(data)`: host, port (1-65535, default 465), mode `ssl` | `starttls`,
     login, From address (the E1 address check), From name (default "Ai-01", one line, at
     most 60), a `verified` fingerprint of the settings that passed a test.
   - `transportOptions(settings, password)`: `{ host, port, secure, requireTLS, auth, tls:
     { minVersion: 'TLSv1.2' } }`, never `rejectUnauthorized: false`.
   - `classify(error)` -> `auth | network | tls | refused` from nodemailer's `code` /
     `responseCode`, never from text that is passed on.
   - `passwordStorable({ available, backend, platform })`.
   - `createSender({ createTransport, settings, password, contacts, log })` -> `send(...)`
     with the From as `"<name>" <address>`, plain text only, attachments passed through.
3. **`src/main.js`**: `mail.json` (jsonStore, no password), `mail.bin`, IPC for the Email
   settings window (`mail:get`, `mail:save`, `mail:test-propose`, `mail:test-send`), each
   checking its sender. `mailReady()`: settings complete, password saved, verified. Tray >
   Email > Email settings....
4. **`src/renderer/mail.html` / `mail.js`**: the form, Save, and Send test email with its
   confirmation step.
5. README (Email settings, what is stored where), CHANGELOG (Unreleased).

## Not in this session

Drafting (E3), the draft card and its approval (E4), attachments in any UI.

## Tests

- `mail.test.js`: `transportOptions` for both modes always has `secure: true` or
  `requireTLS: true` and no `rejectUnauthorized: false`; `passwordStorable` refuses
  `basic_text`, unknown and unavailable; `send` refuses a raw address, an unknown id and a
  missing setting; `classify` for each class; a fake transport whose error carries the
  password, an address and a server reply: none of them reaches the result or the log.
- `npm test` passes on Windows.

## Try it (cmc's, with cmc's yes: a real email)

1. Tray > Email > Email settings...: cmc's own mailbox; Save.
2. Send test email to a test contact: the confirmation, Send test, it arrives (not in
   spam) with the right From and subject.
