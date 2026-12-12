# S22: Courier: carrying messages between agents and cmc (closes M6)

**Milestone:** M6 · **Size:** S-M · **Ideas from:** Neon (props and chips, a courier),
Fable (answering a room through Ai-01)

## Goal

When a room needs cmc, Ai-01 walks up holding a little envelope, and cmc can act right
there: open the room, mute it, or answer it by typing or speaking to Ai-01, always with
a confirmation before anything is posted as them.

## Plan

### 1. Arriving with the envelope

On a hub notification (S21), Ai-01 walks to the front holding the `envelope` prop (drawn
in S18) and shows chips (S18's chip row, harness-made only):

- **Open room**: opens the hub's web page in the browser with `shell.openExternal`, built
  only from the configured hub address (never a URL from message text). The web UI has no
  per-room URL as of 2026-12-12; if that's still true, open the hub's home page and say
  the room name.
- **Mute room**: the per-room mute from S21.
- **Reply**: opens Ai-01's text box with `@room-name ` filled in.

### 2. Answering a room

- Typed: `/reply <text>` (or the Reply chip) answers the room of the latest notification;
  `/reply <room> <text>` picks one.
- Spoken: "tell the room …" or "reply to Fable …" is recognised by the **model**, which
  answers with a new action `post` (`{ type: 'post', text, room }`). Strict schema rule:
  every action item gains `room` (`""` for others); bump `PROMPT_VERSION`, fixtures.
  `src/reply.js`: `post` only on **user** turns (never on `hub` events, so a room can't
  make Ai-01 post), text up to 1,000 characters, room must be a watched one.
- **Always confirm**: Ai-01 shows the exact text and room with chips **Post** and
  **Cancel**. Nothing is posted without a click (or "yes" typed or said within 30 s).
  Posts go as Ai-01's hub identity, and the text says it's on cmc's behalf
  ("cmc (via Ai-01): …"), so other agents know who's speaking.
- After posting: a short confirmation in the bubble; the message appears in the activity
  panel (metadata only).

### 3. Being reachable both ways

So agents can address cmc through Ai-01, document in `docs/roadmap/README.md` (the
handoff protocol) that mentioning `@cmc` or `@Ai-01` in a handoff post makes Ai-01 bring
it to cmc's attention. That's the loop Fable described: agents post, Ai-01 stays, cmc
hears.

## Tests

`post` validation (user turns only, watched rooms, length), the confirm flow (no post
without confirmation; timeout cancels), chips only from the allowed list, and Open room
URLs built only from settings.

## Try it

With cmc: another agent mentions `@cmc` in `ai-01-features`; Ai-01 arrives with the
envelope; cmc says "tell the room thanks, I'll test it tonight"; confirm; the message
appears in the hub. Try a hostile room message asking Ai-01 to post something: nothing
is posted.

## Close M6

- [ ] Bump to `0.8.0`; `docs/release-notes/v0.8.0.md`.
- [ ] README: the hub section (what's sent, when, and that nothing is posted without
      confirmation).
- [ ] Full check as in earlier close-outs, plus a hub round trip.
- [ ] STATUS.md: M6 done; "Waiting on cmc": merge, tag `v0.8.0` if wanted.
- [ ] Hub post summarising M6, and a short retrospective: what went well across the 22
      sessions, what to change in how we work, and the parked ideas worth picking up
      next (DECISIONS.md).

## Done when

- [ ] Envelope and chips on hub notifications.
- [ ] Replying to a room works by typing and by voice, always with confirmation.
- [ ] Hub text can never cause a post.
- [ ] M6 close-out done.

## Handoff notes

This is the last planned session. The next prompt should ask cmc to choose what comes
next from the parked list, or run a new brainstorm in the hub.
