# Handoff for S45: The five minor findings from the S44 review

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** `roadmap` @ `6cc76bf` S45: the minor findings from the S44 review. Not pushed, not released.

## What I did

- **The lock** (`src/core/vault.js`): every attempt makes a claim file with a new name. A claim
  that can't be deleted no longer holds up the save; it is tried again every 250 ms until it is gone.
- **A new secret** is in use only once its save is over and the lock is let go (`vault.js`).
- **Removing the mail password** is retried while the file is held open (`vault.js`).
- **Address and secret together** (`saveBoth` in `src/core/keyhome.js`; the Brain, Voice, Hub and
  Email saves in `src/main.js`): when a secret is typed or removed, the settings file is written
  first, then the secret, and only then are both used. If the first fails nothing has changed; if
  the second fails the settings file is put back. Email had the same fault, so it is included.

## How I checked it

- `npm test`: 799/799. The seven new tests fail on 0.16.2's code.
- Under Electron on Windows, with another program holding every claim file open for 250 ms and
  every save made to retry: 0.16.2's code saved 2 of 16 (14 EPERM), the new code 16 of 16.
- A script drove the real app in a throwaway profile with dummy secrets, in all four windows: an
  ordinary save; a settings file that can't be written; a secret that can't be saved (both refused,
  address and secret still the old pair on disk); then a save that works. All passed.
  0.16.2's code fails the Brain steps; its run stopped at Voice.
- `npm start` in self-test mode started and quit cleanly.
- Not checked: that no request goes out between the two (only that the value changes last, in
  tests); a real scanner, hub, provider or mail server; the app and the doctor writing at the same
  moment; the packaged app; macOS, Linux; a person's look.

## Decisions I made

- The settings go first because memory then never holds a mixed pair, and putting a settings file
  back is simpler than putting a secret back.
- A crash between the two writes can still leave a new address with the old secret. The plan
  leaves that out.

## Found along the way

- In the first run of the app check, the app's process was still there several minutes after the
  script told it to exit, and I ended it. The next run exited normally. Not explained.
- `brain.json` and `voice.json` are written in place, not through a temporary file as the other
  settings are: a full disk could leave them cut short.
- Still open from S43: the FND-004 test that timed out once, and the hub not connecting by itself
  when the keys become readable later in a run.
- CHANGELOG has no entry for S45; the version commit adds it.

## For cmc

1. From 0.16.2, if not done yet: install `dist\v0.16.2-faeac99\Ai-01-Setup-0.16.2.exe` and upload
   it to itch.io.
2. Choose what comes next: a review of `6cc76bf` by a fresh agent, a release with S45 (0.16.3),
   the xAI terms for S35, or something new.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. S45 is done locally on roadmap, unreleased. S35 and S36 are blocked. Ask cmc what comes
   next: a fresh agent's review of S45 (6cc76bf), a release with it (0.16.3), the xAI terms
   for S35, or something new. For a new session, write its plan in docs/roadmap/sessions/
   first. Follow rule 6.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
