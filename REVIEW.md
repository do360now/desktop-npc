# Review before releasing Ai-01

Use the [verification guide](docs/roadmap/VERIFICATION.md). Record the commit,
Node version, test exit code, failures, cancellations and skips. Record desktop
evidence separately. A missing display leaves the UI unverified.

- **Consent.** Start with Listen, See and integrations off. Check that the overlay
  shows the recipient, subject and full body. Only an explicit approval of that
  revision can send. Cancel, hide and expiry must send nothing.
- **Stale drafts.** Check the contact ID and current address again on approval.
  Rewrites need fresh approval. Repeated approval must deliver once. Confirm
  that the displayed outcome matches the transport and a failed send never retries.
- **Local data.** Use synthetic inputs and a disposable profile. Check the mock
  requests for addresses and the logs for addresses, secrets and message text.
  Keep credentials in the app's encrypted storage. Exclude profiles, raw
  diagnostics, screenshots with addresses and local environment files from review artifacts.
- **Permissions.** Keep CI read-only, with Electron downloads skipped and
  `npm test` gating on its exit code. Keep the desktop check opt-in until a
  display runner is demonstrated. Check that Windows and macOS both run tests
  before packaging. Only the release job needs `contents: write`.

## Owner decisions pending

A pushed `v*` tag can trigger publication through the
[release workflow](.github/workflows/release.yml). Never create a test tag.
Proposed owners are cmc for publication and workflow permissions, the designated
implementer for fixes and an independent reviewer for consent and privacy.
Consider restricting creation of `v*` tags to cmc or an approved release identity,
blocking tag changes and deletion, and requiring owner review of workflow changes.
These are proposals. Verify actual protections and publication status separately.
