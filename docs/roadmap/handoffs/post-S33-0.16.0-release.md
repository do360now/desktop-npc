# Handoff: the checks of S30, S31 and S33, and the 0.16.0 release

- **Date:** 2026-12-18
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done
- **Stopped because:** done; no session is free to start
- **Branch and last commit:** `main`, `roadmap` and tag `v0.16.0` at `ab2574e`, pushed. This handoff and its STATUS change are on `roadmap` only, not pushed.

## What I did

- Asked cmc for the checks with a real model. cmc: "everything works". No code changed.
- Released 0.16.0 on cmc's yes, typed to me: S33 is its one new feature. Checksum and installer of record are in STATUS.

## How I checked it

- `npm test`: 753/753 on the version commit's files. The build stamp inside the installer's app says `ab2574e`, clean.
- cmc, by hand, with a real model: the list I gave was a private browser window, reading a window, pointing at Notepad's close button, and one click on its File menu.
- Not reported by cmc, so listed in the release notes: voice ("click it", "look at this"), a real lock, 125% and 150%, a second monitor.
- Not checked: installing 0.16.0.

## Found along the way

- cmc met "I'm being quiet, so I won't look at your screen. Wake me up first." and took it for a fault. Quiet had been on since 13:04 ("Until I wake you") and survives restarts, as designed. The refusal doesn't say how to wake it; a hint (tray > Quiet, or type "wake up") would help.
- Still open from S33: the chips move about 27 px when the note line comes or goes.

## For cmc

1. Install `dist\v0.16.0-ab2574e\Ai-01-Setup-0.16.0.exe` and upload it to itch.io.
2. Choose what comes next. S35 needs xAI's terms pasted from https://x.ai/legal/terms-of-service; S36 needs a written yes from Google. Or a small session for the two items above.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. 0.16.0 is released. No session is free to start: S35 and S36 are blocked. Ask cmc what
   comes next: the terms for S35, a new session, or a small one for the two items under
   "Found along the way" in the handoff. Write its plan in docs/roadmap/sessions/ first.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
