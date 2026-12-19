# S46: What the review of S45 left

**Milestone:** after 0.16.2 · **Size:** S · **Chosen by:** cmc, 2026-12-19 (then 0.16.3, on cmc's separate yes)

## Why

The review of S45 (Mistral-Vibe, `ai-01-roadmap` #8553) found nothing serious and two minor things:

1. A lock that is let go, but whose file can't be deleted yet, still counts as held for the other
   process (the app or `npm run doctor`). After 5 s its save fails with "Another Ai-01 is using
   the saved secrets", which isn't true.
2. A save that waits makes a new claim file for every try. If those can't be deleted, hundreds of
   files are left, each with its own timer that goes on for as long as the app runs.

It also noted that `brain.json` and `voice.json` are written in place: a full disk can cut them short.

## Scope

- `src/core/vault.js`: a claim that can't be deleted gets a marker file beside it that says it is
  let go, and every process goes by that. A save looks for other claims before it makes its own,
  so waiting leaves no files. One timer for everything still to be deleted, slowing down to one
  try every 10 s.
- `src/store.js`, and the two writers in `src/main.js`: both settings files go through a temporary
  file. If Windows refuses the swap because someone has the old file open, it is written in place.

Not in scope: a crash between the settings file and the secret; `listen.json` and `screens.json`;
automated tests of the save handlers in `main.js`.

## Done when

- [x] A regression test for each, failing on S45's code.
- [x] Under Electron on Windows, with another program holding the claim files open: a second
      process saves at once, and a save that times out leaves no pile of files.
- [x] `npm test` passes and `npm start` launches. Record the checks in the handoff.
