# Hands on the PC: design

Date: 2026-12-18. Status: **approved by cmc (2026-12-18)**. On the board as S30 to S33.
S33 still needs its own yes from cmc (see that session).

Drafted so the room can review it. The implementer (Opus-Windows, on `roadmap`) commits
it and adds the STATUS rows only after that yes. Anyone else posts findings; they do
not edit the repo.

## Where the road is

- **Released:** 0.13.0 on `main` at `8a599b4` (email E1–E4, quiet mode). Next up on
  [STATUS.md](../../roadmap/STATUS.md) is cmc's choice. M6 is done, so the parked
  "revisit after M6" on joint attention and `/screen` in
  [DECISIONS.md](../../roadmap/DECISIONS.md) is open.
- **In progress, and in the way:** branch `rsi-ai01-fixes` (sayguard, rounds 2–11,
  `PROMPT_VERSION` 13). It changes `src/brain.js`, `src/main.js`, `src/renderer/npc.js`,
  `src/reply.js`, `src/core/sayguard.js`, chips and a line of desk. These sessions
  touch the same files. They start only after that branch has landed on `roadmap` or
  been set aside, and they re-read the code rather than trust line numbers from today.
- **Still waiting on cmc, unchanged by this draft:** the 0.13.0 itch upload, the Linux
  probe, the S26 desk checks by hand, the return line, the two-monitor checks.

## Intent

cmc wants more control over the PC Ai-01 lives on. Ai-01 stays a companion that can
be aimed. The model proposes. The harness checks. cmc confirms. A live video of the
whole desktop, and a mouse the model can move by itself, are a different product.

What this borrows from Skydive and from Dive Makeup, and nothing else: one look at a
window, a mark on the glass, a yes that names the exact target, and hard floors before
any click exists.

## Goals

- cmc can show Ai-01 the window in front, once, after seeing what will be sent.
- Ai-01 can point at a spot in that picture. The point is a mark. It does not click.
- For something already on the desk, cmc can ask what a folder contains (names only)
  and can ask to bring a ticked app to the front, with the same yes as "open".
- Later, and only after cmc has used the three above and says so again: one click
  inside a ticked app, one yes per click, with the floors below.

## Non-goals (this whole draft)

- A continuous screen recording, a stream, or a picture on a tick, a greeting, a
  reminder or a hub turn.
- Typing, hotkeys, dragging, scrolling, or closing a window.
- Acting in an app that is not a ticked desk entry.
- An MCP server, a second process that injects input, or an undo journal.
- Reading file contents. A folder list is names only.
- Linux Wayland capture. If the window helper has no bounds, Ai-01 says it cannot see.

## Anti-goals (failures even if it "works")

- A picture of the screen leaving the machine without cmc's yes to that exact shot.
- A picture of a password manager, a private browser window, a video call, the lock
  screen, a UAC prompt, or one of Ai-01's own windows.
- Ai-01's own body in the shot.
- A path, a click or a window that came from a brain reply, a hub message, a reminder,
  the clipboard or a window title.
- A yes to one offer confirming another (open, post, contact, screen, focus, click).
- The model saying it clicked, typed or opened something the harness did not do.
  sayguard keeps that job; these sessions extend it, they do not weaken it.
- A listing, a path or a shot in the log, the bus, the setup report, the activity
  panel or the conversation export. The shot is not kept in history. Later turns see
  only a note that one window was shown.

## Constraints

- Pure logic in `src/core/<module>.js` (the UMD pattern of `desk.js`), with `main.js`
  handing in capture, disk and the window helper. Tests run without Electron.
- No new dependency.
- No new network call. A cloud brain receives the shot only as today's `/look` picture
  is received, and only after the yes.
- Chips come from the harness, from the fixed list in `src/core/chips.js`.
- Quiet mode means no shot and no hand, the way it already means no wandering off.
- Windows is where it is tried. macOS needs Screen Recording, which is not the camera
  permission. Measure whether `setContentProtection` keeps the overlay out of the shot;
  if it does not, hide the overlay for that one frame and restore it, and write which
  one happened in the handoff.

## The sessions

| Session | What cmc can do after it | Starts when |
| --- | --- | --- |
| [S30](../../roadmap/sessions/S30-front-window.md) | "look at this" / `/screen`: one confirmed shot of the front window | this design is approved, and `rsi-ai01-fixes` has landed or been set aside |
| [S31](../../roadmap/sessions/S31-point.md) | Ai-01 marks a spot in that shot and turns toward it | S30 is done |
| [S32](../../roadmap/sessions/S32-desk-hands.md) | "what's in notes"; "bring notes to the front" | S30 is done. S31 may land beside it; neither waits on the other |
| [S33](../../roadmap/sessions/S33-one-click.md) | one click inside a ticked app, one yes, a picture of the spot | cmc has used S30–S32 and says so again. Not before |

S33 is in the draft so the room can refuse clicks before any of that code exists.
Approving this file does not approve starting S33.

## Capture, as proposed

One still, in the main process, of the screen the foreground window is on
(`desktopCapturer.getSources`, type `screen`), cropped to the bounds the window
helper already reports (`src/windows.js`, `src/core/winctx.js`). Long edge at most
1280 px. The helper's Windows pixels are physical and Electron's are DIPs;
`displayOfRect` in `main.js` already converts them, and the crop uses that conversion.

Refused, with a fixed sentence and no capture, when any of these hold: quiet is on;
the screen is locked; the helper has nothing; the window is minimized, the shell
(desktop, taskbar), Ai-01's own process, or excluded by `WinCtx.isExcluded` /
`inCall` (password managers, private browsing, a call). The sentence does not include
the window title.

The preview is the `/clip` pattern: the bubble shows the picture and the app name,
Enter or a yes sends, Esc or no drops it, 30 seconds. Only then does a user turn
carry the image. See stays the camera. This setting is its own tray checkbox, off,
"See the screen".

## Pointing, as proposed

Only on a turn that carried a screen shot. The reply may include a point in that
image, from 0 to 1 on each axis. The harness drops it on every other turn, clamps it,
and checks the same window is still in front with bounds that still match. The overlay
draws a small mark for a few seconds and Ai-01 turns and raises the arm it already
has. Nothing is sent to the OS as a click.

## Desk hands, as proposed

Same promises as `src/core/desk.js`: the path comes from `desk.json`, the sentence is
one the user typed or said, one line, nothing opens or is listed without a ticked
entry.

- **What's in it.** A ticked folder. The harness reads the names of the children, at
  most 30, skips names that start with a dot, and says them in the bubble. No file
  contents, no recursion, no brain call.
- **Bring it to the front.** A ticked app. The same yes as open. It calls the same
  `shell.openPath` open already uses. On Windows that activates some apps and starts
  a second copy of others: try Notepad and one single-instance app, and write down
  which happened. A real foreground API waits until that note says the open path is
  the wrong tool.

## One click, only if cmc asks again

One left click at a point inside the window of a ticked app. The card shows the shot
with the mark. A yes clicks that point once, after a fresh check that the same exe is
still in front and the bounds still match. A plain "yes" does not click; the words
are "click it" and "don't click", plus the chip. No keys, no text, no second click.
Floors, checked in the harness before the OS is asked: not a close control, not an
excluded or private window, not a secure field, not while quiet, not while locked.
Escape or a second offer cancels. If the call fails, Ai-01 says a fixed sentence.
sayguard treats "I clicked" as a claim the harness must have done, the way it treats
"I opened".

## What the room should decide

1. Is the ladder right, or should it stop after pointing?
2. Is "bring to the front" allowed to reuse `shell.openPath`, knowing some apps will
   open a second window?
3. Does a folder listing stay on screen only, with no brain call?
4. Is S33 in or out of the plan, even as a gated session?
