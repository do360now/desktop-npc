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
  uses the network, writes a file or starts a process. Only `Add-Type` may use its compiler and temporary files. The
  only system calls it declares: SetThreadDpiAwarenessContext, GetCursorPos, WindowFromPoint, GetAncestor,
  GetForegroundWindow, DwmGetWindowAttribute, GetWindowRect.
- **P2 Private.** It never reads or prints a name, value, text, title, path or class name, and prints no identity
  number. It may read only these UI Automation properties, written as decimal literals: BoundingRectangle 30001,
  ProcessId 30002, ControlType 30003, IsPassword 30019, FrameworkId 30024. Bounds and process id are compared, never
  printed. FrameworkId is printed only if it is one of Win32, WinForm, WPF, XAML, Chrome, DirectUI, Qt, Gecko;
  otherwise `other`.
- **P3 Use.** `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\probe-click-target.ps1 -Label edge -Expect same`.
  `-Label`: 1 to 20 letters, digits or hyphens, anything else refused. `-Expect`: `same` or `changed`. `-Seconds`: 5 to
  60, 30 if left out. All are checked before anything is read from the screen. It says what to do, counts down 5
  seconds while cmc puts the pointer on a control, reads the pointer's place once, and says cmc may move the mouse away.
- **P4 Hold.** `SetThreadDpiAwarenessContext(-4)` comes before any coordinate; if it returns zero, that is a P6 failure.
  (The process-wide call can't work here: the console window exists already.) The script takes the element under the
  place with `ElementFromPoint`. While that is a pane (control type 50033) with FrameworkId exactly `Chrome`, it asks
  again for up to 1500 ms, then takes what is there. It keeps that element and saves its runtime id, type, process and
  bounds, and the root window under the place (`GetAncestor(WindowFromPoint, 2)`) with its bounds.
- **P5 Compare.** Then it takes exactly `-Seconds` samples, each starting at least 1000 ms after the one before. A
  sample is one `ElementFromPoint` at the same place, without a retry, compared with what was kept:
  - identity: `CompareElements` says `same` or `different`. If it or the lookup returns a nonzero HRESULT, no element, or
    throws: `unknown`. The three add up to `samples`.
  - `idsame`: both runtime ids exist and are equal. `typesame`: equal type and process. `boundssame`: left, top, width and
    height each within 2 pixels. A value that is missing isn't counted as same and doesn't change the identity result.
  - `windowsame`: the same root window, its bounds each within 8 pixels, as in `src/click.js`.
  - `replaced`: identity is `different` or `unknown` while `windowsame` holds. This is the case today's checks miss.
  One function compares and counts. The timed loop and `-CheckOnly` both call it.
- **Result.** At the end one line, always with these fields in this order:
  `C2A label=<label> expect=<same|changed> framework=<name> type=<number> runtimeid=<yes|no> samples=<n> same=<n> different=<n> unknown=<n> idsame=<n> typesame=<n> boundssame=<n> windowsame=<n> replaced=<n> last=<same|different|unknown> firstms=<n> maxms=<n>`.
  `firstms` is the time to get the kept element, `maxms` the slowest sample.
- **P6 No result.** A password box (IsPassword of the kept element), a place in
  this script's own process, or in the window that was in front when the script started (the terminal), each end with
  their own fixed sentence. Any other problem ends with one fixed sentence. All of them: exit code 1, no `C2A` line,
  never an exception text. Ctrl+C at any time leaves nothing behind.
- **P7 Interfaces.** As in `src/click.js`: coclass `ff48dba4-60ef-4201-aa87-54103eef594e`, `IUIAutomation`
  `30cbe57d-d9d0-452a-ab13-7ac5ac4825ee`, `IUIAutomationElement` `d22108aa-8ac5-49a5-837b-37bbb3d7591e`. Counting the
  first method as 1, all `[PreserveSig]` and all returning `int`: automation 1 `CompareElements(e1, e2, out int same)`,
  5 `ElementFromPoint(Ai01Point p, out element)`; element 2 `GetRuntimeId(out int[] ids)` marshalled as a SAFEARRAY of
  VT_I4, 8 `GetCurrentPropertyValue(int id, [MarshalAs(UnmanagedType.Struct)] out object v)`. Every other slot is a
  placeholder `m<n>` and is never called. Bounds come back as four doubles: left, top, width, height.

**Allowed files:** the two new ones. Nothing in `src/`, no dependency, no `package.json` change.

## What cmc runs, and what decides C2b

In each of three kinds of program (an old-style one, a Windows 11 app such as Notepad or Settings, a browser or Electron
app), on a toolbar button, a tab or a button inside the window. Not a menu item or anything else that closes when focus leaves.

- **Three runs with `-Expect same`**, touching nothing. Good: `samples` equals the seconds asked for, `same`, `boundssame`
  and `windowsame` equal `samples`, `different=0`, `unknown=0`. If only `boundssame` or `windowsame` is short, something
  moved: the run is void and is done again.
- **Two runs with `-Expect changed`**: about halfway cmc replaces what is under the place, once, with the window staying
  where it is (switch a tab, open a dialog or page inside the window). Good: `replaced` is 1 or more, `windowsame` equals
  `samples`, and `last` is not `same`. If `windowsame` is short, the run is void.

- **Build C2b** only for the kinds of program and control where all five runs are good, and say so in its plan.
- **Otherwise** the lead reports which kinds fail and what that would cost. No weaker check is built silently.
- A few good runs show that it can work there, not that it always does. C2b still refuses whenever it is unsure.
