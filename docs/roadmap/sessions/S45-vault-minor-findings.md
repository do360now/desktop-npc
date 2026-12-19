# S45: The five minor findings from the S44 review

**Milestone:** after 0.16.2 · **Size:** S · **Chosen by:** cmc, 2026-12-19

## Why

The review of S44 found nothing serious and five minor things, listed in the
[0.16.2 handoff](../handoffs/post-S44-0.16.2-release.md). 1, 2 and 5 can break a promise
made in S40 or S44: a save goes through, and a secret goes only to the server it was typed for.

1. A retry for the lock reuses its claim file's name. While a scanner has that file open,
   Windows refuses the name and the save fails at once (seen under Electron, not plain Node).
2. A new secret is in use before its save has finished, so before its address is.
3. A claim file that can't be deleted blocks the doctor's saves until the app's next save or exit.
4. Deleting the mail password isn't retried when the file is held open.
5. If the settings file can't be written after its secret was saved, the new secret stays with
   the old address.

## Scope

- `src/core/vault.js`: a new claim name for every attempt; the value changes only after the lock
  is let go; a claim that can't be deleted is tried again in the background until it is gone;
  deleting the vault's file is retried like replacing it.
- `src/core/keyhome.js`, and the Brain, Voice, Hub and Email saves in `src/main.js`: the settings
  file is written first, then the secret, and only then are both used. If the first fails nothing
  has changed; if the second fails the settings file is put back.

Not in scope: how the settings files themselves are written, and a crash between the two writes.

## Done when

- [x] A regression test for each, each failing on 0.16.2's code.
- [x] Under Electron on Windows, with another program holding the claim files open: saves work.
- [x] In the app, in a test profile: a settings file that can't be written leaves address and key
      as they were, in all four windows; ordinary saves still work.
- [x] `npm test` passes and `npm start` launches. Record the checks in the handoff.
