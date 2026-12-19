# S39: Each window may use only its own commands

**Milestone:** after 0.16.0 · **Size:** S · **Chosen by:** cmc, 2026-12-19

## Why

Every Ai-01 window loads the same `src/preload.js`, so every page can call every command in
`src/main.js`. Desk, Mail, Contacts and the newer overlay commands check who is asking; the
rest do not. The ones that matter most: `hub:rooms`, `brain:models` and `brain:test` send
the saved token or key to the address the page gives. No way to exploit this is known: all
pages are local and their content policy blocks foreign scripts. This is a second lock.

## Scope

- One table, channel to the windows that may use it, and one guard that every command in
  `main.js` is registered through. A channel missing from the table fails at start.
- A call from another window is refused before its handler runs, and logged by channel name
  only, never with what was sent.
- No change to what any window can do today. The checks already in the handlers stay.
- Not here: splitting the preload per window, or what a window may do with its own commands.

## Done when

- [x] Tests: the table matches what each page really calls, in both directions; a wrong,
      closed or unknown window is refused and the handler does not run; `main.js` registers
      nothing around the guard.
- [x] In the app, in a test profile: every window opens and loads its data with no refusal,
      and a stray window is refused.
- [x] `npm test` passes and `npm start` launches. Record the checks in the handoff.
