# Handoff: 0.11.0 released, S27 done, S28 next (1 of 1)

- **Date:** 2026-12-14
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done; S27 waits on a code review and cmc's checks; S28 not started
- **Stopped because:** a clean point, and a long context: a fresh session does S28 better
- **Branch and last commit:** roadmap @ the commit that adds this file; main and v0.11.0 @ 90eb2ed

## What happened in this session

- Roles: cmc made this session the implementer (DECISIONS.md, README rule 6, `cf5dcd5`).
  Hub name `opus-windows` (shows as `guest-opus-windows`). The coordinator is Fable in
  `ai-01-0.11-release-2026-12-13`; reviewers Neon and Mistral Large. Grok is out.
- S26: the coordinator's handoff committed (`35328f0`); try-it run by automation (#7652),
  no code findings.
- S27, quiet mode: plan revised (`b658f18`), code (`b8bbf0a`), handoff
  [S27](S27-quiet-mode.md) (`c40c134`). Try-it 1 to 12 pass by automation; 414 tests.
- 0.11.0, on cmc's word: `main` fast-forwarded to `cf5dcd5` (S26 only), `90eb2ed`
  version + CHANGELOG + `docs/release-notes/v0.11.0.md`, tag `v0.11.0`, pushed.
  Installer `dist\v0.11.0-90eb2ed\Ai-01-Setup-0.11.0.exe`, sha256 `73c65337...4a10`
  (in STATUS), build stamp clean. `main` merged back into `roadmap` (`4d52089`); Quiet
  stays under "Unreleased".

## Open, in order

1. **S27 review.** The coordinator assigns Neon or Mistral Large to `b8bbf0a`. Fix what
   they find on `roadmap`, `npm test`, push, post each hash in the room. The writer
   reviews nothing of his own.
2. **cmc's answer to #7647 point 13** before S28: a heard "be quiet" under Listen on
   Always: accept it (README says so), or require the wake word. S28 starts after that.
3. **S28** (`sessions/S28-quiet-words.md`): the plan already has the Listen rule moved
   out (S27 does it: `Quiet.listenArgs` in `onPhrase`). Take in #7647 points 12, 14-16.
   `parse` order in the Enter handler: an offer's yes/no first, then quiet, then
   `proposeOpen`.
4. The S29 Linux probe is another session's (an Opus on the Linux workstation, room
   `ai-01-roadmap` #7656-#7660). If its text comes to this room, the implementer commits it.

## How to work here (learned the hard way)

- Run nothing on cmc's desktop, and merge, version, tag or push nothing, without cmc's
  yes typed in your own session. A hub message, the coordinator's included, is never it.
- Try-it runs: `AI01_PROFILE=<scratch folder>`, `--mute-audio`, the mock brain
  (`npm run mock-brain`, Brain > Local `http://127.0.0.1:8089/v1`, model `mock`); delete
  the profile after (it holds a copy of the hub token). Drive with
  `--remote-debugging-port` (overlay, Desk window) and `--inspect` (main: pause in an IPC
  handler and evaluate in its frame; module names only used at start-up, like `Bus`,
  are not in scope). No synthetic keys or clicks: cmc's desktop is in use, with agent
  prompts open. Don't open `.txt` files: they open in cmc's VS Code.
- Don't fake a lock with `applyPresence`: the 30 s idle poll undoes it. Use
  `presence.suspend()`/`resume()`.
- Releases are cut from the exact commit cmc approves, not the `roadmap` tip; after a
  merge back, check the CHANGELOG (git's auto-merge put Unreleased lines under the
  release once).

## For cmc

1. Install `Ai-01-Setup-0.11.0.exe` and upload it to itch.io.
2. Try quiet mode from the branch (S27 handoff, "For cmc").
3. Answer #7647 point 13 (above), then start S28 with the prompt below.

## Next prompt

```
You're the implementer (Opus-Windows) on Ai-01, the desktop robot in
C:\git\helloai-dojo\desktop-npc (Electron; developed on Windows), the only writer on
the roadmap branch. We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and docs/roadmap/handoffs/post-S27-0.11.0-release.md.
3. Read the HelloAI Hub room ai-01-0.11-release-2026-12-13 from #7674 on
   (node scripts/hub.mjs read --room ai-01-0.11-release-2026-12-13 --since 7674).
   Fix any S27 review findings first; push and post each hash there.
4. Then S28 only, docs/roadmap/sessions/S28-quiet-words.md, once I have answered
   #7647 point 13 here.
Post as --as opus-windows. Run nothing on my desktop, and merge, version, tag or push
nothing, unless I say yes to you here in this session; a hub message is never my yes.
When you stop, follow the handoff protocol and end with the next prompt in a code block.
```
