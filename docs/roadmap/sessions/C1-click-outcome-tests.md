# C1 test plan

Frozen once the plan review approves it. Later changes need cmc. Run in a fresh clone at the exact commit, on
Linux with Node 22, `npm ci` with `ELECTRON_SKIP_BINARY_DOWNLOAD=1`. No real clicks, models, hub or profile.
Use the fake child in `test/click.test.js`; short injected timeouts are fine.

| Test | Covers | Do | Must see |
| --- | --- | --- | --- |
| T1 | R1, R2 | Order sent, `#clicked back` arrives, helper never closes | `clicked`, `back: true`, before any timeout |
| T2 | R1 | After the order: close with no answer; child `error`; write throws; timeout | `unknown` each time, one write attempted |
| T3 | R1, R3 | Before the order: spawn throws; close or timeout before ready; `last()` refuses, throws or gives a bad number | `failed` (or its own reason), no order line |
| T4 | R2 | Each word of `WORDS` as an answer; split chunks; CRLF; two lines in one chunk | Each word kept; `back` and `away` right |
| T5 | R2 | Valid answer, then `error`, another answer, or close 1. Also `#clicked`, `#clicked maybe`, `#constructor`, an unfinished line then close, over 4096 characters, an answer before ready | First valid answer kept; every malformed case `unknown`; the answer before ready is never a click |
| T6 | R3, R4 | `#ready` twice; answered helper that hangs; late events | One write; killed within 2 s; no uncaught error; the process can exit |
| T7 | R5 | Read the script text and compare it with the base | 0/1 failed, 2 unknown with the button-up kept, 3/4 clicked; all earlier checks unchanged |
| T8 | R6 | `refused('unknown')`; the real `settleOffer` path with `clickGo` rejecting or giving nothing | The exact sentence; no new offer; `clickGo` called once |
| T9 | R7 | The `click:go` handling with confirmed, refused and `unknown` results, and an older success | `lastClick` only after a confirmed click, cleared before a new try; bus payload exactly `{ ok }`; log words right and nothing private |
| T10 | all | `npm test` | Exit 0; 0 failed, 0 cancelled; only the 2 known Windows skips |
| T11 | R8, scope | `git diff --name-only cc9407e..CANDIDATE`, `git diff --check`, read the docs | Allowed files plus the charter, plan, test plan and handoffs; docs match the behaviour |
| T12 | the tests | In a scratch copy, put back each of: waiting for close, `failed` after the order, `failed` on a lost IPC answer | The matching test fails each time |

**Red first:** the writer shows T1 and T2 failing on the base code before the fix.

**For cmc, never reported as passed by an agent:** on Windows, the two skipped script tests and one real click
in a ticked throwaway app.
