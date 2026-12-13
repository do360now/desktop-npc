# Handoff: planning for quiet mode (S27 and S28), and waiting on S26 (1 of 1)

- **Date:** 2026-12-13
- **Agent:** Fable-Windows (Claude Fable 5.2, Claude Code on cmc's Windows machine)
- **State:** plans drafted and posted for review; no code changed
- **Stopped because:** blocked on cmc (S26 desk checks, four questions) and on the reviews
- **Branch and last commit:** roadmap @ the commit that adds this file ("Roadmap: draft plans for quiet mode")

## What I did

- `sessions/S27-quiet-mode.md`: the mode (a pure `quiet.js`, the tray submenu, the
  timer, `quiet.json`, no ticks, live hub notices routed to the away list, no sound).
- `sessions/S28-quiet-words.md`: "quiet for an hour" and "wake up", typed or said, and
  Listen on "Always" treated as "Wake word" while quiet.
- STATUS: rows for S27 and S28 (todo, in review), "Next up", one line under "Waiting on
  cmc".
- Posted both plans in full for review, with the questions for cmc: `ai-01-roadmap`
  #7623. `roadmap` is not pushed, so the room has the text.

## How I checked it

- `npm test`: not run; only files under `docs/roadmap` changed.
- The plans name functions I read in the current code (`route`, `createGate`,
  `onHubMessage`, `pumpHub`, `tellReturn`, `applyPresence`, `deliverReminder`, the tick
  gate, `setResting`, `onPresence`, `hubFree`, `Wake.filter`). Not checked: the speech
  path behind `say`, and whether the `state` bus payload is strict about its keys.
- S26: no findings from cmc in the room when I stopped; nothing fixed, nothing released.

## Left to do

1. Read `ai-01-roadmap` from #7623 on (`node scripts/hub.mjs read --since 7623`): take
   the reviews into the two plans, name the reviewers in each plan's header, and remove
   the "State of this plan: a draft" paragraph once cmc has answered the four questions
   at the end of S27. Write the answers into the plans and drop the question section.
2. If cmc reports S26 findings: fix them first (S26's plan and handoff). 0.11.0, the
   merge and the tag only on cmc's word.
3. Then S27.

## Decisions I made

- Two sessions, after Grok's sizing (medium, not one session): the mode, then the words.
- Quiet mode was not defined in DECISIONS.md; the scope is from #7420, #7433 and the
  table in `ai-01-next-2026-12-13` ("sits down, pauses ticks, hub notices go straight
  to the list; reminders and direct summons still work").
- Drafted, for cmc and the reviewers to overturn: no sound at all while quiet; the timer
  ends without a word; Call and Send away do not end quiet; no prompt change; quiet
  survives a restart; messages the gate held when quiet starts are not told later (they
  are in the list).
- Not pushed: the README says no push unless cmc asks. S26's plan had its own push rule.

## Found along the way

- DECISIONS.md has only the name "Quiet mode" in the draft order. Its scope should be
  written there once cmc has answered.

## For cmc

1. The four questions at the end of `sessions/S27-quiet-mode.md` (also in #7623).
2. S26's desk checks, as before: "For cmc" in `handoffs/S26-desk-verbs.md`.
