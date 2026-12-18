# S35: Grok through the user's own login

**Milestone:** login · **Size:** M · **Asked for by:** cmc, 2026-12-18

**Do not start** until xAI's terms have been read by a person or an agent that can open
them (x.ai/legal/terms-of-service refused automated reading on 2026-12-18) and allow an app
like Ai-01 to use a subscription login this way. If they don't, close this session.

## Goal

cmc installs xAI's `grok` command-line tool and signs in to it. Ai-01 then offers "Grok
(your login)" as a brain with no API key.

## What xAI says (docs.grok.com/build/overview, read 2026-12-18)

- Grok Build can be used "headlessly in scripts or bots, or through the Agent Client
  Protocol (ACP) in other apps". It signs in through the browser, or with
  `grok login --device-auth`.
- That page does not say that a subscription covers use through another app.
- `grok` is not installed on cmc's Windows machine, so nothing here has been tried.

## The promises

1. Ai-01 runs the tool unmodified and never reads, copies or stores its login.
2. **The tool is an agent with hands, and Ai-01 must get words only.** Every tool it has
   (shell, files, web, MCP) is off, it runs in an empty folder, and every permission request
   is refused. If that can't be shown to hold, the session stops: room messages are written
   by others, and must never reach something that can run commands.
3. No text on the command line, where other programs can see it: stdin or ACP only.
4. Off until chosen. If it is missing or signed out, a fixed sentence says so; no API key
   is used in its place.

## Do

1. Measure first: time to an answer, whether one long-running ACP process is needed, whether
   pictures and JSON output work. Ticks stay off this brain if an answer takes over 10 seconds.
2. One new `kind` in `brain.js` with a fake child process in the tests. Cancelling ends the
   process; quitting Ai-01 leaves none behind.
3. Brain settings, a doctor line (installed, signed in), README, CHANGELOG.

## Done when

- [ ] The terms: what was read, by whom, and the sentence that allows it, in the handoff.
- [ ] Promise 2 shown by a test and by asking it, in the app, to create a file: no file.
- [ ] Try-it steps reported pass, fail or untested, each with who saw it.
