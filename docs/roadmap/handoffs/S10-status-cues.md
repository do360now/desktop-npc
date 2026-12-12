# Handoff: S10 Status on Ai-01's body (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done (cmc's look at subtlety, and the real mic/camera/tray, still to come)
- **Stopped because:** done, except the "cmc is happy" box, which needs cmc
- **Branch and last commit:** roadmap @ ad5c365 S10: status on the body: sensing light, lens health colours, thinking scan, hover status, click to retry, tray light

## What I did

- `src/sprite.js`: optional `pose.status = { sensing, health, thinking, t }`, `t` 0..7
  (`Sprite.STEPS`). Scope light: unlit when off; when on, it breathes red to pale red
  with a one-pixel halo (front, side and back; back shows only this). Lens: `LENS`
  palettes, ok cyan, limited dimmed teal, offline amber. Thinking: a bright column
  sweeps across the lens and back. **No status = the old look, byte for byte** (checked
  over 112 poses), so the icon and README picture are unchanged.
- `src/core/status.js` (UMD): `health(breakerState)` → ok/limited/offline;
  `describe()` builds the hover line.
- `npc.js`: `bodyStatus()` in `render()`; sensing = `st.listen` (from prefs) or a camera
  stream or a `/look` stream (`st.looking`); thinking = a typed/heard turn in flight.
  Hover over Ai-01 → `#status` line for 4 s, updated live. A click while health isn't ok
  → `retryBrain()` (S04 reset, tick now, "trying again..." until the next result or 10 s).
- `main.js`: prefs gain `listen: Boolean(listener)`, pushed when the listener starts or
  stops; `trayIcon(sensing)`; `refreshTray()` swaps the image when mic, or camera while
  Ai-01 is here, changes.
- README: controls rows and a paragraph on the cues. Contact sheet:
  [S10-cues.png](S10-cues.png) (columns: no status, off, sensing x2, limited, offline,
  thinking x2, all; rows front, side, back).

## How I checked it

- `npm test`: 137/137 (new `test/sprite.test.js`, `test/status.test.js`).
- In the app over CDP (local Ollama): forced offline + listen → amber lens, lit scope,
  "Listening · Brain: not responding (click to retry)"; a click retried without taking
  the controls; healthy, a click takes the controls as before; a typed question shows
  the scan line and "Thinking...".
- Not checked: the real mic or camera turning the light on, and the tray icon (they need
  the tray menu or the hotkey, so cmc's), Ollama really stopped.

## Decisions I made

- `offline` = suspended (auth/model) **or `unreachable`** (Ollama stopped), so "stop
  Ollama to see amber" works; rate/timeout/server = `limited`.
- The tray shows only the sensing light (no health), as the plan says; static, no breathing.
- The camera counts for the tray only while Ai-01 is on screen (it closes when it leaves).
- Retry with Alive off resets the breaker but nothing ticks; the line reads "Brain: ok"
  after 10 s even if the brain is still down. Fine for now.

## Found along the way

- The tray could show amber health too (one line in `trayIcon`); left out of scope.

## For cmc

- `npm start`, then: Listen on/off (Ctrl+Alt+L) and See on/off → the scope light on
  the head and on the tray icon; stop Ollama and wait for a failed tick → amber lens,
  point at Ai-01, click to retry; ask something → scan line. Is it noticeable but not
  distracting? Tune: breathing speed `0.3` s/step in `bodyStatus()` (npc.js), colours
  `LENS` and `scope()` in `src/sprite.js`.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S11 only: docs/roadmap/sessions/S11-idle-brain-activity.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
