# S06: Release pipeline

**Milestone:** M2 · **Size:** M · **Ideas from:** Fable, gpt-6.1-sol

## Goal

Pushing a version tag builds the Windows installer and the Mac disk image on GitHub and
attaches them, with checksums and notes, to a GitHub Release. The helloai.com page (S07)
then links to "latest release" and never goes stale.

The repo is `https://github.com/do360now/desktop-npc`. **Pushing and tagging are cmc's
call:** prepare everything, then ask.

## Plan

### 1. Reproducible builds

- `package.json` lists `electron`, `electron-builder` and `@anthropic-ai/sdk` as
  `"latest"`. Pin each to the version in `package-lock.json` (exact versions for
  electron and electron-builder, a caret range for the SDK). CI uses `npm ci`.
- Make sure `npm run dist` and `npm run dist:mac` never try to publish: add
  `--publish never`.

### 2. CI on every push and pull request

`.github/workflows/ci.yml`: `ubuntu-latest`, Node 22, `npm ci`, `npm test`.
(Electron's binary download can be skipped there with `ELECTRON_SKIP_BINARY_DOWNLOAD=1`.)

### 3. Release on tags

`.github/workflows/release.yml`, on `push: tags: ['v*']`:

- job `windows` on `windows-latest`: `npm ci`, `npm test`, `npm run dist`, upload
  `dist/Ai-01-Setup-*.exe`.
- job `mac` on `macos-latest`: `npm ci`, `npm run dist:mac` (the runner has the Xcode
  command line tools, so the Listen helper is built), upload `dist/*.dmg` and
  `dist/*.zip`.
- job `release` (needs both): download the files, write `SHA256SUMS.txt`, and create
  the release with `gh release create "$GITHUB_REF_NAME" --notes-file …` (the `gh` CLI
  is on GitHub's runners; use `GITHUB_TOKEN` with `permissions: contents: write`).
  Avoid third-party actions where `gh` can do it.
- Fail the release if the tag doesn't match `package.json`'s version.

### 4. Release notes

`docs/release-notes/v0.4.0.md` for the first release, which the workflow uses when a
file for the tag exists. Each must say plainly:

- the installers are **not code-signed**: what SmartScreen and macOS will show, and how
  to get past it (the wording already in the README);
- macOS is lightly tested; Linux isn't supported;
- Ai-01 needs a brain: Ollama by default, and "Check my setup" (S05) helps.

### 5. README

Replace "There are no ready-made downloads yet" with a link to the latest release, keep
the unsigned warnings, and keep "Build from source" equally prominent.

### 6. Signing: prepare, don't do

Add a short `docs/signing.md`: what Windows signing (a certificate, `CSC_LINK` and
`CSC_KEY_PASSWORD` secrets) and Mac notarisation (an Apple Developer account,
`APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`) would need, and the switches
to flip in `package.json` (`signAndEditExecutable`, `notarize`). Signing is parked until
cmc decides to pay for the accounts.

## Try it

- Run `npm ci && npm test && npm run dist` locally on Windows; the installer installs
  and Ai-01 starts.
- Check the workflows' syntax (`gh workflow view` after a push, or
  [actionlint](https://github.com/rhysd/actionlint) if available).
- Ask cmc whether to push the branch and run the release. A safe first run is a
  pre-release tag such as `v0.4.0-rc.1`, marked `--prerelease`.

## Done when

- [ ] Versions pinned; `--publish never`; CI workflow runs tests.
- [ ] Release workflow builds both platforms and creates a release with checksums and
      notes (proved by a test tag, if cmc agreed to push).
- [ ] README install section matches reality.
- [ ] `docs/signing.md` written.

## Handoff notes

Record whether a test release ran, and its URL. If cmc didn't want to push yet, mark
"blocked on cmc: push and tag" in STATUS.md, but S07 can still go ahead using the
"latest release" URL. Next session: **S07** (`sessions/S07-helloai-page.md`).
