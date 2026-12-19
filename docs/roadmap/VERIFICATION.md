# Verify the email draft card

Run from the repository root with Node 22 and the locked dependencies installed.
The Node tests need loopback listeners. They work with Electron binary downloads
skipped. A cancelled test or nonzero exit needs investigation even if zero tests failed.

```sh
node --version
node --test test/doctor.test.js
node --test test/smoke-email.test.js
npm test
```

For the separate desktop check, use a development checkout with the pinned Electron
binary installed and a working sandbox and display. Run `npm run smoke:email` on a
desktop or `xvfb-run -a npm run smoke:email` on Linux with Xvfb and xauth.
A missing display or binary, a timeout or a privacy failure exits nonzero. Record
the UI as **unverified** in that case. Keep the Electron sandbox enabled.

The command creates its own temporary home and `AI01_PROFILE`, starts the mock on
a free IPv4 loopback port and loads the app through a test entry point in `scripts/`.
It uses synthetic contacts, an in-memory vault and a recording transport. It never
needs a key, real model, mailbox, hub, microphone or camera. No setup in the app
is required. The runner closes the app and mock and removes its own profile.

| Action | Required evidence |
| --- | --- |
| Cancel and replay approval | “Not sent”, closed card, no transport calls |
| Replace Ann's address in Contacts while the old card is open | Send refused on that card, no transport calls |
| Approve twice during a held send | “Sending...” then “Sent to Ann.”, one call matching the displayed recipient, subject and signed body |
| Reject the next send | Login refusal, closed card, one attempt, replay refused |

Keep only the exit status and sanitized summary. The check inspects the rendered
fields, four redacted requests, email outcome events and process and renderer logs.
The mock may receive drafting instructions with addresses removed. Both checks
reject addresses and fake credentials. The log check also rejects the synthetic
subject and body markers, greeting and build announcement, even as separate lines.
These checks cover the fixture text. They cannot detect arbitrary paraphrases.

The desktop check exercises the real preload and main handlers. Tray navigation uses callbacks,
and device permissions, live mail, native key storage and packaged builds remain
separate checks. Do not enable them for this run.
