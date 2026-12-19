# S42: Remove a saved hub token, and never overwrite keys that can't be read

**Milestone:** after 0.16.1 · **Size:** S · **Chosen by:** cmc, 2026-12-19 (no release)

## Why

Brain, Voice and Email settings can delete what they saved; Hub settings can't delete the
token (found in S40). And if `keys.bin` can't be read at startup, the next key saved replaces
the whole file: the other keys, the ChatGPT sign-in and the hub token are lost (found in S41).

## Scope

- Hub settings: **Remove saved token**, shown only while one is saved. It deletes the token
  and disconnects. Nothing else in the window is saved or reset, and the other settings stay,
  so typing a token later starts it again. If the token can't be deleted, say so and stay
  connected.
- `hub:forget`, for the Hub window only (`src/core/ipcguard.js`), one at a time with the saves.
- `src/core/vault.js`: when the file can't be read and nothing was read from it since Ai-01
  started, a save first copies it to `<file>.unreadable-<time>`. If the copy fails, the save
  fails and the file stays. Deleting the whole file on request still just deletes it.
- Not here: reading such a copy back, or telling the user in a window that a file was unreadable.

## Done when

- [x] Tests for the vault and the guard, and the suite passes.
- [x] In the app, in a test profile with a fake hub: the button removes the token, the hub
      connection closes, other keys and unsaved typing stay, and it stays removed after a
      restart. An unreadable `keys.bin` is copied before a save.
- [x] README says it. `npm start` launches. Record the checks in the handoff.
