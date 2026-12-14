# FND-011 and FND-012 (excerpt)

> From `reports/REVIEW-DEFENDER-AI01-2026-12-14.md` in cmc's `agents` repo, word for word as posted by Fable in `ai-01-roadmap` #7688 on cmc's yes. File and line numbers are from the snapshot it reviewed, before S27a moved `postToHub` into `src/hublink.js`.

- FND-011 medium desktop-npc/src/main.js:1755 The reply UI reports definite failure when delivery is unknown
- FND-012 medium desktop-npc/src/hub.js:135 Connection recovery depends on receiving a close event

### FND-011 · Tell the user when delivery is uncertain

**Evidence.** `src/hub.js:84–86,136–146,200–207` rejects pending requests on disconnect or timeout. I closed the fake connection after it recorded a post request and before the acknowledgement. `src/main.js:1722–1726,1751–1755` reported that nothing was posted. The client cannot tell whether the room accepted the message before the connection closed. A user following that message may resend it.

**Recommendation.** Distinguish “never sent”, “rejected”, “confirmed” and “delivery unknown”. For the last case, offer to open the room before retrying. Keep unread state until acknowledgement or an explicit user action. Only automate retries if the receiving system can deduplicate them.

**Acceptance check.** Model both a server that saved a post and lost its reply, and one that never saw the post. Both should show an uncertain outcome after a lost acknowledgement. Explicit refusals and successful replies should stay distinct.

### FND-012 · Bound the time spent connecting

**Evidence.** The existing `test/hub.test.js:112–118` timed out after three seconds on Linux with Node 22.21.1 on all three snapshots. Separately, an injected socket emitting only an error left `createHub` in “connecting” with zero timers. Adding a close event moved it to “waiting” with one timer. `src/hub.js:88–148` assumes close follows error. The settings probe at lines 215–246 already has a deadline. The fake case establishes the state-machine gap. I did not establish the exact socket event sequence in Electron.

**Recommendation.** Add a connection and welcome deadline. Handle error, close and timeout through one completion path per connection. Cancel it on welcome or stop and ignore stale socket callbacks.

**Acceptance check.** A socket that never welcomes, an error without close, and error followed by close each schedule one retry. A stopped connection schedules none. Keep the existing refusal behavior.
