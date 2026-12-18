# S34: Sign in with ChatGPT, and say when Claude has a login

**Milestone:** login · **Size:** L · **Asked for by:** cmc, 2026-12-18

Does not depend on S31 to S33. Read the OpenAI pages again before writing code: what is
below was read on 2026-12-18 and part of it came as summaries.

## Goal

In Brain settings cmc picks OpenAI, presses **Sign in with ChatGPT**, signs in in the
browser, and talks to Ai-01 on their ChatGPT plan with no API key. The API key stays as
the other choice.

## What OpenAI says (developers.openai.com/siwc/token-sharing-open-source)

- The route is for "open-source and locally hosted apps". Paid or hosted apps need
  OpenAI's agreement first: if Ai-01 is ever sold or hosted, this must be asked again.
- OAuth in the browser with dynamic registration; scope `chatgpt.tokens.use.direct`.
- The access token goes as a Bearer token to `POST https://api.openai.com/v1/responses`.
  Ai-01's OpenAI preset uses chat completions today, so this needs a request path of its own.
- Pictures work when the model takes them. Passing the plan's limit gives the error
  `subscription_sharing_usage_limit_exceeded`.
- Not found on those pages: which plans count, and whether structured JSON output works.
  Find out first. If it doesn't, `parseReply` has to cope with plain text.

## What exists (read before changing)

- `src/brain.js`: `PRESETS`, `ASK`, `askCompat`, `askClaude`, `BrainError`, `canSee`, `listModels`.
- `src/main.js`: `runtime`, `loadKeys`, `saveKey`, the `brain:*` handlers.
- `src/renderer/settings.html`, `settings.js`; `src/doctor.js`.

## The promises

1. Tokens are kept only through `safeStorage`, like the keys. They never reach a page, a
   log, the bus, the setup report or an export.
2. Ai-01 never sees the password: sign-in is in the user's own browser, with PKCE and a
   `state` check. The callback listens on 127.0.0.1 only, for this one sign-in.
3. Sign out deletes the tokens here, and revokes them if OpenAI offers that.
4. It never falls back to a saved API key by itself: that would cost money unasked.
5. The limit, an expired login and a refused login are each a fixed sentence, and pause
   ticks the way a bad key does.
6. Signed in, OpenAI is a cloud brain like any other: the labels and the README say so.

## Do

1. A pure module for the sign-in (URL, PKCE, `state`, expiry, errors), and a thin part that
   opens the browser and listens.
2. The Responses path in `brain.js`, used only when signed in. Refresh the token before it
   expires, once at a time.
3. Brain settings: the two choices, who is signed in, Sign out. One doctor line.
4. **Claude:** with no key saved, the SDK already uses an `ant auth login` on the computer.
   Show in Brain settings whether one was found, and say it bills the API account. No
   Claude.ai subscription login: Anthropic does not let other apps offer it.
5. README (including the new network calls) and CHANGELOG.

## Not in this session

Grok, Gemini, running anyone's CLI, plan usage meters.

## Done when

- [x] The sign-in module and the Responses path, with tests that use no network.
- [x] No token in any log, page, report or export (test).
- [x] cmc has signed in, asked something, signed out (on cmc's word, 2026-12-18). This is cmc's account: ask first.
- [ ] `/look` while signed in: cmc's check, listed in STATUS. The one in the log came after the sign-out.
- [x] README and CHANGELOG updated.
