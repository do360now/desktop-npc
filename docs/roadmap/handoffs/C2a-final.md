# Handoff: C2a finished, waiting for cmc's measurements

- **Candidate:** `a311ead` on branch `c2-target-probe`, base `5f45476`. Commits after it change documents only.
- **Verdict:** reviewer ai01-c2-review (grok) APPROVE for `a311ead`, room `ai01-c2-p2`. Writer: hermes, deepseek-v4-pro.
  No qualifier: small, read-only, reversible.
- **Evidence:** `npm test` on Linux: 956 tests, 953 pass, 0 fail, 3 skipped (Windows only).
- **Never run or compiled.** There is no PowerShell or C# here. The first check is Q6 in `npm test` on cmc's Windows.
- **History:** plan rejected once (`4500a31`), approved at `196b5de`. Code: `0785012` approved by the reviewer, sent back
  by the lead because a failure could still print a result; `8971b23` rejected for a weak test; `a311ead` approved.
  Both fix rounds are used: a further change needs cmc.
- **Known, not blocking:** the tests don't see output through `Write-Host`; the script has none.
- **Lessons, proposed for the charter:** check that a handoff is committed before starting the agent that reads it; an
  APPROVE that rests on a wrong fact goes back to the reviewer with the reason.

## Next, cmc on Windows

1. `npm test` on the branch: 0 failures, Q6 runs and passes.
2. The runs in [C2-same-control.md](../sessions/C2-same-control.md), "What cmc runs". For `changed`, switch a tab or page
   inside the window. A dialog that is a window of its own doesn't count: today's checks refuse that already.
3. Paste the `C2A` lines to the lead, who applies the rule in the plan: build C2b, or report what fails.
