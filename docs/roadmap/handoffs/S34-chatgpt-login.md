# Handoff: S34 Sign in with ChatGPT (1 of 2)

- **Date:** 2026-12-18
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** partly done (continue S34): code, tests and docs are in; nobody has signed in to the real OpenAI yet
- **Stopped because:** blocked on cmc's own sign-in (their account)
- **Branch and last commit:** roadmap @ `c5a6923` S34: Sign in with ChatGPT, and say when Claude has a login. Not pushed.

## What I did

- `src/core/signin.js` (new, pure): the address, PKCE, `state`, the callback, the ID token check, expiry, the fixed sentences (`SAY`).
- `src/chatgpt.js` (new): opens the browser, listens on 127.0.0.1, renews one at a time, signs out and revokes.
- `src/brain.js`: kind `chatgpt` (`askChatGPT`), the Responses API, streamed. `src/main.js`: `runtime()` hands over a `token` function and no API key when OpenAI is set to the plan; `chatgpt:*` handlers, Brain settings window only.
- `src/claude-login.js` (new): which login the Anthropic SDK would find. Shown in Brain settings and the setup check.
- Breaker and status: new codes `login` and `limit`, both pause ticks. Settings page, doctor, README, CHANGELOG.

## How I checked it

- `npm test`: 711/711 on Windows 11 (19 new, `test/chatgpt.test.js`, against a stand-in for OpenAI).
- The real settings page in a hidden window with stand-in answers: both choices, sign in, cancel, sign out, the Claude line.
- `npm run doctor` on a throwaway profile set to the plan, signed out: says so, sends nothing.
- **Not checked:** anything against the real OpenAI; the app itself with the overlay (`npm start` was not run); a Mac or Linux.

## Left to do in this session

1. cmc does the steps under "For cmc".
2. Fix what that shows. Most likely places: the JSON schema (below), the field names in the model list, the error bodies.
3. Tick the last box in the plan, set S34 to done in STATUS.

## What OpenAI's pages say (read 2026-12-18)

- Plans: Plus and Pro are named; others are not mentioned. Plus shares one five-hour limit across all such apps.
- Registration is the sign-in itself (`client_id=dynamic_agent_client`); the issued ID is kept after sign-out, for the next sign-in.
- Not stated: whether JSON schemas work. The code asks with one, and once more without if it is refused with a 400.
- Their UI guidelines page for this flow is a 404, so the button has only the wording they give, no logo.

## Decisions I made

- The plan ignores the saved address: tokens go to `api.openai.com` only.
- "Use another account" registers afresh, because an issued ID belongs to one account and workspace.
- The setup check never names the account: its report gets pasted around.
- Signing in does not switch brains: Save and use does, as for a key.
- The sign-in is stored in `keys.bin` as `chatgpt`. No new dependency.

## Found along the way

- Electron 45 warns that `safeStorage.isEncryptionAvailable` and `encryptString` will be removed; the async versions replace them. All keys use them.

## For cmc

From the branch, with `npm start` (ideally a test profile, `AI01_PROFILE=<a folder>`):

1. Tray > Brain > Brain settings: OpenAI, **Sign in with ChatGPT**, sign in in the browser.
2. Find models, pick one, tick "This model can see images", **Test**, then **Save and use**.
3. Ask something, then `/look what am I holding?`.
4. **Sign out**: does it say it was ended at OpenAI?

If a step fails, note its sentence and the `[brain] chatgpt ...` line in the terminal (it holds no token).

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S34 only: docs/roadmap/sessions/S34-chatgpt-login.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
