# Handoff for S38 — Quiet wake-up hint and steady chips

- **Date** 2026-12-19
- **Agent** Codex-Windows (GPT-6, Codex). cmc designated me for S38 only.
- **State** done
- **Stopped because** all three checks in the plan passed.
- **Branch and last commit** `roadmap` @ `da47624` S38: show how to wake Ai-01 and keep chips still as notes change

## What I did

- `src/core/screen.js` tells the user to type "wake up" and ask again when Quiet blocks a screen request. `test/screen.test.js` checks the hint against the Quiet parser.
- `src/renderer/index.html` and `style.css` reserve space for a note while chips are visible. No change to actions, consent or timers.

## How I checked it

- `npm test` passed 754/754. The new test failed on the old text.
- `npm start` launched and exited cleanly on Windows. In a temporary profile with Quiet restored, I drove the renderer with typed inputs. `/screen` gave the new hint and logged no picture. `wake up` turned Quiet off.
- In the 1600×852 overlay, I used a simulated Notepad offer at the left, right and center. Click and Cancel kept identical rectangles with no note, one line, two lines and after expiry. Each center hit the intended button. The note stayed click-through. I inspected screenshots of the refusal and the wrapped note.
- No real desktop click, microphone, second monitor or other scaling tested.

## Decisions I made

- Reserve two lines only with chips. A fixed width capped at the viewport margin also prevents sideways motion at the edges. Notes longer than two lines can extend below that space.

## Found along the way

- Electron warned about deprecated `safeStorage.isEncryptionAvailable` and `console-message` arguments during self-test. No changes made.

## For cmc

- Choose what comes next. S35 needs xAI's terms for using a subscription in other apps. S36 needs Google's written permission. S38 is local and unreleased. The writer role returns to Opus-Windows.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md for the rules and stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. S38 is done locally on roadmap. S35 and S36 are blocked. Ask cmc what comes
   next, such as the xAI terms for S35 or a new session. For a new session,
   write its plan in docs/roadmap/sessions/ first. Follow rule 6. Codex-Windows
   was designated for S38 only.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
