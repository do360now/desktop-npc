# S40: A saved key goes only to the address it was saved for

**Milestone:** after 0.16.0 · **Size:** S · **Chosen by:** cmc, 2026-12-19

## Why

Found in S39. Change the address in the Hub or Brain window and press Load rooms, Find
models, Test or Save, and the saved token or key is sent to the new address. A typing
mistake or a bad copied address is enough to give it away. The speech service key (Voice
settings) and the mail password (Email settings) follow a changed address the same way.

## Scope

- One pure rule, `src/core/keyhome.js`: the same server is the same scheme, host and port.
  A different path is still the same server; http instead of https is not.
- Brain (Find models, Test, Save), Hub (Load rooms, Save) and Voice (Test, Preview, Save):
  when the server changed, a key is saved and none is typed, main refuses with a line that
  says to type it again. Nothing is sent and nothing is saved.
- Email: Save refuses when the server name changed and no password is typed. Another port
  or security mode on the same server is fine: both modes are encrypted.
- An address that is emptied may be saved. Filling it in again asks for the key.
- Voice settings gets a "Remove saved key" button: without it nobody could move from a
  cloud service to a local server that needs no key.
- Not here: how keys are stored, or the deprecated `safeStorage` calls.

## Done when

- [x] Tests for the rule, and the suite passes.
- [x] In the app, in a test profile, with listeners that record what arrives: each window
      refuses a new address without a key, nothing reaches it, and the saved settings are
      unchanged; a typed key goes through; the saved address still works.
- [x] README says it. `npm start` launches. Record the checks in the handoff.
