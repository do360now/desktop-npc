# C2a tests

Automated, in `test/probe-click-target.test.js` with `node --test`. Q1 to Q5 read the script as text and run anywhere.

| Row | For | Check | Pass |
| --- | --- | --- | --- |
| Q1 | P1 | No `SendInput`, `mouse_event`, `keybd_event`, `SetCursorPos`, `SetForegroundWindow`, `SetFocus` call, `PostMessage`, `SendMessage`, `Invoke-`, `Start-Process`, `Out-File`, `Set-Content`, `Add-Content`, `System.Net`, `CopyFromScreen` | None in the script |
| Q2 | P2 | Every number from 30000 to 30200 in the script | Only the seven allowed property ids |
| Q3 | P5 | The one place that builds the `C2A` line | Exactly the fields of P5, in order; no other output has a variable in it except the label, the countdown and the seconds |
| Q4 | P3 | Label and seconds limits, `Expect` choices | As in P3, checked before anything is read from the screen |
| Q5 | P7 | The two interface ids and the slot order, compared with `src/click.js` | Same ids; `ElementFromPoint` in slot 5, `GetCurrentPropertyValue` in slot 8, `CompareElements` in slot 1, `GetRuntimeId` in slot 2 |
| Q6 | P3 to P7 | Windows only, skipped elsewhere: run the script with `-CheckOnly`, which compiles the C# and runs its own checks of the comparing and counting on made-up samples, reading nothing from the screen | Exit 0 and `C2A check ok` |
| Q7 | all | `npm test` | 0 failures; on Linux one more skip than before (3) |
| Q8 | all | `git diff --name-only 5f45476..<candidate>` | Only the two allowed files, and the lead's documents |

`-CheckOnly` is part of the script. Its made-up samples include: all same; one different; a failed call; no runtime id;
bounds off by 2 and by 3 pixels.

**Not possible here:** no agent on Linux can compile or run the script. The reviewer therefore reads every interop
declaration line by line and says so. The first real run is cmc's: `npm test` for Q6, then the runs in the plan.
