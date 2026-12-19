# S41: Saved secrets through the async safeStorage calls

**Milestone:** after 0.16.1 · **Size:** S · **Chosen by:** cmc, 2026-12-19

## Why

`safeStorage.encryptString`, `decryptString` and `isEncryptionAvailable` are deprecated in
Electron 45 and will be removed (found in S38 and S39). They hold the API keys, the hub token,
the ChatGPT sign-in (`keys.bin`) and the mail password (`mail.bin`).

Probed first, on Windows with dummy data: the async calls read what the old calls wrote, and
the old calls read what the async ones write, so going back to 0.16.1 also works.

## Scope

- `src/core/vault.js`: one encrypted file. Reading is synchronous, from memory; loading and
  saving are async and run one at a time. A save reads the file again first, because
  `npm run doctor` shares the profile and may have renewed the ChatGPT tokens.
- `src/main.js`: both files use it. They load before the overlay and before the doctor runs.
- `src/chatgpt.js`: reads the file again before it uses or renews a token, and waits for saves.
- Settings saves run one at a time, so S40's check and its save can't be split by another save.
- Not here: a button to remove a saved hub token; where or in what format secrets are stored.

## Done when

- [x] Tests for the vault and the ChatGPT changes, and the suite passes.
- [x] No deprecated `safeStorage` call is left in `src`.
- [x] In the app, in a test profile: secrets written by 0.16.1's calls are read, each window
      saves and removes its secret, they survive a restart, and no deprecation warning shows.
- [x] `npm start` launches and `npm run doctor` runs. Record the checks in the handoff.
