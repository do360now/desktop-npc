# S17: Long-term memory and conversation export

**Milestone:** M5 · **Size:** M · **Ideas from:** Fable (notes file the model writes
to itself, privacy controls), Mistral Large (export)

## Goal

Ai-01 remembers what matters (the user's name, what they're working on, what they like)
across restarts and fresh conversations, and the user can see and erase every bit of it.
The user can also export a conversation.

## Part 1: memory

### Reply shape

- `REPLY_SCHEMA` gains `remember: string` (in `required`, for strict mode); `""` almost
  always. The prompt: use it only for durable facts the user would expect a companion to
  remember, one short sentence, never anything seen through the camera, never secrets,
  passwords, health or money details unless the user explicitly asks to remember them.
- `src/reply.js`: trim to 140 characters; drop it on `tick`, `back` and (S21) `hub`
  events, so only things the user said can create memories. Bump `PROMPT_VERSION`; add
  fixtures.

### Storage

- `src/memory.js` (main process): `userData/memory.json`, a list of
  `{ id, text, at }`, at most 40 notes. Adding: normalise (lowercase, collapse spaces) and
  skip near-duplicates (same normalised text, or one contains the other); when full,
  drop the oldest.
- The system prompt gets a block, rebuilt each call:
  `Things you remember about the user (from earlier conversations):\n- …`
  If there are none, leave the block out.
- "Start a fresh conversation" clears the conversation, **not** the memory. Changing
  brain doesn't clear it either.

### Controls (tray)

- **What Ai-01 remembers...**: a window (`src/renderer/memory.html`) listing notes with
  dates, a delete button on each, "Forget everything" (with a confirmation in the window,
  not a system dialog), and a short privacy note.
- **Remember things** checkbox, on by default: when off, `remember` is ignored and the
  block isn't sent.
- With a cloud brain, the notes go with every request: say so in the window and in the
  README's privacy section.

## Part 2: export

- Tray **Export conversation...**: a save dialog (Markdown or JSON) with the current
  conversation from `brain.js` history: timestamps, who spoke, what was said, actions in
  brackets. Text only; it never contained pictures or clipboard content (S09).
- The window or dialog warns that the file contains personal conversation.

## Tests

`test/memory.test.js`: cap, de-duplication, oldest-out, the prompt block, disabled
memory, `remember` dropped on ticks. Export formatting from a canned history.

## Try it

Tell Ai-01 your name and something you're working on, quit, restart, ask "what do you
remember about me?". Open the memory window, delete one, ask again. Export and read the
file.

## Done when

- [ ] Memory persists across restarts, capped and de-duplicated; only user turns create
      it.
- [ ] The memory window shows, deletes and erases everything; the checkbox disables it.
- [ ] Export works.
- [ ] Privacy notes in the window and README; tests pass; `PROMPT_VERSION` bumped.

## Handoff notes

S18 stores reminders the same way: mention the storage helper you wrote. Next session:
**S18** (`sessions/S18-reminders-chips.md`).
