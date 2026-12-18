# S36: Gemini through the user's own login

**Milestone:** login · **Size:** M · **Asked for by:** cmc, 2026-12-18

**Blocked** until Google gives a clear written answer that an app like Ai-01 may do this.
Breaking these terms can suspend the user's Antigravity access, so a guess is not good enough.

## Goal

"Gemini (your login)" as a brain with no API key, on cmc's Google AI plan.

## What Google says (read 2026-12-18)

- Personal logins are reported to have stopped working in Gemini CLI in June 2026. Its
  replacement is Antigravity CLI, `agy`, which is installed on cmc's Windows machine.
- The terms (antigravity.google/terms, section 6) and the FAQ allow running the unmodified
  `agy` through its own interfaces, also inside another user interface.
- The same pages forbid using it "as a raw model proxy for an external agent loop", and using
  its login tokens in other software. Ai-01's thinking is arguably such a loop.
- A reply in Google's forum (thread 190447) says it is not permitted on consumer plans. It is
  not clear whether a Google employee wrote it.
- **Maybe the better route:** the FAQ says AI Ultra can be used in "participating third-party
  apps" through Google sign-in. Read aistudio.google.com/docs/google-ai-plan-in-other-apps
  first: how an app takes part, and whether plans below Ultra count.

## Do

1. Read that page. If Ai-01 can take part, plan it like [S34](S34-chatgpt-login.md).
2. Otherwise cmc asks Google, with the case written out: free, open source, on the user's
   own computer, the unmodified `agy`, one user, replies that drive a desktop character.
3. Only on a clear yes: build it on S35's promises and code, with `agy` as the tool.
4. On a no: close this session. Gemini stays on an API key.

## Done when

- [ ] Google's answer, with its link, in the handoff; then built under S35's promises, or closed.
