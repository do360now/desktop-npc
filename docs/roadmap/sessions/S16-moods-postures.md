# S16: Moods and postures

**Milestone:** M5 Alive · **Size:** S-M · **Ideas from:** Neon (moods, drag dangle,
glances, a low-power pose), Fable (sit when away)

## Goal

Ai-01 shows how it feels without saying it: a few eye expressions chosen by the model,
plus local reactions that cost no model calls: dangling when picked up, glancing at the
cursor, sitting down when the user is away.

## Plan

### 1. Mood from the model

- `REPLY_SCHEMA` in `src/brain.js` gains `mood`, an enum:
  `neutral | happy | curious | sleepy | surprised | concerned`.
  OpenAI's strict `json_schema` mode requires **every** property to be in `required`, so
  add it to `required` too, and tell the model `neutral` is the usual answer. Update
  `JSON_HINT` to show it.
- `src/reply.js` (S01): unknown or missing mood → `neutral`, without failing the reply.
- The system prompt: one or two lines on what moods are for (subtle, mostly neutral,
  never a substitute for words when the user asked something).
- Bump `PROMPT_VERSION`; add fixtures (missing mood, unknown mood, each valid mood).
- The renderer keeps the mood for 20 s or until the next reply, then eases back to
  neutral.

### 2. Draw it: `src/sprite.js`

Ai-01's face is one big cyan lens, so expressions live in the lens and head:

| Mood | Look |
| --- | --- |
| neutral | today's lens |
| happy | lens narrowed from below (a smile shape), a small hop is optional |
| curious | lens slightly larger, head tilted one pixel |
| sleepy | lens half-closed (lid line), slower breathing |
| surprised | lens wider, brief upward jolt |
| concerned | lens narrowed from above |

Add `pose.mood` and `pose.look` (−1, 0, 1: where the lens highlight sits) to `draw()`.
Keep the front, side and back facings consistent. Combine correctly with S10's status
colours and S14's lens glow (mood shapes the lens; status sets its colour; glow its
brightness).

### 3. Local reactions (no model calls)

- **Held** (`st.held` in `npc.js`): a dangling pose: arms up, feet together, a small sway
  from the drag speed; surprised lens. On drop: a little bounce, then neutral.
- **Cursor glance**: the overlay receives mouse movement even when click-through
  (`setIgnoreMouseEvents(true, { forward: true })`). When the pointer is within about
  two body-widths and Ai-01 is idle, shift `pose.look` toward it, at most every 300 ms.
- **Resting** (`setResting()` hook left by S08): when presence is `away`, Ai-01 sits
  (a seated pose: knees bent, body lowered 4-5 pixels), lens dimmed, slow breathing.
  Stands up when the user's back, before any `[back]` greeting.
- Optionally tell the brain about being dragged, but only as a line in the **next**
  event's note ("The user picked you up and moved you a moment ago."), never as an
  event of its own.

## Tests

`test/sprite.test.js`: every mood × facing renders a buffer of the right size; held and
seated poses render; moods change lens pixels. `test/reply.test.js`: mood fixtures.

## Try it

Ask questions that should produce different moods; pick Ai-01 up and swing it; move the
cursor near it; lock the screen for 20 minutes or temporarily lower the S08 threshold to
see it sit. Ask cmc whether it reads as alive and not fidgety.

## Done when

- [ ] Mood is in the schema, validated, drawn and fades back to neutral.
- [ ] Dangle, glance and sitting work without any model call.
- [ ] Fixtures and sprite tests pass; `PROMPT_VERSION` bumped.

## Handoff notes

S18 adds props (a clock, an envelope) to the same sprite: describe how you structured
the pose options so props fit. Next session: **S17** (`sessions/S17-long-term-memory.md`).
