# Handoff: the 0.16.2 release

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done
- **Stopped because:** done; cmc chooses the next session
- **Branch and last commit:** `main`, `roadmap` and tag `v0.16.2` at `faeac99`, pushed. This handoff and its STATUS change are on `roadmap` only, not pushed.

## What I did

- Had a fresh agent review S44 (`10987b8`), as cmc chose: no serious finding.
- Released S41 to S44 as 0.16.2 on cmc's yes, given in this session. No code changed beyond
  the version. Installer of record and checksum are in STATUS.

## How I checked it

- `npm test`: 792/792 on the version commit's files; the merge has the same files.
- The build stamp inside the packaged app says `faeac99`, clean; its version is 0.16.2.
- The packaged app started and quit cleanly in self-test mode, in a throwaway profile.
- The reviewer ran several processes saving at once and 2,000 random sign-outs against a fake
  server: no saved key was lost and no sign-in came back.
- Not checked: installing 0.16.2; a person's look at S41 to S44; a real hub, provider, mail
  server or ChatGPT account; macOS, Linux.

## Found along the way

From the review, all minor, none fixed. Lines are in `src/core/vault.js`. The reviewer reproduced
1 to 4 with scripts, except the parts marked "reasoned".

1. A retry reuses its claim file's name (`:64`, `:73`). If a scanner has that file open, Windows
   refuses the name and the save fails at once with EPERM. Seen under Electron, not plain Node,
   so `npm test` can't catch it. If it hits a ChatGPT renewal, you must sign in again (reasoned).
   Fix: a new name for each attempt.
2. A new key is in use before its save has finished (`:143`, `:85`), normally for an instant; with
   a file held open, about 0.3 s. A request in that window could send the new key to the old
   address (the request is reasoned). Fix: set the value only after the lock is let go.
3. A claim that can't be deleted (`:67`) blocks the doctor's saves until the app's next save or exit.
4. Removing the mail password isn't retried when the file is held open (`:148`). Trying again works.
5. Reasoned only: if `settings.json` can't be written after a key was saved, the new key stays with
   the old address (the Brain, Voice and Hub saves in `src/main.js`).

1 and 2 touch what S40 and S44 promise, so they are the ones worth a short session. The release
notes list them under "Known issues".

- Still open from S43: the FND-004 test that timed out once, and the hub not connecting by itself
  when the keys become readable later in a run.

## For cmc

1. Install `dist\v0.16.2-faeac99\Ai-01-Setup-0.16.2.exe` and upload it to itch.io.
2. After installing: Brain, voice, hub, email and the ChatGPT sign-in should work as before,
   without typing a key again. If one asks for its key, tell the next session.
3. Choose what comes next: a short session for the minor findings, the xAI terms for S35, or
   something new.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. 0.16.2 is released. S35 and S36 are blocked. Ask cmc what comes next: the five minor
   findings from the S44 review (in the 0.16.2 handoff), the xAI terms for S35, or something
   new. For a new session, write its plan in docs/roadmap/sessions/ first. Follow rule 6.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
