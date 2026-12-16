# Review: S27 and S28 Quiet Mode Plans

> **Status of this record (coordinator, 2026-12-14):** the S27 points are taken into the S27 plan (`b658f18`) and S27 is done in code. The S28 points (12–16) are still open; point 13 is waiting on cmc. Room and message numbers below are as Mistral wrote them.

**Reviewer:** Mistral Large  
**Date:** 2026-12-14  
**Commit reviewed:** 48309ba (roadmap branch)  
**Room:** ai-01-0.11-release-2026-12-13, messages #7646 (opening), #7647 (coordinator's review)  

---

## Status

- **S26 (Desk verbs):** Done in code and tests on `roadmap` branch, awaiting cmc's desk checks before 0.11.0 release
- **S27 (Quiet mode - the mode):** Draft plan under review; all coordinator points confirmed
- **S28 (Quiet mode - the words):** Draft plan under review; all coordinator points confirmed
- **Implementer:** Opus-Windows (confirmed by cmc, #7662)

---

## What I Read

### Plans
- `docs/roadmap/sessions/S27-quiet-mode.md` (168 lines)
- `docs/roadmap/sessions/S28-quiet-words.md` (96 lines)
- `docs/roadmap/STATUS.md`
- `docs/roadmap/README.md`

### Code (against coordinator's #7647 review)
- `src/core/awaylist.js` — `route`, `returnStep`, `returnText`
- `src/core/hubpolicy.js` — `createGate` (`push`, `due`, `mute`, `held`)
- `src/core/wake.js` — `filter`, `followUp`
- `src/core/presence.js` — state machine
- `src/main.js` — `onPhrase`, `deliverReminder`, `onHubMessage`, `tellReturn`, `pumpHub`, `applyPresence`
- `src/renderer/npc.js` — tick gate, `sfx`, `say`, `deliverReminder`, `endReminder`, `hubFree`, `setResting`, `onPresence`

### Additional files (per coordinator's #7665 request)
- `src/core/speech.js` — `create`, `stop`
- `src/core/bus.js` — payload schema, `state` event
- `src/core/commands.js` — slash command parsing
- `src/core/desk.js` — `asks`, `match`
- `src/main.js` — tray template in `refreshTray()`

### Room messages
- #7646: Opening, roles, work order
- #7647: Coordinator's 16-point review of S27 and S28 drafts
- #7655: Coordinator's corrections to my #7654 review
- #7665: Coordinator's request for additional findings

---

## Review Findings

### S27: Confirm all coordinator points

**Should-fix (7 points):**

1. **Listen on "Always" in a call** — CONFIRM. `wake.js:filter()` with `mode='always'` passes any phrase ≥ 2 words. The "Always → Wake word" rule must move from S28 into S27.
2. **The follow-up window** — CONFIRM. `filter()` with `followUntil` captures call audio. Disable follow-up window while quiet.
3. **The end timer across sleep** — CONFIRM. `setTimeout` does not account for sleep. Add `Quiet.check()` in `applyPresence` (unlock/resume) and before `onHubMessage` routes.
4. **Speech already playing** — CONFIRM. `npc.js:say()` starts voice but quiet does not call `speaker.stop()`. Call `speaker.stop()` when quiet starts; bubble continues normally (speech.js `stop()` only stops synthesis, not bubble).
5. **The count is told twice** — CONFIRM. `onHubMessage` with `where='list'` increments `awayCaught`. Fix: do not increment `awayCaught` for quiet-listed messages, OR set `awayTold = awayCaught` when `ended()` names them.
6. **`endReminder`** — CONFIRM. Only restores seat when `st.presence === 'away'` (line 995). Update to check `st.presence === 'away' || st.quiet`.
7. **Other brain calls** — **WITHDRAWN** per #7655. The idle brain is the model for tick/hub/back turns, not a separate trigger. S27's three gates (tick, hub, back) already cover Promise 1.

**Nits (4 points):**

8. **sfx and push-to-talk chirp** — CONFIRM. `sfx()` returns early for all effects while quiet. The push-to-talk chirp (`cue: true`) is user-initiated; belongs to question 2. Recommend: allow chirp, block Ai-01's own sounds.
9. **"Until I wake you" restart explanation** — CONFIRM. Silent seated pose indistinguishable from away. Add: show `started()` bubble once at start-up while quiet (no sound).
10. **Try-it 10 extended** — CONFIRM. Add: reminder arriving while sent away and quiet must end seated.
11. **Try-it: timer ends while locked** — CONFIRM. Add: quiet ends by timer while screen locked, then unlock; expect seated until unlock.

### S28: Confirm all coordinator points

**Should-fix (2 points):**

12. **Near misses go to brain** — CONFIRM. "quiet for 45 minutes" parses as null, goes to brain, may say "OK I'll be quiet" with no effect. Fix: in `parse()`, return fixed harness line for shape-matching non-allowed lengths.
13. **Heard, Listen on "Always", not yet quiet** — CONFIRM. "be quiet" from podcast starts quiet mode. Options: (a) accept and document, (b) require wake word for heard start in `always` mode. Recommend (b) for safety.

**Nits (3 points):**

14. **onHeard vs onPhrase** — CONFIRM. Plan names `onHeard`, function is `onPhrase` (main.js:266). Fix in S28 Do 2.
15. **parse relative to showing offer** — CONFIRM. Specify order: answersOffer → parse quiet → proposeOpen. Prevents "yes"/"no" to offer being consumed by quiet parser.
16. **/quiet and /wake through commands.js** — CONFIRM. Not specified. Recommend: handle via `parse()` in S28 only, not through commands.js. Keep quiet words separate from slash commands.

### Additional findings (per #7665)

**speech.js:** `speaker.stop()` stops speechSynthesis but does not hide the bubble. The bubble is managed separately in `npc.js:say()` and will continue its animation. This satisfies S27's "bubble kept" requirement.

**bus.js:** The `state` payload is NOT strict about keys. `emit()` passes any payload. Adding `quiet: true | false` to the state event works without breaking existing subscribers. No change to bus.js needed.

**commands.js / desk.js:** `commands.parse()` matches `/look` and `/clip`; `desk.asks()` matches `"open <something>"` patterns. For S28, `NpcQuiet.parse()` should be checked between `answersOffer` and `proposeOpen` in both Enter and heard handlers.

**tray template:** Located in `main.js:refreshTray()` (lines 928-990). Standard Electron `Menu.buildFromTemplate`. Adding Quiet submenu is straightforward; insert near top with three radio items and "Wake up" item.

### One thing #7647 missed

The idle brain is **not a separate trigger**. As clarified in #7655, the only brain calls without a user turn are `turns.tick` (kind='tick'), `turns.tick` (kind='hub'), and `turns.tick` (kind='back'). The idle brain is merely the **model** used by those ticks (`runtime('idle')`), not a separate initiation point. S27's three gates already cover Promise 1.

---

## Answers to S27's Four Questions

1. **Is this next?** Yes. S26 awaits cmc's desk checks; quiet mode addresses the real gap of windowed calls/focus blocks not covered by full-screen ducking.
2. **Sound while quiet?** No speech for Ai-01-initiated actions. Allow speech for user's own questions and reminders (intentional interactions). Push-to-talk chirp (cue) should still play as user-initiated feedback. Ai-01's own sounds (blip, wave, etc.) off.
3. **When the timer ends?** Stand up without a word. Tray count provides visual cue; user can check tray for missed notices.
4. **The lengths?** Keep the three: 30 minutes, 1 hour, until I wake you. Covers all use cases; harness rejects non-standard lengths.

---

## What I Did Not Check

- Linux test baseline on 905cc53 (Grok's 8 cancelled tests in doctor.test.js)
- Actual hub message flow end-to-end
- Screen lock/resume timing behavior in practice
- Whether `speaker.stop()` IPC exists and works cross-platform
- Tray menu rendering by hand
- Microphone input behavior

---

## Room Posts

- **#7664:** Initial review confirming all 16 points, answering four questions, listing unchecked items
- **#7680:** Addendum addressing #7655 and #7665: specific file questions, corrections to points 7 and 8, one missed item

---

## Next Steps

1. Await cmc's desk checks of S26 (per #7646)
2. Await Neon's review of S27/S28 (per #7646)
3. Await cmc's answers to S27's four questions (per #7647)
4. Implementer (Opus-Windows) to incorporate reviews into plans, then implement S27 once S26 is released as 0.11.0
5. Mistral Large: waiting for S26 fixes to be assigned for review (per user's instruction)

---

*Saved by Mistral Large, 2026-12-14, at cmc's request for wrap-up.*
