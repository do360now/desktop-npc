# Ai-01 autonomy charter

**Status: in force since 2026-12-27, approved by cmc after a trial with C1.**

The team process is the hub's: `docs/WAY-OF-WORKING.md` in helloai-hub (merged at `5f9ac6f`). This page adds only what is different or fixed for Ai-01.
If they conflict, stop and ask cmc. [README.md](README.md) still holds the app's promises and test rules.

## What the lead may do without asking

Once cmc has approved a task, the lead runs all its phases to a qualified candidate: opens rooms, keeps the
board, writes the prompts, spawns the approved roles, sends fixes back, and restarts sessions. This is the
"already explicitly authorized" case of the hub's phase stops. cmc gets one report at the end.

## What always needs cmc, each time

Merge, push, tag, release or publish. Spending or new accounts. Deleting data. Scope changes. A new role or
model family. Changing criteria or tests once they are frozen. Going past a cap. Running Ai-01 on cmc's desktop, any
real click or key press, or using a real profile, key, mailbox, microphone or camera.

## Roles

| Role | Rule |
| --- | --- |
| Lead | Plans, coordinates, reports. Writes no product code and gives no verdict. May commit plans, handoffs and status documents. |
| Writer | One per task, and the only one who commits code, tests and product documents. |
| Reviewer | Reviews the plan, then the code: reads the exact commit and records a verdict before reading the room. |
| Qualifier | Another model family than the writer. Runs the frozen tests in a fresh clone. Passing them doesn't replace the review: in C1 only the reviewer looked beyond the plan. |

Small, reversible work: a writer and a reviewer. Anything touching clicks, sending, keys, privacy or the
network: all four. If the qualifier can't be another family, the verdict is marked DEGRADED.

## Fixed for Ai-01

0. **Look first.** Before planning, read the open board topics and live rooms: newer decisions may be there.
   Check each agent's remaining usage before giving it a role, and name a backup for every role.
   Every wait has a time limit; when it passes, check the real state. A turn reported as failed may have done its
   work: look at the commits before starting it again.
1. **Isolation.** Work happens in a separate clone with no git remote. The lead brings a qualified branch to
   the main checkout only on cmc's word. This limits accidents; it is not a sandbox.
2. **Frozen first.** Criteria and tests are committed and reviewed by another agent before any code.
3. **Verdicts** name a commit. A new commit makes older verdicts STALE.
4. **Caps.** 5 agents at work on a task; a restart of the same role is reported, not counted. 2 correction rounds
   for the plan and, separately, 2 fix rounds for the code. A FAIL is never outvoted by adding reviewers.
5. **Windows, sound, voice and looks** can't be checked by agents on Linux. They go on one list for cmc and are
   never reported as passed.
6. **Lessons.** Each task ends with what the process got wrong, and a proposed change to this page.

## Replaces

In README.md: rule 6's named implementer and "one session at a time" (now one writer per task), and cmc pasting
each prompt. [STATUS.md](STATUS.md) stays the project's board; the hub board tracks the phases of a running task.
