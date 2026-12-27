# C1 test plan

Frozen once the plan review approves it. Later changes need cmc. Run in a fresh clone at the exact commit, on
Linux with Node 22, `npm ci` with `ELECTRON_SKIP_BINARY_DOWNLOAD=1`. No real clicks, models, hub or profile.
Use the fake child in `test/click.test.js`; short injected timeouts are fine.

| Test | Covers | Do | Must see |
| --- | --- | --- | --- |
| T1 | R1, R2, R4 | Order sent, `#clicked back` arrives, helper never closes | `clicked`, `back: true`, before any timeout; `child.killed` already true when the await resumes |
| T2 | R1, R4 | After the order: close with no answer; child `error`; write throws; timeout | `{ word: 'unknown' }` each time, one write attempted; `child.killed` already true when the await resumes, except after close |
| T3 | R1, R3, R4 | Before the order: spawn throws; child `error`, close or timeout before ready; `last()` refuses, throws or gives a bad number | `failed` (or its own reason); nothing with order numbers was written (the empty `end()` may stay); `child.killed` already true when the await resumes, except after close or when spawn threw |
| T4 | R2 | Each word of `WORDS` as an answer; split chunks; CRLF; two lines in one chunk; after the order: a blank line, then a repeated `#ready`, then `#clicked back` | Each word kept; `back` and `away` right; the last case `clicked`, `back: true` |
| T5a | R2 | Valid answer, then `error`, another answer, or close 1 | The first valid answer stays |
| T5b | R2 | After the order: `#clicked`, `#clicked maybe`, `#constructor`, `#busy back`, `#failed away`, 4097 characters without a line end; each followed by a valid line. Separately: an unfinished line, then close | `unknown` in every case. The cases followed by a valid line settle before the timeout, and that line changes nothing |
| T5c | R2 | `#clicked back` before `#ready`; in one chunk with `#ready`; emitted inside `last()`; each then close. 4097 characters before the order | Never `clicked`; `failed` if no order went out, `unknown` if it did; the long one `failed`, no order |
| T6 | R3, R4 | `#ready` twice; events after the result; a `kill` that throws after `#clicked back`, after a refusal word, on a timeout and before the order | One write; no uncaught error; the process can exit; the promise still resolves with the word already chosen (`clicked`, that word, `unknown`, `failed`) |
| T7 | R5 | Read the script text and compare it with the base | 0/1 failed, 2 unknown with the button-up kept, 3/4 clicked; all earlier checks unchanged |
| T8 | R6 | `refused()` for every word; the real `settleOffer` path with `clickGo` rejecting, giving nothing, or returning a refusal | The exact new sentence; every other sentence as on the base; a refusal is said unchanged; no new offer; `clickGo` called once |
| T9 | R7 | The pure outcome function with a confirmed click, every refusal and `unknown`. Read `click:go` | A record only for a confirmed click; payload exactly `{ ok }`; `clicked once`, `not clicked` or `unconfirmed`. `click:go` uses the function, clears `lastClick` before trying, and logs a fixed text in `catch` |
| T10 | all | `npm test` | Exit 0; 0 failed, 0 cancelled; only the 2 known Windows skips |
| T11 | R8, scope | `git diff --name-only cc9407e..CANDIDATE`, `git diff --check`, read the docs | Allowed files plus the charter, plan, test plan and handoffs; docs match the behaviour |
| T12 | the tests | In a scratch copy, put back each of: waiting for close, `failed` after the order, `failed` on a lost IPC answer, resolving before the kill, accepting an answer from before the order | The matching test fails each time |
| T13 | R1, R4 | v2. `close`, and separately `error`, emitted inside `last()`, which then returns a good spot; `#clicked back` afterwards | `failed`; `stdin.end` never got order numbers |
| T14 | R2 | v2. More than 4096 characters before the order: emitted inside `last()`; in one chunk before `#ready`; in one chunk after `#ready`; built up over several chunks. Each with `#clicked back` afterwards. Also exactly 4096 characters in all, then a normal order and answer | Over the limit: `failed`, no order numbers written. At the limit: `clicked` |
| T15 | R2 | v2. `#ready` and `#clicked back` in one chunk, and `stdin.end` itself emits one more line end on stdout | Not `clicked` |
| T16 | R1, R4 | v2. `last()` throws; timeout before ready with a `kill` that throws | `failed`, no order numbers; the promise resolves |
| T17 | R8 | v2. Read README's Clicks row and `docs/architecture.md` | They say: any outcome after the order without a valid answer is unconfirmed, whether or not the helper has ended |

**Version 2, 2026-12-27:** T13 to T17 added after the review of `e2d8064`, on cmc's yes in the lead's session. T1 to
T12 are unchanged. T13 to T15 must fail on `e2d8064` first.

**Red first:** the writer shows T1 and T2 failing on the base code before the fix.

**For cmc, never reported as passed by an agent:** on Windows, the two skipped script tests and one real click
in a ticked throwaway app.
