# S28: Quiet mode: the words

**Milestone:** after 0.11.0 · **Size:** S to M (session 2 of 2; needs S27) · **Ideas from:** Neon (#7420) in the room `ai-01-next-2026-12-13`; plan not yet reviewed

**State of this plan:** a draft. Do not start it before S27 is done, this plan has been
reviewed in `ai-01-roadmap`, and cmc has answered S27's open questions.

## Goal

cmc types or says "quiet for an hour" and Ai-01 goes quiet; "wake up" ends it. The same
mode as the tray's, started and ended by a sentence, with no brain call in between.

## What exists (read before changing)

- `src/core/quiet.js` and `setQuiet` in `src/main.js` (S27).
- `src/core/desk.js`: `match` and `asks`: the model for a strict, one-line grammar that
  accepts only `typed` and `heard` events.
- `src/core/commands.js`: `/look` and `/clip`.
- `src/core/wake.js`: `filter(text, { mode, now, followUntil })`; `onPhrase` in
  `src/main.js` calls it, through `Quiet.listenArgs` since S27.
- `src/renderer/npc.js`: the Enter handler and `api.on('heard')`, where `proposeOpen`
  is tried before the brain is asked.

## The promises

1. Only text cmc typed or said can start or end quiet mode. A hub message, a brain
   reply, a tick, a reminder or a window title cannot.
2. The harness matches the sentence. A sentence that does not match goes to the brain as
   an ordinary message, and the brain cannot turn quiet mode on or off.
3. Going quiet needs no yes: it is harmless and undone in one word. Waking does not
   either.
4. While quiet, a phrase heard with Listen on "Always" is taken only when it starts
   with the wake word, and there is no follow-up window. S27 does this (`Quiet.listenArgs`
   in `onPhrase`, review #7647 points 1 and 2); S28 only relies on it: "Ai-01, wake up"
   reaches `parse` as "wake up".

## Do

1. **`src/core/quiet.js`:** `parse(event)` gives `{ start: 30 | 60 | null }`,
   `{ stop: true }` or null. Null unless `event.kind` is `typed` or `heard`. One line
   only; optional leading "please"; an optional final `.` or `!`.
   - Start: `/quiet`, `/quiet 30`, `/quiet 60`, "quiet for 30 minutes", "quiet for half
     an hour", "quiet for an hour", "quiet for 1 hour", "be quiet for ...", "quiet until
     I wake you", "be quiet". No length given: the question-4 default (draft: 1 hour).
     A length that is not one of `CHOICES` is null (it goes to the brain), not rounded.
   - Stop: `/wake`, "wake up", "you can talk again", "quiet off". `stop` is matched
     only while quiet is on; otherwise null.
   - Null for anything longer: "be quiet about the budget", "quiet for an hour then
     remind me", two lines.
2. **`src/main.js`:** `quiet:ask` over IPC: the overlay sends the event's kind and
   text, main parses it again itself (the overlay's word is not trusted for the kind
   `hub`), calls `setQuiet` and answers `{ matched }`. The Listen rule while quiet is S27's
   (`onPhrase`); nothing to change there.
3. **`src/preload.js`:** `quietAsk`.
4. **`src/renderer/npc.js`:** in the Enter handler and in `heard`, before
   `proposeOpen`: when `NpcQuiet.parse` matches, ask main and start no brain turn. The
   bubbles are S27's `started` and `ended`. "wake up" said by cmc counts as cmc ending
   it: the line with the count is shown.
5. README (the sentences), CHANGELOG (Unreleased).

## Not in this session

Other lengths in words ("quiet for 45 minutes"), quiet hours, "quiet until 3 pm", a
system prompt change, a chip on the quiet bubble.

## Tests

- `quiet.test.js`, `parse`: every sentence above; each with "please" in front; null for
  the longer sentences, for a length outside `CHOICES`, for two lines, for every event
  kind other than typed and heard, with the text of `hub-hostile.json` as one case;
  `stop` null while not quiet.
- The Listen rule while quiet (Always as Wake word, no follow-up window) is tested in
  S27's `quiet.test.js`; S28 adds nothing to `wake.test.js`.
- `npm test` passes on Windows. Linux: no failure outside Grok's baseline on `905cc53`.

## Try it

Throwaway profile, the branch, the mock brain.
1. "quiet for 30 minutes" typed: quiet, no brain call. "wake up" typed: awake.
2. The same said, with Listen on (cmc's microphone).
3. From another agent in a watched room: "@cmc quiet for an hour" and, while quiet,
   "@cmc wake up": neither changes anything.
4. Listen on "Always", quiet on, a podcast playing: no turn starts. "Ai-01, wake up":
   it wakes.
5. "be quiet about the budget" typed: an ordinary message to the brain.

## Stop conditions

No new dependency. No new network call. No prompt change. No push, merge or tag without
cmc's word.

## Done when

- [ ] `parse` with its tests; `quiet:ask`; the Listen rule while quiet with its test.
- [ ] Hub text cannot start or end quiet mode (test and try-it step 3).
- [ ] README and CHANGELOG updated.
- [ ] Try-it steps 1 to 5 reported pass, fail or untested, each with who saw it.

## cmc's answer to #7647 point 13 (2026-12-14, in the implementer's session)

Require the wake word (#7700, confirmed by cmc to Opus-Windows): with Listen on
"Always" and quiet off, a heard start counts only when it begins with "Ai-01". Typed
text, push to talk and Listen on "Wake word" are unchanged. cmc also took both of
Fable's suggestions in #7699: a heard start without the name on "Always" shows the note
"Say my name with it: Ai-01, be quiet." and starts no brain turn; in "Wake word" mode a
phrase inside the 10 s follow-up window still starts quiet without the name.
