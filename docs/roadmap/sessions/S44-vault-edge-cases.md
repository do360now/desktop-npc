# S44: Edge cases from the re-review of S43

**Milestone:** after 0.16.1 · **Size:** S · **Chosen by:** cmc, 2026-12-19 (review pasted in the session)

## Why

The review confirmed S43's four fixes and found three edge cases. The release waits for the first.

1. `existsSync` also says no on a disk or permission error, so the vault thinks nothing is
   saved, and S40's protection is bypassed again.
2. If the doctor renews the ChatGPT sign-in while a sign-out waits to write, the new sign-in is
   deleted here but the old token is the one revoked: the new one stays valid at OpenAI.
3. Two processes clearing the same abandoned lock can delete a lock just taken, and lose a save.

## Scope

- `src/core/vault.js`: the file is absent only when reading it says `ENOENT`. Anything else is
  "could not be read".
- `src/chatgpt.js`: a sign-out removes exactly the sign-in it will revoke; if another one is
  stored by then, it takes that one.
- `src/core/vault.js`: each change makes its own claim file, `<file>.lock-<pid>-<random>`, and goes
  ahead only when no other running process has one. Nobody deletes a name that can be taken again.

## Done when

- [x] A regression test for each, each failing on S43's code.
- [x] Real processes that keep meeting abandoned locks lose nothing.
- [x] In the app, in a test profile: a disk error at startup, then the steps of the first finding.
- [x] `npm test` passes and `npm start` launches. Record the checks in the handoff.
