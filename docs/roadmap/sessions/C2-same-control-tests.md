# C2a tests

Automated, in `test/probe-click-target.test.js` with `node --test`. Q1 to Q5 read the script as text and run anywhere.

| Row | For | Check | Pass |
| --- | --- | --- | --- |
| Q1 | P1 | The `extern` declarations; the interface methods that are called; forbidden words | Only the seven system calls of P1. Only CompareElements, ElementFromPoint, GetRuntimeId and GetCurrentPropertyValue are called, no `.m<n>(`. None of: SendInput, mouse_event, keybd_event, SetCursorPos, SetPhysicalCursorPos, SetForegroundWindow, SetFocus, ShowWindow, SetWindowPos, PostMessage, SendMessage, Invoke, Start-Process, Process.Start, Out-File, Set-Content, Add-Content, System.Net, CopyFromScreen |
| Q2 | P2 | Every number from 30000 to 30200, decimal or hex, and the property arguments; forbidden words | Only the five allowed ids, as decimal literals. None of: GetWindowText, GetClassName, AutomationId, ValuePattern, System.Windows.Automation, `.Name` |
| Q3 | Result | The one place that builds the `C2A` line, and all other output | Exactly the fields, in order. Other output has no variable except label, seconds, expect word and countdown |
| Q4 | P3 | Limits of label, seconds and expect | As in P3, and they come before the first system call |
| Q5 | P4, P7 | Coclass, both interface ids, slot order and full signatures, compared with `src/click.js` and P7; the DPI call | As in P7. The DPI call comes before GetCursorPos and its zero result is handled |
| Q6 | P5 | Windows only, skipped elsewhere: run with `-CheckOnly`, which compiles the C# and runs the real comparing function on made-up samples, reading nothing from the screen | Exit 0 and `C2A check ok` |
| Q7 | all | `npm test` | 0 failures; on Linux 3 skipped (2 before) |
| Q8 | all | `git diff --name-only 5f45476..<candidate>` | Only `scripts/probe-click-target.ps1`, `test/probe-click-target.test.js`, `docs/roadmap/sessions/C2-same-control.md`, `C2-same-control-tests.md` and `docs/roadmap/handoffs/C2-p*.md` |

`-CheckOnly` prints `C2A check ok` only if every made-up sample gives the expected counts:

| Sample | Expected |
| --- | --- |
| All equal | same, idsame, typesame, boundssame, windowsame |
| Compare says different, window the same | different, windowsame, replaced; not same |
| Compare says different, window moved by 9 | different; not windowsame, not replaced |
| Compare or lookup returns an error | unknown and never same; replaced if the window is the same |
| No runtime id on either side | same; not idsame |
| One bound off by 2, then by 3 | boundssame, then not |
| Window off by 8, then by 9 | windowsame, then not |
| Bounds missing | same; not boundssame |

The comparing function takes plain values (the compare result and its HRESULT, ids, types, bounds, window), so both callers can use it.

**Not possible here:** no agent on Linux can compile or run the script. The reviewer therefore reads every interop
declaration line by line and says so. The first real run is cmc's: `npm test` for Q6, then the runs in the plan.
