# C2: click only the control that was offered

Approved by cmc in the lead's session, 2026-12-27, from section C2 of a draft plan (2026-12-19). Base: `5f45476`.

**Problem.** Between the offer card and the click (up to 30 seconds), a dialog or tab can replace the control under the
mark while window, program, place and size stay the same. Today's checks pass and Ai-01 clicks something else.

**Idea.** A Windows helper holds on to the UI Automation element under the mark while the card is open, and compares it
with a fresh one right before the click. Different or unknown means no click. This can't show what changed while the
model was thinking, nor remove the last instant before the click.

**It only works if ordinary controls keep a stable identity in UI Automation.** Nobody has measured that. If they don't,
Ai-01 would refuse good clicks. No agent here can run Windows, so C2 has two parts:

- **C2a, now:** a read-only measuring script that cmc runs on Windows.
- **C2b, only if the numbers support it:** the check itself, with its own plan and tests. Nothing for it is built in C2a.

## C2a: the measuring script

One new file `scripts/probe-click-target.ps1`, for Windows PowerShell 5.1, and one new test file
`test/probe-click-target.test.js`. A developer tool: not in the installer (`package.json` ships only `src` and `build`), not called by the app.

- **P1 Read-only.** It never clicks, moves the pointer, types, sets focus, brings a window forward, takes a picture,
  writes a file, uses the network or starts a process.
- **P2 Private.** It never reads or prints a name, value, text, title, path or identity number. It may read only these
  UI Automation properties: BoundingRectangle 30001, ProcessId 30002, ControlType 30003, IsEnabled 30010, IsPassword
  30019, IsOffscreen 30022, FrameworkId 30024. Bounds and process id are compared, never printed. FrameworkId is
  printed only if it is one of Win32, WinForm, WPF, XAML, Chrome, DirectUI, Qt, Gecko; otherwise `other`. A password box ends the trial with `password box, skipped`.
- **P3 Use.** `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\probe-click-target.ps1 -Label edge -Expect same`.
  `-Label`: 1 to 20 letters, digits or hyphens, typed by cmc, anything else refused. `-Expect`: `same` or `changed`.
  `-Seconds`: 5 to 60, 30 if left out. It says what to do, counts down 5 seconds while cmc puts the pointer on a
  control, reads the pointer's place once, and says cmc may move the mouse away.
- **P4 Measure.** It holds the element under that fixed place. Every second until the time is up it gets a fresh
  element at the same place and compares both: `CompareElements`, runtime id (the integers of `GetRuntimeId`), control
  type, process, and bounds within 2 pixels. The process is made per-monitor DPI aware (context -4) before
  any coordinate is read. A pane in a Chromium program is asked again for up to 1500 ms at the start, as
  `src/click.js` does.
- **P5 Result.** At the end it prints one line that cmc can paste back, always with the same fields:
  `C2A label=<label> expect=<same|changed> framework=<name> type=<number> runtimeid=<yes|no> samples=<n> same=<n> different=<n> unknown=<n> idsame=<n> typesame=<n> boundssame=<n> firstms=<n> maxms=<n>`.
  `same`, `different` and `unknown` come from `CompareElements` and add up to `samples`; a failed call is `unknown`,
  never `same`. An element of the PowerShell window itself is refused with a sentence.
- **P6 Failure.** Any problem ends with one fixed sentence and exit code 1: never an exception text, never a partial
  `C2A` line. Ctrl+C at any time leaves nothing behind.
- **P7 Interfaces.** The COM interfaces `30cbe57d-...` and `d22108aa-...` are used as in `src/click.js`, with these
  slots now declared: automation slot 1 `CompareElements(e1, e2, out int same)`, slot 5 `ElementFromPoint`; element
  slot 2 `GetRuntimeId(out int[] ids)` as a SAFEARRAY, slot 8 `GetCurrentPropertyValue`. All with `PreserveSig`.

**Allowed files:** the two new ones. Nothing in `src/`, no dependency, no `package.json` change.

## What cmc runs, and what decides C2b

Three runs with `-Expect same` in each app cmc would let Ai-01 click in, on a toolbar button, a menu item or a tab:
an old-style program, a Windows 11 app such as Notepad or Settings, and a browser or Electron app. Then in each app
one run with `-Expect changed`, where cmc closes or switches what is under the place about halfway.

- **Build C2b** if every `same` run has `different=0` and `unknown=0`, and every `changed` run has `different` of 1 or more.
- **Otherwise** the lead reports which kinds of program fail and what that would cost. No weaker check is built silently.
