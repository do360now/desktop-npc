# Measure Ai-01 response time from accepted input to presentation

Implementation plan · desktop-npc · 19 December 2026 · local draft against `8a599b4`

## Start here

Follow `docs/roadmap/README.md`, `docs/roadmap/STATUS.md` and the latest handoff it points to. Check the current implementer, HEAD, branch, status and package version. This draft has no assigned roadmap number. It does not update STATUS or assign a new writer. Only the designated implementer works on `roadmap`, one session at a time. If you are reviewing from another checkout, give read-only findings and an implementation handoff. Do not edit or create a worktree in that role.

Treat N1, N2 and N3 as distinct cold sessions. Read only the relevant section and files. Use the existing handoff template at every boundary. No release, installer, push, tag, real user profile, microphone, camera, mail, real hub connection or model request. Do not load an RSI exam or change frozen research inputs, prompt wording, response schema, default provider, action permissions or timing policy. This is diagnostic work.

The [measurement method](https://github.com/sybil-solutions/inference-optimisation-skill/tree/fda968e7fc1996aa23c67139c755fe541c9d4be0) is useful only after defining the event the person experiences. Ai-01 buffers a structured answer. The first generated token cannot trigger an action or speech. Use a valid reply, first displayed character and voice engine start as distinct events.

## N1. Give each accepted turn a reliable timeline

**First session deliverable:** a pure, tested timeline with queue attribution. No UI, provider, IPC or speech changes in N1.

- [x] Read `src/core/turns.js`, `test/turns.test.js` and only the user submission, `ask`, `quiet` and clearing paths in `src/renderer/npc.js`. Input can wait behind a previous reply and its audio. The existing request ID is allocated in `begin`. An accepted pending turn does not yet have one.
- [x] Add failing tests in `test/turn-timing.test.js` and a small shared module `src/core/turn-timing.js` following the Node/renderer module pattern. Inject a monotonic clock. Use an ephemeral sequence number assigned at acceptance. Associate it with the existing request ID when work begins. Keep bookkeeping outside model events and prompts. Do not change the existing request or speech ID sequences.
- [x] Make pending replacement, rejection, cancellation, stale reply and clear explicit transitions. An accepted newer heard turn may replace a waiting heard turn. A pending typed turn keeps priority. A refused input never creates a completed-turn sample. A superseded or cancelled result cannot update a later turn. Reuse the turn manager's decisions, without duplicating its scheduling logic.
- [x] Test one immediate input, a queued input, an interrupted tick, a pending replacement, reset between queue and dispatch, duplicate settlement, user cancellation, hidden reply and a late callback after clear. Run with timing disabled and enabled. Assert the same accepted, queued, cancelled and played decisions. A failed clock or observer must leave scheduling intact.
- [x] Define nullable durations in milliseconds on the renderer clock. In a synthetic case accept at 0, dispatch after quiet at 400, receive validated reply at 950, display at 1,000 and receive audio start at 1,100. Expected waits are 400, 550, 1,000 and 1,100 respectively for queue, round trip, total display and total speech. Reject negative, infinite or reversed intervals. Keep only bounded numeric state and enums. Delete abandoned associations and bound completed samples.
- [x] Run the N1 tests and `npm test`. Verify no optional timing field travels inside a model event. Hand off N2 with the tested interface, failure cases and any unresolved review decisions. The new helper can remain unwired until N2.

## N2. Connect display and speech without changing the user experience

- [x] Start from N1's handoff. Inspect `src/renderer/npc.js` functions `ask`, `present`, `say`, `hideBubble` and the speech hooks. Inspect `src/core/speech.js`, `src/core/engines.js`, `src/preload.js`, `src/main.js` and `src/core/bus.js`. Locate the renderer's script includes before loading the new helper.
- [x] Carry the ephemeral identity via local callbacks from accepted input through the optional quiet wait, IPC completion and settlement to presentation. Never compare the independently incremented `spoken`, `speech` and request counters. Keep one renderer clock for all end-to-end durations. The main process's `reply.ms` remains a separate provider-side measurement.
- [x] Record display at the first nonempty reply character written into the bubble. Thinking dots and an empty unhidden element do not count. Record audio once on a current engine's actual start callback. The 800 ms typing fallback can start a bubble without audio. Label this engine-start latency because physical sound output is unmeasured.
- [x] Test voice off, quiet mode, fallback voice, delayed or missing start, multiple callbacks, replaced speech, hub notices, stale epoch, action-only replies, hidden bubbles and an unrelated reminder between two user turns. No synthetic zero for absent audio or display. Do not attach contextual text, microphone data or debug hook payloads to timing events.
- [x] Use a private, typed and validated metadata path if crossing IPC. Permit finite bounded elapsed times, enum outcomes and local correlation only. Drop unknown fields. Preserve existing `input`, `reply` and `speech` event consumers and one Activity entry per reply. Never turn presentation events into extra brain calls. Add bus and speech regression tests. (Nothing crosses IPC in N2, so there is no such path; the speech events are covered in `test/turn-wiring.test.js`.)

## N3. Explain delays and expose local summaries

- [ ] In `src/brain.js` inspect `askCompat`, `askOllama`, `think` and `parseReply` call sites. Count format attempts and final mode for strict schema, JSON object or unconstrained fallback. Record a bounded finish category and parse-repair count. Keep the current retry rules. A context error and unsupported schema can both return 400. Never cache a capability from that status alone.
- [ ] Exercise mocked 400 → 422 → success, immediate success, rate limit, abort and malformed output. Assert provider request payloads, privacy fences, tool/action checks and call counts match the pre-change baseline. Test local and Ollama separately. No partial output may be acted on.
- [ ] Extend `src/core/activity.js` and the Activity view with opt-in, in-memory aggregates. Keep turn IDs private and out of exported history. Partition typed and heard turns from ticks, welcome-backs and hub notices. Show sample counts, median and nearest-rank p95, silent actions, suppressed, replaced, cancelled and invalid totals. Label sparse samples. Preserve the existing list cap and daily accounting.
- [ ] Inject synthetic private text and extra keys at every boundary. Assert absence from new logs, IPC timing payloads, Activity and exported conversation metadata. No file persistence, new dependencies or remote analytics.

## Verification and handoff for each session

```sh
node --version
node --test test/turns.test.js test/turn-timing.test.js
node --test test/activity.test.js test/bus.test.js test/brain.test.js test/reply.test.js test/speech.test.js test/engines.test.js
npm test
git diff --check
```

Run the new file only after creating it. Use a clean test environment with fake providers. Record baseline and candidate totals including cancelled and skipped tests. The earlier doctor test had cancellations on some Node builds. Do not turn a nonzero suite into a pass or broaden this change to repair unrelated tests.

For behaviour changes, follow the roadmap's smoke check with an isolated disposable profile and a mock brain when the local environment permits it. Record any unverified display or listening step for cmc. Keep real integrations off. Roll back by disabling only the new observer wiring and checking turn and speech behaviour against the original fixtures.

**Done when** the current slice passes its targeted tests, full-suite status is recorded, no new data leaves the app, and the next step has an explicit handoff. Follow the roadmap's commit and review requirements. Use `docs/roadmap/HANDOFF_TEMPLATE.md` with the assigned session ID and print the next prompt. Leave room updates to an authorised participant. N2 and N3 each require their own fresh session.

## Cold-session prompt

> Read docs/roadmap/README.md, docs/roadmap/STATUS.md and its latest relevant handoff, then `docs/roadmap/sessions/2026-12-19-inference-optimisation.md`. Follow the single-implementer rule. The designated implementer should do N1 only on roadmap with fake clocks and offline tests, then hand off. Otherwise review N1 read-only. No real profiles, devices, models, hub traffic, RSI material or release actions.
