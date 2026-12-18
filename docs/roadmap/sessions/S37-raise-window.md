# S37: Bring a ticked app's open window forward (Windows)

**Milestone:** hands · **Size:** S · **Design:** [2026-12-18-hands-design.md](../../superpowers/specs/2026-12-18-hands-design.md)

**Why now:** the design held back a real foreground helper until S32 wrote down what the
open path does. It opened a second window for both apps tried (S32 handoff). cmc said to
proceed (2026-12-18) after being recommended this session.

## The promises

1. Same tick, same sentence, same offer, same yes, same `check` as S32. Only what happens
   after the yes changes, and only for a "bring" offer on Windows.
2. The program's path comes from the desk entry (or its shortcut's target) and reaches the
   helper in an environment variable, never inside the script's text.
3. The helper restores a minimised window and asks Windows to put it in front, a
   second time as part of the front window's input queue if refused. No click, no key, no pointer, no closing. It prints one fixed word: no title, no path.
4. A window counts only if its program is the entry's file, or a Windows Store program of
   the same file name (Windows 11's `notepad.exe` only starts the Store's Notepad).
5. Ai-01 says a window is in front only when the helper saw it there afterwards.
6. Windows may refuse. Then nothing is opened, and it says so. No window found, or the
   helper failed: it opens the app as S32 did.

## Do

1. `src/windows.js`: `RAISE_SCRIPT`, `raiseWindow({ spawn, paths })` -> `raised`, `blocked`,
   `none` or `error`, with a time limit.
2. `src/core/desk.js`: `front(entry, deps)`; `open` unchanged.
3. `src/main.js`: a front offer's yes calls `Desk.front`.
4. Tests, README, CHANGELOG.

## Not in this session

macOS and Linux changes, clicks, typing, choosing between several windows, S33.

## Done when

- [x] Tests for `front` and `raiseWindow`; the real script runs on Windows and finds nothing
      for a program that isn't running.
- [x] Try-it on Windows: an open Notepad and an open single-instance app come forward with
      no second window; a minimised one too; a closed app is opened.
