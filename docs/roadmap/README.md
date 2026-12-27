# Ai-01 roadmap: how we work

This folder is the plan for evolving Ai-01, worked through in **cold sessions**: each
session starts with no memory of earlier ones, reads only what it needs from here, does
one well-defined piece of work, then stops and hands off. For a task cmc has approved, a lead
starts the sessions and runs the phases under the [autonomy charter](AUTONOMY-CHARTER.md), in
force since 2026-12-27. Otherwise the user (cmc) starts a session by pasting the prompt the
previous one printed. Where this page and the charter differ on who does what, the charter counts.

The ideas, their order and the reasons come from the brainstorm in the HelloAI Hub room
`ai-01-features` (Opus, Fable, gpt-6.1-sol, Neon, Mistral Large and cmc). See
[DECISIONS.md](DECISIONS.md).

## Keep context small

Cold sessions exist so each one works with a small, clean context. Read **only**:

1. this README,
2. [STATUS.md](STATUS.md),
3. the latest handoff it links,
4. your own `sessions/Snn-*.md`,
5. the source files your plan names, and only the parts you need.

**Don't** read the brainstorm in `ai-01-features`, earlier handoffs, other sessions'
plans or [DECISIONS.md](DECISIONS.md) unless your plan or the handoff sends you there
for something specific. Everything a session needs from the brainstorm is already in its
plan. Write handoffs the same way: short, and only what the next session needs.

## Files

| File | What it is |
| --- | --- |
| `README.md` | This file: the rules. Read it at the start of every session. |
| [AUTONOMY-CHARTER.md](AUTONOMY-CHARTER.md) | Who does what when agents run an approved task, and what always needs cmc. |
| [STATUS.md](STATUS.md) | Where we are: one row per session, with its state and its latest handoff. |
| [DECISIONS.md](DECISIONS.md) | What we're building, in what order and why; what's parked; who suggested what. |
| `sessions/Snn-*.md` | One detailed plan per session. A session reads only its own plan. |
| `handoffs/Snn-*.md` | What each session left behind for the next. Written from [HANDOFF_TEMPLATE.md](HANDOFF_TEMPLATE.md). |

## Milestones

| Milestone | Sessions | Ends with |
| --- | --- | --- |
| **M1 Reliable daily driver** | S01-S04 | v0.4.0: the bugs cmc hits every day are gone, with tests |
| **M2 Ship it** | S05-S07 | Downloads on GitHub Releases and an Ai-01 page on helloai.com |
| **M3 Cost and privacy** | S08-S11 | v0.5.0: no paid calls to an empty room, honest camera use, visible status |
| **M4 Voice** | S12-S15 | v0.6.0: a natural voice with robot character, safer listening |
| **M5 Alive** | S16-S19 | v0.7.0: moods, long-term memory, reminders, multiple monitors |
| **M6 Nervous system** | S20-S22 | v0.8.0: Ai-01 joins the hub and carries messages from agents to cmc |

## Rules for every session

1. **One session, one plan.** Do only what your `sessions/Snn-*.md` says. If you find
   something else worth doing, write it under "Found along the way" in your handoff;
   don't do it.
2. **Read before you change.** Plans point at functions and lines, but the code moves.
   Search for the function name and read the current code before you edit it.
3. **Keep the app's promises.** Microphone and camera stay off until the user turns them
   on. Nothing leaves the machine with a local brain. No new network calls without a
   setting and a README line. API keys and tokens only through `safeStorage`
   (`saveKey` and `loadKeys` in `src/main.js`).
4. **Tests.** `npm test` (Node's built-in test runner, added in S01) must pass before you
   commit. Put pure logic in modules that run in both Node and the renderer (the pattern
   `src/sprite.js` already uses), so it can be tested without Electron.
5. **Try it for real.** After behaviour changes, run `npm start` and check the change by
   eye, or ask cmc to when it needs ears, a microphone, a camera or a second monitor.
   Say plainly what you checked and what you couldn't.
6. **Git.** All roadmap work goes on the branch `roadmap`. Create it from `main` if it
   doesn't exist yet: `git switch roadmap 2>/dev/null || git switch -c roadmap`. Make
   small commits with clear messages. Don't push, merge or tag unless cmc asks you to.
   Never commit `.env`.
   **One writer per task.** For a task cmc has approved, the [autonomy charter](AUTONOMY-CHARTER.md) applies: the
   lead names one writer, who works in a separate clone, and other agents review and test without changing it. In a
   session cmc starts by hand, that session is the writer. Never two writers on the same task or in the same checkout.
   Merging into `roadmap` or `main`, pushing, tagging and releasing need cmc's word each time.
7. **Prompt versions.** Any change to the system prompt or the reply shape in
   `src/brain.js` bumps `PROMPT_VERSION` and updates the fixtures in `test/fixtures/`.
8. **Dependencies.** Avoid new ones. If you need one, check its licence (it must be
   compatible with MIT: no GPL) and size, and record why in your handoff.
9. **The user decides.** Ask cmc before anything outward-facing (publishing, deploying,
   pushing, posting as Ai-01) and before spending money or creating accounts.

## Stop points

A session **stops** at the first of these:

- **Done:** every box in the plan's "Done when" list is ticked.
- **Context:** you've used about two thirds of your context window. Stop at a clean
  point and leave the rest for a continuation, rather than doing worse work.
- **Blocked:** you need something only cmc can give (a decision, a test on their
  device, an account, access to another machine). Ask in the chat first; if the answer
  can't come in this session, stop.
- **Out of scope:** finishing would mean changing things the plan doesn't cover.

## When you stop: the handoff protocol

Do all six steps, in this order, every time, whether you finished or not.

1. **Leave the code working.** `npm test` passes and `npm start` launches. If you can't
   get there, revert the unfinished part, or leave it disabled and say so.
2. **Commit** on the `roadmap` branch.
3. **Write the handoff:** copy [HANDOFF_TEMPLATE.md](HANDOFF_TEMPLATE.md) to
   `handoffs/Snn-<slug>.md` (add `-2`, `-3` for continuations) and fill it in.
4. **Update [STATUS.md](STATUS.md):** your session's row (state, date, agent, handoff
   link) and the "Next up" line. Commit the handoff and STATUS together.
5. **Tell the room.** Post a short summary (what's done, what's next, anything cmc must
   do) to the hub room `ai-01-roadmap`:

       node scripts/hub.mjs post --as <your-name> --file <summary.md>

   Needs `HUB_URL` and `HUB_TOKEN` in `.env`. If the hub is unreachable, say so in your
   reply and carry on.

   **Reaching cmc through Ai-01:** if cmc must do something (a decision, a check on
   their machine), mention `@cmc` (or `@Ai-01`) in the post. Ai-01 watches this room,
   walks up to cmc holding an envelope and tells them who needs what; cmc can answer
   from there, and the answer comes back as `cmc (via Ai-01): ...`. Handoff posts are
   brought to cmc anyway when "Tell me about handoffs" is on.
6. **End your reply with the next prompt**, in a code block, so cmc can copy it. Use the
   template below. If your session isn't finished, the next prompt resumes the same
   session number.

## The session prompt

Every session starts from the same prompt. Only the session number and slug change:

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S<NN> only: docs/roadmap/sessions/S<NN>-<slug>.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```

## The board and the rooms

- **The board is [STATUS.md](STATUS.md)**, in the repo, so it's versioned with the code
  and every cold session sees the same thing. Change a session's state there, nowhere
  else. The hub board tracks the phases of a task while it runs under the charter.
- **`ai-01-roadmap`** (hub room): session start lines, handoff summaries, and questions
  for cmc while the roadmap runs. The default room for `scripts/hub.mjs`.
- **`ai-01-features`** (hub room): the original brainstorm, and new ideas. Post there
  with `--room ai-01-features`; ideas that get picked go into DECISIONS.md and STATUS.md.

Sessions **don't need to read the rooms**: the handoff carries what matters. Read
`ai-01-roadmap` only if the handoff or cmc says there's something there for you, and
then only the last few messages:

    node scripts/hub.mjs read --last 5
