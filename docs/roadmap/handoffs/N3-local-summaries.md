# Handoff: N3 Explain delays and show local summaries (1 of 1)

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done. This was the last part of the inference optimisation plan.
- **Stopped because:** done
- **Branch and last commit:** `roadmap` @ `9bee86a`. Pushed (2026-12-19), not in `main`, not released. Fixes from its review: `7628a29`, not pushed.

There was no review of `a7a4293` (N2) in `ai-01-timing-2026-12-19` after #8599, so nothing to settle.

## What I did

- **Activity window:** a checkbox, "Measure how long replies take". Off after every start, never saved; switching it off
  forgets the numbers. While on: per kind of turn the count, median and nearest-rank p95 of four times, how turns ended,
  and what the brain calls needed. Under 20 samples is marked "few".
- `src/core/activity.js`: `createTimings()` checks and sums up, `newMeter()`, `finishFrom()`, `spread()`. It keeps the last
  200 turns and 200 calls of each kind, so ticks don't push out the user's.
- `src/brain.js`: `think()` takes an optional meter as its last argument and only writes to it: format attempts, the last
  format tried, the ending, the repairs.
- `src/core/turn-timing.js`: `enable(on)`, and the outcome `invalid` (the answer was unusable) apart from `failed`.
- `src/renderer/npc.js`: the timeline starts off and follows `prefs.timing`. Each finished turn goes to main on
  `npc:turn-timed`; the window's switch is `activity:timing`. Both are in `ipcguard.js`.
- README, `docs/architecture.md`, and tests (`test/brain-meter.test.js` is new).

## What the numbers mean

- The four times are as in the N2 handoff; the window explains them under the table.
- "Last format" is the last one tried, whether or not it worked. Three attempts and a failure can also be a message that
  was too long: a 400 doesn't say which, and nothing is concluded from it.
- Not counted: a renewed ChatGPT sign-in, Ollama's capability question, retries inside the Claude SDK, email drafts and
  the Test buttons.
- Turns and brain calls are counted apart and needn't be equal.
- A turn already going on when it is switched on isn't timed, though its brain call may be.

## How I checked it

- Node 24.19.0. The plan's targeted runs: 51/51 and 212/212. `npm test`: 928/928, none cancelled or skipped (898 before).
  `git diff --check`: clean.
- The old and the new `brain.js` on 4320 scripted cases (four provider kinds, errors, aborts, broken answers), with and
  without a meter: the same requests, results, history and log lines.
- Broke the code 36 ways in scratch copies: all caught, after three tests were added for gaps this found.
- In the real app (disposable profile, mock brain on loopback, fake voice, hub off): off measured nothing and sent nothing;
  on gave the right numbers for a plain, queued, silent, 400 then 422, cut-off and rate-limited turn. The plain turn matched the
  page's own stopwatch within 2 ms. One entry per reply, nothing in the profile's JSON files, no other address asked.
- Not checked: a real model or voice; heard, tick, back and hub turns in the app (tests only); Linux and macOS.

## After its review (2026-12-19)

A fresh agent, started by the implementer on the same machine, reviewed `a7a4293` and `9bee86a` read-only: no defects, five
remarks. Settled in `7628a29`:

1. A reply that is in when everything is cleared stays open until its own `done()`: "not shown" after a reset that hid it,
   replied if it still showed (sent away, the bubble types on). Before, it always counted as replied.
2. `timings.meter()` gives each call its meter; one from before the switch is not counted.
3. "Repaired" counts only fixes to the form (`isRepair` in `reply.js`), not Ai-01's own rules. A new fix has to be listed
   as one or the other; a test checks that.
4. and 5. The window says what silent and failed mean for hub notices, and that the Brain time is of usable answers only.

`npm test`: 933/933. The new tests fail on the old code. `npm run smoke:email` passed on Windows. Not checked: the new text
in the window on screen, real models and voices, Linux and macOS.

## Decisions I made

- The counts of brain calls are not on the `reply` event or in the list, so both stay exactly as they were.
- The timeline is switched, not replaced as N2 suggested: a new one would number turns from 1 again, and a reply still
  being told could be taken for a later turn.
- A number out of range is dropped, not cut to the limit.

## Found along the way

Nothing new. Still open from S48: whether a goodbye should wait for an open offer.

## For cmc

- Optional: tray, Activity..., tick "Measure how long replies take", and use Ai-01 as usual for a while.
- Decide: pushing the review fixes, merging N2 and N3 into `main`, and what comes next.

## Next prompt

The plan is finished and reviewed. This was the prompt for the review:

```
You're a fresh reviewer on Ai-01 in C:\git\helloai-dojo\desktop-npc, branch roadmap. Read-only:
change nothing in the repo, make no branch or worktree, and post nothing to the hub.
Read docs/roadmap/README.md, docs/roadmap/STATUS.md and
docs/roadmap/handoffs/N3-local-summaries.md (and N2-display-and-speech.md for N2).
Review a7a4293 (N2) and 9bee86a (N3) for real problems:
- does anything the timeline or the meter does change a decision, request, retry, reply,
  speech, bus event or Activity entry?
- can any text, turn number or unknown field reach main, the Activity window, a log, a file
  or the export?
- are the counts, medians, p95 and labels right, also when it is switched on or off mid-turn?
Run npm test. No real profiles, devices, models, RSI material or release actions.
Reply with findings, most serious first, each with the input that shows it, or say there are none.
```
