# Handoff for S44: Edge cases from the re-review of S43

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code)
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** `roadmap` @ `10987b8` S44: edge cases from the S43 re-review

## What I did

- **A disk error is not "nothing saved"** (`src/core/vault.js`): the file counts as absent only
  when reading it says `ENOENT`. Any other error means "could not be read", as in S43.
- **Sign-out** (`src/chatgpt.js`): it removes exactly the sign-in it revokes. If the doctor
  renewed it while the sign-out waited to write, the renewed one is removed and revoked.
- **The lock** (`vault.js`): `keys.bin.lock` is gone. Each change makes its own claim file,
  `keys.bin.lock-<pid>-<random>`, and goes ahead only when no other running process has one;
  otherwise it takes its claim back and tries again. No name is used twice, so clearing what a
  stopped process left can't remove a lock just taken.

## How I checked it

- `npm test`: 792/792. The tests for each finding fail on S43's code, including one that forces
  the lock finding's exact timing.
- Three real Node processes, 25 saves each, with abandoned locks planted before every save: all
  75 are kept. (S43's code passed this one too: the race is rare.)
- A script drove the real app on Windows in a throwaway profile with dummy secrets and a simulated
  disk error at startup: new addresses refused in all four windows, nothing sent to the new server,
  `keys.bin` unchanged; once readable, the old keys were all there. S42's button still works. The
  self-test launch is clean.
- Not checked: a real disk error, the app and the doctor writing at the same moment, cmc's real
  profile, a real ChatGPT account, the packaged app, macOS, Linux.

## Decisions I made

- An abandoned claim is recognised by its process being gone. If Windows has given that number to
  another program, saves fail with "Another Ai-01 is using the saved secrets" until that program
  ends; deleting the `keys.bin.lock-*` file also clears it.

## Found along the way

- Saving Hub settings before Ai-01 has finished starting connects twice: the second connection
  replaces the first. Harmless, and not new.
- Still open from S43: the FND-004 test that timed out once, and the hub not connecting by
  itself when the keys become readable later in a run.
- CHANGELOG has no entries for S41 to S44; the version commit adds them.

## For cmc

- Ask the reviewer to look at `10987b8` if you want it confirmed before the release.
- Choose what comes next: a release with S41 to S44 (0.16.2), the xAI terms for S35, or
  something new. All four are local and not pushed.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. S41 to S44 (S43 and S44 are fixes from reviews) are done locally on roadmap, unreleased.
   S35 and S36 are blocked. Ask cmc what comes next: a release with S41 to S44 (0.16.2), the
   xAI terms for S35, or something new. For a new session, write its plan in
   docs/roadmap/sessions/ first. Follow rule 6.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
