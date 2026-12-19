# Handoff for S41: Saved secrets through the async safeStorage calls

- **Date:** 2026-12-19
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code)
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** `roadmap` @ `97d2438` S41: saved secrets go through the async safeStorage calls

## What I did

- `src/core/vault.js`: one encrypted file. Reads come from memory; loads and saves are async
  and run one at a time. `main.js` uses it for `keys.bin` and `mail.bin`, loaded at startup.
- `src/chatgpt.js`: reads the file again before it uses or renews a token, since
  `npm run doctor` shares it, and waits for its saves.
- `src/main.js`: the Brain, Voice, Hub and Email saves run one at a time.
- 10 new tests: `test/vault.test.js` (7) and `test/chatgpt.test.js` (3).

## How I checked it

- `npm test`: 776/776. No deprecated `safeStorage` call is left in `src`.
- A script drove the real app on Windows in a throwaway profile with dummy secrets. Files
  written with 0.16.1's calls were read. Saving from all four windows at once kept all four
  secrets, and they survived a restart. Removing the voice key and mail password worked. S40's
  refusal still works. The saved and the new hub token each reached a fake hub.
- The old calls read `keys.bin` written by the new ones, so going back to 0.16.1 works.
- `npm start` launched and quit cleanly in self-test mode; `npm run doctor`'s command saw the key.
- Not checked: cmc's real profile, a real ChatGPT sign-in or renewal with this code, a real mail
  server, the packaged app, macOS, Linux.

## Decisions I made

- Decrypted secrets now stay in the main process's memory while Ai-01 runs. Before, they were
  decrypted at each use. No window gets them.
- If a file can't be read later in a run, the values read earlier are kept.
- The hub's token is saved before the old connection stops, so nothing can restart the old hub
  with the new token.

## Found along the way

- As before S41: if `keys.bin` can't be read at startup, the next key you save replaces the
  whole file, and the other keys are lost. The log now says the file couldn't be read.
- Linux without a keyring: unknown whether the async calls are available where the old ones
  were. If not, saved keys would not be read there. Check before a Linux release.
- Still open: no button to remove a saved hub token (S40). CHANGELOG has no entry for S41; the
  version commit adds it.

## For cmc

- Choose what comes next: a release with S41, the hub token button, the xAI terms for S35, or
  something new. S41 is local and not pushed.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. S41 is done locally on roadmap, unreleased. S35 and S36 are blocked. Ask cmc what comes
   next: a release with S41, a button to remove a saved hub token, the xAI terms for S35, or
   something new. For a new session, write its plan in docs/roadmap/sessions/ first. Follow
   rule 6.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
