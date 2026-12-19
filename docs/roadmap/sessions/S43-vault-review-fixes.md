# S43: Fixes from the review of S41

**Milestone:** after 0.16.1 · **Size:** M · **Chosen by:** cmc, 2026-12-19 (review pasted in the session)

## Why

The review found four faults. The release waits for the first two.

1. A keys file that can't be read for a moment looks like "nothing saved", so S40 lets the
   address change; when the file reads again, the old key goes to the new server.
2. A ChatGPT token request that starts during a sign-out can renew and save the sign-in again.
3. Ai-01 and `npm run doctor` can overwrite each other's change to `keys.bin`.
4. Cancel does nothing while the sign-in is still reading the saved secrets.

## Scope

- `src/core/vault.js`: "could not be read" is its own state. Nothing is saved over a file in that
  state (this replaces S42's copy). A value that is the whole file (the mail password) may still
  be replaced or deleted, because the user asks for exactly that. Changes hold a lock file that
  other Ai-01 processes respect, and the file is replaced in one step.
- `src/main.js`: while the keys are unreadable, a changed address is refused in all four windows.
- `src/chatgpt.js`: no token request starts or succeeds across a sign-out. A renewal is saved only
  over the sign-in it renewed. Cancel works from the first moment.
- Not here: reconnecting the hub by itself when the file becomes readable again.

## Done when

- [x] A regression test for each of the four, each failing on the code before this session.
- [x] Two real processes writing one file at once lose nothing.
- [x] In the app, in a test profile: the first finding's steps no longer send the old key on.
- [x] README says it. `npm test` passes and `npm start` launches. Record the checks in the handoff.
