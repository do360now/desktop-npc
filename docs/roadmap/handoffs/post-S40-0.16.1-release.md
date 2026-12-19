# Handoff: the 0.16.1 release

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done
- **Stopped because:** done; cmc chooses the next session
- **Branch and last commit:** `main`, `roadmap` and tag `v0.16.1` at `e80335c`, pushed. This handoff and its STATUS change are on `roadmap` only, not pushed.

## What I did

- Released S38, S39 and S40 as 0.16.1 on cmc's yes, given in this session. No code changed
  beyond the version. Installer of record and checksum are in STATUS.

## How I checked it

- `npm test`: 766/766 on the version commit's files; the merge has the same files.
- The build stamp inside the packaged app says `e80335c`, clean, version 0.16.1.
- The packaged app started and quit cleanly in self-test mode, in a throwaway profile.
- Not checked: installing 0.16.1; a person's look at S38 to S40; a real hub, provider or mail
  server with S40. The release notes say so.

## Found along the way

- Still open: the deprecated `safeStorage` calls (S39 handoff), and no button to remove a
  saved hub token (S40 handoff).

## For cmc

1. Install `dist\v0.16.1-e80335c\Ai-01-Setup-0.16.1.exe` and upload it to itch.io.
2. After installing: Brain, voice and hub should work as before, without typing a key again.
   If one asks for its key with the address unchanged, tell the next session.
3. Choose what comes next: the `safeStorage` change, the xAI terms for S35, or something new.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. 0.16.1 is released. S35 and S36 are blocked. Ask cmc what comes next: the safeStorage
   change, the xAI terms for S35, or something new. For a new session, write its plan in
   docs/roadmap/sessions/ first. Follow rule 6.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
