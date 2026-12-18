# Handoff: S33 One click inside a ticked app (2 of 2: password boxes)

- **Date:** 2026-12-18
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done
- **Stopped because:** done; what is left is cmc's
- **Branch and last commit:** roadmap @ `6b16582` S33: no click on a password box, or where Windows can't say whether it is one. Not pushed, not released.

## What cmc said (typed to the implementer)

- S33: saw the Edit menu open and the pointer return. Password boxes: refuse them, build it now.
- S32 and S37 (desk hands) work; S34 (`/look` while signed in) works. No faults reported.
- S30 and S31 (`/screen`, pointing) are not tried yet.

## What I did

- `src/click.js`: before the click, the helper asks Windows (UI Automation) what is under the spot. New answers `secret` (a password box, or something in one) and `unsure`; both click nothing. Every older check now runs after it, right before the click.
- `src/core/click.js`: a fixed sentence for each. `test/click.test.js`, and one clause in the README's Clicks row.

## How I checked it

- `npm test`: 753/753 on Windows 11. The app starts in a throwaway profile.
- The real `clickOnce`, run from a script under a click-through overlay like Ai-01's, one monitor at 100%:

| Under the spot | Result |
| --- | --- |
| password box, Windows Forms | refused |
| text box, Windows Forms | clicked, pointer back |
| password box, Electron window just started | refused; the page saw no press |
| text field and canvas, the same | clicked; the page saw one press each |

- In Edge, only the question to Windows was measured (it answers "password box" correctly), not `clickOnce`.
- Not checked: the refusal through the app's own card, WPF and Windows Store apps, Firefox, Java or Qt programs, scaling other than 100%.

## Decisions I made

- The Windows interface is called directly. The .NET one (`System.Windows.Automation`) called a real password box a plain pane.
- A browser answers "a pane" until it has built its answer (86 ms in Edge), so a pane is asked again for 1.5 s. Still a pane: refused in a Chromium program, clicked in any other.

## Found along the way

- Not recognised, so still clicked: a password shown in plain text by the page's "show password" (it is then an ordinary text field), and a program that draws its own box and tells Windows nothing.
- Still open from part 1: the chips move about 27 px when the note line comes or goes; a press just then can go through to the window behind.

## For cmc

1. Release S33 (it would be 0.16.0)? It is the only feature since 0.15.0.
2. `/screen` on a private browser window (must refuse), and with your real model.
3. `/screen where is the close button` on Notepad: does the mark land on it? Then Clicks on, `/screen click the <menu>`, and "click it" by voice.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. No session is free to start: S35 and S36 are blocked. S30, S31 and S33 wait for
   cmc's checks with a real model (STATUS, "Waiting on cmc"). Ask cmc what they found and
   fix that. S33 is on roadmap, not pushed or released; release (0.16.0) only on cmc's word.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
