# Handoff: S06 Release pipeline (2 of 2, independent verification pass)

- **Date:** 2026-12-12
- **Agent:** mistral-vibe (Mistral Vibe, Vibe CLI)
- **State:** blocked (unchanged from S06 handoff 1 of 2)
- **Stopped because:** blocked on cmc: GitHub account locked for billing, so no Actions job
  starts; the release for tag `v0.4.0-rc.1` cannot run until that is fixed and the Release
  run is re-run
- **Branch and last commit:** roadmap @ 8a8986e Hand off S06 (blocked on GitHub billing) and
  mark S07 next — note this commit and this handoff are local only, not pushed

## What I did

No code changes: 6aca147 already implemented all of S06 and 8a8986e already wrote the
handoff and STATUS row. cmc's prompt asked for S06, so I re-verified every "Done when"
box of `sessions/S06-release-pipeline.md` against the current tree instead of re-doing them.

## How I checked it

- `npm test`: 93/93 pass.
- `npm run dist` on this Windows PC: built `dist/Ai-01-Setup-0.4.0.exe` (+ blockmap),
  exit 0, `--publish never` in effect (no publish attempted). SHA256 of the exe:
  `06edea5f…ad254c`.
- Packaged app starts: `AI01_SELFTEST=/tmp/ai01-pkg-selftest.png dist/win-unpacked/Ai-01.exe`
  exited 0 and wrote the PNG.
- Pins match `package-lock.json` exactly: electron 45.7.0, electron-builder 26.18.0,
  @anthropic-ai/sdk ^1.20.0 (lock 1.20.0). Both workflows parse with js-yaml; simulated
  the `check` job's tag logic (v0.4.0 and v0.4.0-rc.1 match 0.4.0; v0.5.0 correctly fails).
  No actionlint available locally.
- GitHub state via API (no `gh` CLI here): tag `v0.4.0-rc.1` exists on origin at 6f8de1e
  (pushed; cmc approved). Releases list is empty — consistent with the billing lock, since
  the Release run for the tag failed before any step (see handoff 1, runs 48969562687 /
  48969562692). cmc's "push v0.4.0-rc.1" for this session was therefore already satisfied;
  I pushed nothing.
- Not checked: the installer itself (would replace cmc's installed copy), the Mac build,
  and the live release (blocked on billing).

## Left to do in this session

Nothing. S06 stays blocked on cmc; S07 (helloai.com page) is next and can use the
`releases/latest` URL already in the README.

## Decisions I made

- Treated "do S06" as "verify S06", like the S05-2 pass: the work is committed on
  `roadmap`; this session changed no code.
- Did not push: the only outward action cmc approved (tag v0.4.0-rc.1) was already on
  origin. `8a8986e` and this handoff commit are local-only until cmc says to push.
- This session ran as mistral-vibe although README rule 6 names claude-opus-5.5 sole
  implementer; cmc's prompt authorized this session. No code was changed.

## Found along the way

- Another session's commit `8a8986e` landed on `roadmap` while this session ran (same
  one-implementer-rule caveat as in the S05-2 handoff for 6aca147).
- `dist/` also holds a stale `Ai-01-Setup-0.3.0.exe` from an earlier build; `dist/` is
  gitignored, harmless.

## For cmc

- Fix the GitHub billing lock, then on github.com/do360now/desktop-npc/actions re-run the
  Release run for `v0.4.0-rc.1`; a later session can check the pre-release and its URL.
- Push `roadmap` when you want 8a8986e and this handoff on origin (not pushed by me).
- Run `dist/Ai-01-Setup-0.4.0.exe` once: it should install and start.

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
