# Make Ai-01 verification reliable from Node tests through the desktop UI

**Implementation plan · desktop-npc · 18 December 2026**

Draft based on `8a599b4`. Paths and commands below are relative to the repository root.

## Session scope

Read `docs/roadmap/README.md`, `docs/roadmap/STATUS.md`, its latest relevant handoff and this plan. Use the roadmap branch workflow and a fresh worktree when needed. Confirm the current base before editing. The audit saw package 0.13.0 and local tag v0.13.0 at the reviewed main commit while STATUS still called it upcoming. Reconcile local facts in the next handoff. A local tag alone does not establish publication.

Work in three separately reviewable steps. Keep microphone, camera and external integrations off. Never use a real profile, mail account, model, hub or personal conversation. No push, merge, tag, release, upload or GitHub settings change is authorized by this plan.

## 1. Fix the doctor test cancellation

- [x] Run `node --version`, `node --test test/doctor.test.js` and `npm test`. Record the exit status and cancelled count as well as failures. Loopback listeners are needed for parts of the full suite. Separate permission errors from test defects.
- [x] On Node 22.21.1 the audit saw five doctor cases pass and eight cancelled. The full run with loopback available returned exit 1 with 497 passed, eight cancelled and zero failed. The slow mock fetch waits for an abort signal without keeping Node alive. A pending promise alone is insufficient.
- [x] Check the current `src/doctor.js` result text and the mock before applying the candidate below. Keep the change test-only. The bounded timer holds the event loop open, and the extra assertion prevents an unrelated error from satisfying the test.

```diff
--- a/test/doctor.test.js
+++ b/test/doctor.test.js
@@ -111,12 +111,20 @@
   });
   globalThis.fetch = ((inner) => async (url, init = {}) => {
     if (String(url).endsWith('/chat/completions')) {
-      return new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
+      // A pending Promise alone cannot keep Node alive for AbortSignal.timeout().
+      return new Promise((_resolve, reject) => {
+        const guard = setTimeout(() => reject(new Error('reply was never aborted')), 2000);
+        init.signal.addEventListener('abort', () => {
+          clearTimeout(guard);
+          reject(init.signal.reason);
+        }, { once: true });
+      });
     }
     return inner(url, init);
   })(globalThis.fetch);
   const results = await doctor.runChecks(ctxFor(cloudRt(KEY), { replyTimeoutMs: 50 }));
   assert.equal(byId(results, 'reply').status, 'fail');
+  assert.match(byId(results, 'reply').detail, /No answer within/);
 });

 test('the report never contains the API key, even when a server echoes it', async () => {
```

- [x] Run the targeted test repeatedly, then the full suite in a disposable checkout. A temporary export with the proposed change passed 505/505 in the audit. Use the current test inventory for acceptance. Require zero unexpected cancellations and a successful exit.
- [x] Negative control in a throwaway copy only — increase the test's requested 50 ms reply limit beyond the 2 s guard. The timeout-specific assertion must fail and later tests should still run. Restore the normal limit and rerun. Do not mask the problem by extending all production timeouts or retrying failed CI jobs automatically.

## 2. Verify a real desktop flow with fake services

- [x] Review `test/e2e-brain.test.js`, `test/drafts.test.js`, `test/mail-wire.test.js`, `scripts/mock-brain.mjs` and the profile setup in `src/main.js`. Reuse their helpers. The existing draft unit tests already cover stale contacts and repeat approval. Connect the UI and main-process behavior in this step.
- [x] Add an opt-in smoke command with a unique temporary `AI01_PROFILE`, a loopback mock brain on a dynamic port, synthetic contacts and an injected recording mail transport. Write a short `docs/roadmap/` verification guide usable by any client. Keep test instrumentation scoped to the harness and out of release builds. Never fall back to a real sender or endpoint.
- [x] Exercise the following user-visible paths. Verify cancelled drafts send nothing, a changed contact invalidates the displayed draft, double approval sends the approved content exactly once to the fake transport, and a failed send does not retry. Check that the mock receives no email address and diagnostic output contains neither addresses nor credential sentinels.
- [x] Capture sanitized evidence of the displayed state. Close the app and mock servers and remove only the run's disposable profile. A missing display is an explicit unverified UI step. Record device-dependent checks separately.

## 3. Keep the release decision reviewable

- [x] Preserve the existing `npm test` exit-code gate in `.github/workflows/ci.yml` and the Windows and macOS release jobs. Keep desktop smoke execution separate until a suitable display runner has been demonstrated. Keep the ordinary Node checks independent of Electron downloads. (Done as written; `release.yml` was removed later, in `cfd3bbb`, on cmc's word.)
- [x] Add a concise `REVIEW.md` for consent, stale draft protection, local data exposure and workflow permissions. Record proposed owners and tag protection for the owner's decision. The `v*` workflow can publish a release. Do not create a tag to test it.
- [x] Use `docs/roadmap/HANDOFF_TEMPLATE.md` to report revision, test totals, negative control, UI evidence, remaining device checks and review status. Keep unrelated roadmap items separate.

## Start a fresh session

> Read `docs/roadmap/sessions/2026-12-18-agent-verification.md` and the repo instructions. Check the current revision and local changes against this draft. Implement this session plan using the roadmap workflow. Begin by reproducing the doctor cancellation and keep publication outside the session. Preserve unrelated work. Report the exact revision and commands tested, failures, skips, remaining decisions and the next step.

Adapted from [Rethinking Claude Code best practices](https://claude.dev/blog/rethinking-claude-code-best-practices/). The local project rules govern implementation.
