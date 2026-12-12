# Handoff: S01 Test harness and reply validator (1 of 1)

- **Date:** 2026-12-12
- **Agent:** gpt-6.3-astra using Freehand v0.1.5
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** roadmap @ 30efb78 Validate model replies before playback and history, with offline Node tests

## What I did

- `src/reply.js` extracts and validates model output. `src/brain.js` passes the event kind,
  logs bounded `[reply]` notes, and sends only corrected replies to history and playback.
- Added `npm test` (`node --test`), `test/brain.test.js` (stubbed fetch),
  `test/reply.test.js` and 30 golden fixtures. No dependencies or prompt changes.
- Add `test/fixtures/replies/<slug>.json` with `{ "name", "kind", "raw", "expect" }`.
  `raw` is model text; `expect` is `{ say, actions, next, fixes }` or `null`. Auto-discovered.
  For prompt or reply-shape changes, bump `PROMPT_VERSION` in `src/brain.js` (now 1),
  review the fixtures and update `test/fixtures/PROMPT_VERSION` to match.

## How I checked it

- `npm test`: 41/41 passed on Windows Node 24 and WSL Node 22.
- Windows `npm start` in an isolated copy with identical `src/`, temporary profile and
  stubbed Ollama: two typed turns showed bubbles and wave/spin; a real idle tick's
  `leave` was dropped and Ai-01 stayed active. Checked renderer state and a captured frame.
- Not checked: real model or audio (stubbed and muted); no mic or camera used.

## Left to do in this session

Nothing. Next is S02.

## Decisions I made

- Keep diagnostics out of history and the renderer. Inspect the next stubbed request to
  test memory without exporting internal state. No change to the wire schema.

## Found along the way

- Overlapping S01 writes in this checkout were reconciled before the passing runs.
  Use one active session per checkout. Electron also warned about deprecated safeStorage API.

## For cmc

Nothing.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S02 only: docs/roadmap/sessions/S02-turn-lifecycle.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
