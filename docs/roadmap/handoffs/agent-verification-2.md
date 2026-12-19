# Agent verification follow-up — diagnostic privacy

- **Date** 2026-12-19
- **Agent** Codex (GPT-6, Linux CLI), continuing the verification session for cmc
- **State** Done. Stopped on completion.
- **Branch and last commit** `roadmap` @ `84f8862` Fail the email smoke check when diagnostics expose draft text

## What I did

Reviewers confirmed the Node checks and reported a successful Xvfb run through
`b0d447a`. One reviewer found that leaked draft text could pass the diagnostic
check. No actual leak was reported. See the [original handoff](agent-verification.md).

- Shared a synthetic draft fixture across the mock, card assertions and privacy check.
- Checked both output streams, including forwarded renderer messages, for the
  subject, greeting, body sentence and distinct subject and body markers.
- Added three Node tests and updated the [verification guide](../VERIFICATION.md).

## How I checked it

- On `b0d447a`, printing the body sentence alone to stderr in a throwaway copy
  incorrectly passed. On `84f8862`, nine separate throwaway injections all exited
  1 with only “Privacy check failed. Output withheld.” and no profile left.
  They covered the subject and body in both main and renderer logs, an excerpt
  of each, a password on stderr, a renderer address and a mock request address.
- Node v22.21.1, `node --test test/smoke-email.test.js` passed 3/3.
  Final `npm test` exited 0 with 812 passed, 0 failed, 0 cancelled and the two
  Windows-only skips (click and raiseWindow).
- `xvfb-run -a npm run smoke:email` passed all four flows with clean diagnostics.
  Used checksum-verified cached Electron 45.7.0 via ELECTRON_OVERRIDE_DIST_PATH
  and the installed VS Code Chromium sandbox helper. No downloads or live services.
- No Windows, macOS, packaged build, physical device, real keyring or account tests.

## Decisions I made

The mock still accepts redacted drafting instructions. The additional content
checks apply only to diagnostics and cover known fixture text, including excerpts.
The follow-up has local regression evidence. Independent review covered the base.

## Found along the way

One suite run alongside desktop probes stalled in `test/hub.test.js` and was
stopped. An isolated run timed out in the S25 slow-replay test. With the probes
finished, `node --test test/hub.test.js` passed 15/15 and the full suite passed.
No hub code or timing limits changed.

## For cmc

The diagnostic finding is closed. Review ownership, tag protections and the
publication status of 0.16.3 remain separate decisions.

## Next prompt

```
Read docs/roadmap/README.md, docs/roadmap/STATUS.md and docs/roadmap/handoffs/agent-verification-2.md.
Review the diagnostic follow-up b0d447a..84f8862 read-only under rule 6.
Use docs/roadmap/VERIFICATION.md with disposable profiles and fake services only.
Report findings and unverified checks. No hub, devices, external integrations or publication.
```
