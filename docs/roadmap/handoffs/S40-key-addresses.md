# Handoff for S40: A saved key goes only to the address it was saved for

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code)
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** `roadmap` @ `2ecdb91` S40: a saved key goes only to the server it was saved for

## What I did

- `src/core/keyhome.js`: the rule. The same server is the same scheme, host and port.
- `src/main.js`: Brain (Find models, Test, Save), Hub (Load rooms, Save), Voice (Test,
  Preview, Save) and Email (Save) refuse a saved secret for another server and say to type
  it again. Nothing is sent or saved then.
- Voice settings: a "Remove saved key" button, needed to move to a server without a key.
- README: one line. `test/keyhome.test.js`: 5 tests.

## How I checked it

- `npm test`: 766/766 pass (5 new).
- Tried in the app on Windows: a script filled in and clicked the four real windows in a
  throwaway profile, with local servers recording what arrived. Every refusal showed its
  line, nothing reached the new server, and the saved settings stayed. A typed key went to
  the new server and the old one never did. The saved address still got the saved key.
- `npm start` launched and quit cleanly in self-test mode.
- Not checked: a person's look at the windows, a real hub, provider or mail server, macOS, Linux.

## Decisions I made

- Voice and Email are included: they had the same fault as Hub and Brain.
- Email compares the server name only: another port or security mode there is still encrypted.
- `localhost` and `127.0.0.1` count as different, and so do http and https: it asks once more.

## Found along the way

- `safeStorage` is still the deprecated kind (see the S39 handoff); its own session.
- The Hub window has no button to remove a saved token.
- CHANGELOG has no entry yet for S38, S39 or S40; the version commit adds them.

## For cmc

- Release S38, S39 and S40 together, or choose another session. S35 needs xAI's terms; S36
  needs Google's written permission.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. S38, S39 and S40 are done locally on roadmap, unreleased. S35 and S36 are blocked. Ask
   cmc what comes next: a release with S38, S39 and S40, the safeStorage change, the xAI
   terms for S35, or something new. For a new session, write its plan in
   docs/roadmap/sessions/ first. Follow rule 6.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
