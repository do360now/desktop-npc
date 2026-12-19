# Handoff for S43: Fixes from the review of S41

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code)
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** `roadmap` @ `2be5608` S43: fixes from the S41 review

## What I did

All four findings held, also after S42.

- **Unreadable is not empty** (`src/core/vault.js` `known()`, `src/core/keyhome.js`, `src/main.js`):
  while `keys.bin` can't be read, a changed address is refused in all four windows and no key is
  saved. This replaces S42's copy (`.unreadable-<time>`), which is gone.
- **Sign-out** (`src/chatgpt.js`): no token request starts during one, and one from before it
  fails instead of renewing.
- **Two processes** (`vault.js`): a change holds `keys.bin.lock`, and the file is replaced in one
  step. A renewal is saved only over the sign-in it renewed; if the other process signed out
  meanwhile, the new token is revoked.
- **Cancel** works from the first moment: `chatgpt:sign-in` goes straight to `signIn`.
- Saving a key in Hub or Voice settings that fails now says why; before, it was an unhandled error.

## How I checked it

- `npm test`: 788/788. The new tests for each finding fail on the code before this session.
  One of them runs two real Node processes writing one file, 25 saves each: all 50 are kept.
- A script drove the real app on Windows in a throwaway profile with dummy secrets and a decrypt
  that failed at first: new addresses refused in all four windows, nothing sent to the new server,
  `keys.bin` unchanged; once readable, the old keys were all there. Cancel during a held read opened
  no browser. S42's button still works. `npm run doctor` ran on that profile; self-test launch is clean.
- Not checked: the app and the doctor writing at the same moment (only plain Node processes did),
  cmc's real profile, a real ChatGPT sign-in, renewal or sign-out, the packaged app, macOS, Linux.

## Decisions I made

- If `keys.bin` never becomes readable, the user must move it away by hand; the message says so.
  The reviewer asked for blocking, and it can't lose keys.
- The mail password is the whole of `mail.bin`, so typing a new one or removing it still works
  when the file can't be read.
- A lock counts as abandoned when its process is gone, or after a minute when it names none. A
  save waits 5 seconds for it, then fails and says so.

## Found along the way

- `FND-004: B's saved position of zero` (`test/hublink.test.js`) timed out once in a full run
  (3 s limit), then passed every later run, 5 of them alone. Not looked into.
- If the keys become readable later in a run, the hub does not connect by itself: save Hub
  settings or restart.
- CHANGELOG has no entries for S41 to S43; the version commit adds them.

## For cmc

- Ask the reviewer to look at `2be5608` if you want it confirmed before the release.
- Choose what comes next: a release with S41 to S43 (0.16.2), the xAI terms for S35, or
  something new. All three are local and not pushed.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. S41, S42 and S43 (fixes from the S41 review) are done locally on roadmap, unreleased. S35
   and S36 are blocked. Ask cmc what comes next: a release with S41 to S43 (0.16.2), the xAI
   terms for S35, or something new. For a new session, write its plan in
   docs/roadmap/sessions/ first. Follow rule 6.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
