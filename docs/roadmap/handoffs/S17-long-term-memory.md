# Handoff: S17 Long-term memory and export (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done (cmc's by-hand check pending)
- **Stopped because:** done
- **Branch and last commit:** roadmap @ 4b49779 S17: long-term memory and conversation export

## What I did

- Reply shape: `remember` (required; `""` almost always). `reply.js` collapses spaces,
  trims to 140 chars and drops it on any non-user turn (`tick`, `back`, later `hub`).
  `PROMPT_VERSION` 7; every fixture expects `remember`, plus 8 new `remember-*` fixtures.
- `src/core/memory.js` (UMD, pure): `add`, `remove`, `clean`, `promptBlock`, cap 40,
  oldest out, near-duplicates skipped.
- **Storage helper for S18:** `src/store.js` → `jsonStore(file, fallback)` with
  `load()` (fallback merged under, survives a missing or broken file) and `save(value)`
  (write `.tmp`, then rename). `memory.json` = `{ enabled, notes: [{ id, text, at }] }`.
- `brain.js`: `useMemory(fn)` gives the block; `systemPrompt()` rebuilds it on every call
  (all three providers). A full `transcript` (up to 1000 turns, cleared by `forget()`) feeds
  `conversation()` for export. Fresh conversation and brain changes keep memory.
- `main.js`: `loadMemory`/`rememberNote` (only when `result.ok` and memory is on); tray
  items **Export conversation...**, **Remember things**, **What Ai-01 remembers...**;
  `memory:*` IPC; `src/renderer/memory.html/.js`.
- `src/core/transcript.js`: Markdown and JSON export; silent ticks are left out, and the
  warning is in the file and in the save dialog's title.
- README: tray rows, privacy bullets, file table.

## How I checked it

- `npm test`: 244/244 (new `test/memory.test.js`, 12 tests).
- Live with qwen3:8b (Node, real Ollama): name and project kept; a bank PIN not kept;
  ticks keep nothing; after `forget()` it answered "you're working on a desktop robot app".
- App, throwaway profile, driven over DevTools: a typed turn wrote `memory.json`; the
  seeded note loaded at startup; memory window screenshot; Delete, then Forget everything
  (confirmation in the window) emptied the file; Remember things off → nothing kept; Export
  (save dialog stubbed) wrote the Markdown above.
- Not checked by hand: clicking the real tray items, the real Windows save dialog, a
  JSON export from the app, a cloud brain's warning in the window (logic only).

## Decisions I made

- Past replies in history show `remember: ""`: seeing its own notes there, qwen3:8b
  copied the last note on every turn and missed new facts. The notes reach it through
  the block instead. Fixed it in the live test.
- A longer note that contains an older one replaces it ("…a robot." → "…a robot called
  Ai-01."); a shorter or equal one is skipped.
- Export uses a separate full transcript, not the trimmed history (15 exchanges / 3
  ticks would have made the export useless). Text only; clipboard and picture turns show
  as `[shared their clipboard]` / `[showed a picture]`.
- The terminal logs only "[memory] kept a note", never its text.
- The cloud warning in the window shows when either the main or the idle brain is not
  Ollama / local server (notes go with ticks too).

## Found along the way

- With the PIN message, qwen3:8b went silent (`say: ""`) rather than answering; a model
  quirk, not touched.

## For cmc

- Tell Ai-01 your name and what you're working on, quit, restart, ask "what do you
  remember about me?". Tray > What Ai-01 remembers...: delete one, ask again.
- Tray > Export conversation...: save once as .md and once as .json, and read them.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S18 only: docs/roadmap/sessions/S18-reminders-chips.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
