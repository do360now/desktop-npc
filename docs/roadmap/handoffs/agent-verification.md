# Handoff for the 18 December agent verification plan

- **Date** 2026-12-19
- **Agent** Codex (GPT-6, Linux CLI), designated by cmc for this session only
- **State** Done. Stopped on completion.
- **Branch and last commit** `roadmap` @ `94bade6` Document consent checks and release permission decisions
- **Base** `8d0bf482049aa4740f716064ecd9da6f2d5193d5` (main, cached origin/roadmap, package 0.16.3, local tag v0.16.3). The draft reviewed 0.13.0. STATUS records that earlier release. S46 predates the 0.16.3 merge. Publication unverified.

## What I did

- `93b078b` keeps the doctor mock alive until abort with a bounded guard. Production timeouts unchanged.
- `bc97c44` registers the existing metadata-only email outcome on the strict bus, with a regression test.
- `adf8ba5` adds [desktop verification](../VERIFICATION.md) through the overlay, preload, main and Contacts using only fake services.
- `94bade6` adds [review criteria](../../../REVIEW.md). CI and release workflows unchanged.

## How I checked it

- `node --version` v22.21.1. Baseline `node --test test/doctor.test.js` exited 1 (5 passed, 9 cancelled, 0 failed). `npm test` with loopback exited 1 (799 passed, 9 cancelled, 0 failed, 2 skipped). Restricted sandbox reported file totals instead (doctor 0/1, full 55/63, 0 reported cancellations, both exit 1). Seven other files needed loopback (listen EPERM).
- Fixed doctor command passed 14/14 three times, then again after the control. Only in a throwaway copy, 3000 ms vs 2000 ms guard failed the timeout-specific assertion (exit 1, 13 passed, 1 failed, 0 cancelled, last case ran).
- `npm test` after doctor exited 0 (808 passed, 2 skipped). After the bus fix, `npm test` and `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm test` exited 0 (809 passed of 811, 0 failed or cancelled, 2 Windows-only skips for click and raiseWindow).
- `node --test test/doctor.test.js test/bus.test.js test/e2e-brain.test.js test/drafts.test.js test/mail-wire.test.js` passed 48/48.
- `xvfb-run -a npm run smoke:email` passed twice on the final harness. Used ELECTRON_OVERRIDE_DIST_PATH with checksum-verified cached Electron 45.7.0 and the installed VS Code Chromium sandbox helper in the temporary runtime. Isolated `npm start` with AI01_SELFTEST showed Ai-01 and the online greeting, exit 0.
- Cancel showed “Not sent”. Replacing Ann's address in Contacts caused a refusal at approval. Zero attempts. Double approval showed “Sending...” then “Sent to Ann.” One exact message. Login refusal closed the next card after one attempt and rejected replay.
- Four redacted drafts, clean diagnostics. Separate throwaway runs injected a password in stderr, an address in the renderer console and an address in a mock request. All exited 1 with output withheld and profiles removed. No display also exited 1 as unverified.
- Not checked on physical devices, Windows, macOS or packaged builds. Microphone, camera, real keyrings, accounts, models and hub excluded. No remote actions.

## Left to do in this session

None. Independent review remains pending.

## Decisions I made

- Used a fresh worktree after fast-forwarding local roadmap from `032af4e` to the verified base. The plan forbids hub posts.
- Kept the test entry point in scripts outside release files. Captured checked UI text instead of retaining images of addresses.

## Found along the way

- The first UI run to reach delivery recorded one success, then main threw “unknown bus event: email” and the overlay reported nothing sent. cmc approved the small fix above. The regression test failed before it and passed after.

## For cmc

Choose review owners and v* tag restrictions in REVIEW.md. Confirm the status of 0.16.3 separately before any release decision.

## Next prompt

```
Review the agent verification changes on roadmap from 8d0bf48 through 94bade6.
Read docs/roadmap/README.md, STATUS.md, handoffs/agent-verification.md and REVIEW.md.
Follow rule 6. Use only disposable profiles and fake services per docs/roadmap/VERIFICATION.md.
Report findings and unverified checks. No hub, devices, external integrations or publication.
```
