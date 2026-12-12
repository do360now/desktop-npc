# Handoff: S06 Release pipeline (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** blocked
- **Stopped because:** blocked on cmc: the GitHub account is locked for billing, so no
  Actions job starts
- **Branch and last commit:** roadmap @ 6aca147 S06: release pipeline (CI, tag-driven release, notes, signing doc)

## What I did

- `package.json`: electron `45.7.0`, electron-builder `26.18.0`, `@anthropic-ai/sdk`
  `^1.20.0` (the lockfile's versions); `dist` and `dist:mac` pass `--publish never`.
- `.github/workflows/ci.yml`: Node 22, `npm ci`, `npm test`, every push and PR.
- `.github/workflows/release.yml` on `v*` tags: `check` (tag minus any `-suffix` must
  equal `package.json` version) → `windows` (test, `npm run dist`) and `mac` (test,
  `npm run dist:mac` with `CSC_IDENTITY_AUTO_DISCOVERY=false`, fails if
  `build/ai01-listen` wasn't built) → `release`: `SHA256SUMS.txt`, `gh release create`
  with `docs/release-notes/<tag>.md` (falls back to the tag without its suffix, then
  `--generate-notes`); a tag with a hyphen is `--prerelease`. No third-party actions
  beyond GitHub's own checkout/setup-node/upload/download-artifact.
- `docs/release-notes/v0.4.0.md`, `docs/signing.md` (parked), README Install links
  `releases/latest` and mentions the Mac Open Anyway path and Apple-silicon-only build.

## How I checked it

- `npm ci && npm test` (93/93) `&& npm run dist` on Windows: `Ai-01-Setup-0.4.0.exe`.
  The packaged `dist/win-unpacked/Ai-01.exe` started (`AI01_SELFTEST` picture checked)
  and its `--doctor` gave 8 OK, 2 skip.
- Workflows parse (js-yaml); tag check and notes choice simulated in bash. No actionlint.
- Pushed `roadmap` and tag `v0.4.0-rc.1` (cmc agreed). CI run 48969562687 and Release run
  48969562692 failed before any step: "The job was not started because your account is
  locked due to a billing issue." So no release exists yet and the workflows are unproven.
- Not checked: running the installer (would replace cmc's installed copy); the Mac build.

## Decisions I made

- Mac build is the runner's arch only (arm64); no Intel build. Notes and README say so.
- Release notes add "System Settings > Privacy & Security > Open Anyway" for macOS 15,
  where right-click > Open no longer always works.
- The `check` job runs first so a wrong tag fails before 20 minutes of builds.

## Found along the way

- macOS arm64 runs only signed code; electron-builder should ad-hoc sign when no
  identity is found, but nobody has opened a CI-built dmg yet. Verify on a Mac.
- `npm ci` on Node 24/npm 11 warns that `electron-winstaller`'s install script isn't in
  `allowScripts`; the build still works.
- `npm audit`: 12 advisories (11 moderate, 1 high) in build-time dependencies.

## For cmc

- Fix the GitHub billing lock (github.com > Settings > Billing), then on
  github.com/do360now/desktop-npc/actions open the **Release** run for `v0.4.0-rc.1`
  and choose **Re-run all jobs**. A session can then check the pre-release and its URL.
- Run `dist/Ai-01-Setup-0.4.0.exe` (or the rc.1 download) once: it installs and starts.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S07 only: docs/roadmap/sessions/S07-helloai-page.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
