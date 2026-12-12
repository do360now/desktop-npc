# S01: Test harness and reply validator

**Milestone:** M1 Reliable daily driver · **Size:** M · **Ideas from:** gpt-6.1-sol
(bounded validator), Mistral Large (golden tests, prompt versions)

## Goal

Give the project tests, and put every model reply through one strict check before it
can be remembered or acted on. Every later session relies on both.

## Before you start

1. If `docs/roadmap/` and `scripts/hub.mjs` aren't committed yet, this is the first
   session: create the branch (`git switch -c roadmap`) and commit them, together with
   the `.env` line in `.gitignore`, as "Add the Ai-01 roadmap", before anything else.
   Check `git status` doesn't list `.env`.
2. Read `src/brain.js` in full (about 300 lines): `REPLY_SCHEMA`, `parseReply()`,
   `think()`, and how `history` is filled.
3. Read `play()` in `src/renderer/npc.js`: it clamps some values, but after the reply has
   already gone into history.

## Plan

### 1. Test runner

- Add `"test": "node --test"` to `package.json` scripts. Node's built-in runner finds
  `**/*.test.js` (and `.mjs`) and needs no dependency. Node 20+ is already required.
- Create `test/`. Tests are CommonJS (`require`), like the rest of `src/`.

### 2. A reply module: `src/reply.js`

Move `parseReply()` out of `brain.js` into `src/reply.js` and add validation. Export:

- `LIMITS`: `{ maxActions: 8, maxSayChars: 600, minNext: 15, maxNext: 180, defaultNext: 45 }`
- `ACTION_TYPES`: `['move', 'jump', 'wave', 'spin', 'leave']`
- `extractJson(raw)`: today's tolerant extraction (strip `<think>…</think>`, take the
  outermost `{…}`), returning the parsed object or `null`.
- `validateReply(obj, { kind })` → `{ ok: true, say, actions, next, fixes: [] }` or
  `{ ok: false, reason }`. Rules:
  - `say` must be a string, or the reply is unusable. Trim it. If it's longer than
    `maxSayChars`, cut it at the last sentence or word boundary before the limit and
    add a fix note.
  - `actions`: not an array → `[]`. Drop entries that aren't objects or whose `type`
    isn't in `ACTION_TYPES` (fix note). For `move`, `x` and `depth` must be finite
    numbers; clamp to 0..1; if either isn't a number, drop the action. Other types get
    `x: 0, depth: 0`. Keep at most `maxActions`.
  - `leave` is allowed only on user turns (`kind` is `typed` or `heard`); the prompt
    already says so, now the harness enforces it.
  - `next`: finite number → clamp to 15..180; otherwise `defaultNext`.
  - Speech survives when only the movement was bad: a reply with good `say` and bad
    actions is still `ok`.
- `parseReply(raw, opts)`: `extractJson` then `validateReply`. Returns the validated
  reply or `null`, like today, so `think()` barely changes.

`brain.js` then uses `parseReply` from `./reply.js`, and stores in `history` only the
**validated** reply (it already stores the parsed one; make sure it's the validated one
after your change). Log the `fixes` with `console.warn('[reply]', …)` so they're
visible in development.

### 3. Prompt version

Add `const PROMPT_VERSION = 1;` to `brain.js` and export it. Bump it whenever `SYSTEM`,
`JSON_HINT`, `REPLY_SCHEMA` or `describe()` changes (rule 7 in the roadmap README).

### 4. Golden fixtures

`test/fixtures/replies/*.json`, each `{ "name", "kind", "raw", "expect" }` where `raw`
is a model's raw text and `expect` is the validated result or `null`. Cover at least:

- clean JSON; JSON in a ```json fence; JSON after chatter; `<think>` tags before JSON
- missing `say`; `say` not a string; empty object; refusal-like plain text; empty string
- unknown action type; `move` with `"x": "left"`; `NaN`/`1e309`; negative depth
- 50 actions; a 5,000-character `say`; `next_check_seconds` of `-5`, `99999`, `"soon"`
- `leave` on a tick (dropped) and on a typed turn (kept)

`test/reply.test.js` loads every fixture and compares. Record the prompt version the
fixtures were written for in `test/fixtures/PROMPT_VERSION` and make a test fail if it
doesn't match `brain.PROMPT_VERSION`, so changing the prompt forces a fixture review.

### 5. A brain test with no network

`test/brain.test.js`: replace `globalThis.fetch` with a stub that returns a canned
OpenAI-style response, call `brain.think(event, body, rt)` with a `compat` runtime
(`{ id: 'local', kind: 'compat', baseUrl: 'http://stub/v1', model: 'm' }`), and check:
the reply is validated, `history` gets exactly one exchange, `remember: false` leaves
history alone, and a 400 response makes it retry with the next `response_format`.
Restore `fetch` after each test. `brain.forget()` between tests.

## Try it

`npm start`, type to Ai-01 a few times, let it tick. Nothing should behave differently;
the console may show `[reply]` notes.

## Done when

- [ ] `npm test` runs the fixture and brain tests and passes.
- [ ] `src/reply.js` holds parsing and validation; `brain.js` uses it; only validated
      replies reach `history` and the renderer.
- [ ] `PROMPT_VERSION` exists and the fixture-version test guards it.
- [ ] The app still runs as before.

## Out of scope

Changing the prompt, the schema, error handling or the renderer. Those come in S02-S04.

## Handoff notes

Say in the handoff where tests live and how to add a fixture: every later session that
touches the prompt or replies will need it. Next session: **S02**
(`sessions/S02-turn-lifecycle.md`).
