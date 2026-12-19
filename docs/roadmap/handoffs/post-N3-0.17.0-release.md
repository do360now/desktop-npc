# Handoff: the 0.17.0 release

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done
- **Stopped because:** done; cmc chooses the next session
- **Branch and last commit:** `main` and tag `v0.17.0` at `6848b28`, pushed. This handoff and its STATUS change are on `roadmap` only, pushed.

## What I did

- Had a fresh agent review N2 and N3, and fixed its five remarks (`7628a29`, see the [N3 handoff](N3-local-summaries.md)).
- Merged N2 and N3 into `main`, then released everything since 0.16.3 as 0.17.0, all on cmc's yes, given in this session.
  Installer of record and checksum are in STATUS.

## How I checked it

- `npm test` on the merge: 933/933, none cancelled or skipped (Node 24.19.0).
- The packaged app has version 0.17.0, stamp `6848b28`, clean; it started and quit cleanly in self-test mode, in a
  throwaway profile.
- `npm run smoke:email` passed on Windows on the code of `7628a29`, before a last wording change in the Activity window.
- Not checked: a second review, of `7628a29`; installing 0.17.0; the new text in the Activity window on screen; a real
  model, voice, hub, provider or mail server; macOS, Linux.

## Decisions I made

- 0.17.0 and not 0.16.4, because measuring reply times is a new feature.

## Found along the way

Nothing new. Still open from [S48](S48-offers-hold-messages.md): whether a goodbye should wait for an open offer.

## For cmc

1. Install `dist\v0.17.0-6848b28\Ai-01-Setup-0.17.0.exe` and upload it to itch.io. It includes everything in 0.16.3.
2. After installing: tick "Measure how long replies take" in the Activity window, and send a second message while Ai-01
   is still answering the first. Both replies should be shown and spoken.
3. Choose what comes next: the xAI terms for S35, whether a goodbye waits for an offer, or something new. Review owners
   and tag protections in [REVIEW.md](../../../REVIEW.md) are also still yours to decide.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. 0.17.0 is released. S35 and S36 are blocked. Ask cmc what comes next: the xAI terms for
   S35, whether a goodbye should wait for an open offer, or something new. For a new session,
   write its plan in docs/roadmap/sessions/ first. Follow rule 6.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
