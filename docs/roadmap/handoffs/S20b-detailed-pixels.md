# Handoff: S20b Detailed pixel Ai-01 (planning only, 0 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** todo (planned; no code yet)
- **Stopped because:** context (S20 was done in the same conversation)
- **Branch and last commit:** roadmap @ (this commit) S20b: plan detailed pixel Ai-01

## What I did

- Found the causes of the choppy entrance (in the plan's "Why").
- Tried a smooth vector redraw. **cmc rejected it:** "go back to the boxy one, but
  increase its pixels to give it more details but still keeping the pixel look." It was
  never committed; don't bring it back.
- Wrote `sessions/S20b-detailed-pixels.md` from that decision.

## Useful for the next session

- Screenshot a page yourself: an Electron script with `new BrowserWindow({ show: false,
  paintWhenInitiallyHidden: true, webPreferences: { offscreen: true } })`, `loadFile`,
  wait ~2 s, `executeJavaScript('window.scrollTo(0, Y)')`, `capturePage()` → PNG, run
  with `npx electron <script> <html> <out.png>`. Captures are capped at the screen
  height (~850 px), so scroll for more. Keep the script in your scratchpad.
- `npc.js` reads only `S.W`, `S.H`, `S.CHAR_H` from the sprite for layout; `render()` is
  where S16b snaps the size (`P.snapScale`, `drawnPx`).
- The vector try showed what reads at ~130 px tall: a clear lens shape with a glint, the
  red chevron, and bevels; mood lids need to cover a lot to be legible.

## For cmc

- Nothing now. The next session shows you a preview page to approve before it changes the app.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S20b only: docs/roadmap/sessions/S20b-detailed-pixels.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
