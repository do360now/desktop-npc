# FND-010 and FND-013 (excerpt)

> From `reports/REVIEW-DEFENDER-AI01-2026-12-14.md` in cmc's `agents` repo, word for word as posted by Fable in `ai-01-roadmap` #7690. File and line numbers are from the snapshot it reviewed (S27 at `b8bbf0a`, before S27a).

- FND-010 medium desktop-npc/src/core/turns.js:70 Cancelling a Hub or return turn can strand accepted input and reverse its order
- FND-013 low desktop-npc/src/main.js:2046 Quiet mode can announce a notice that is no longer in the tray

### FND-010 · Preserve a question when a background turn is cancelled

**Evidence.** `src/core/turns.js:39–47,59–74` replaces a tick immediately, but queues user input behind a Hub summary or return greeting. I ran a Hub turn, queued typed A, called `cancelTick()`, then settled the cancelled ID. A stayed pending with no active request. Typed B started first and A followed B. The same sequence occurred in all three snapshots. The renderer clears accepted text at `src/renderer/npc.js:1301–1304`. Becoming away and S27 Quiet both call the cancellation path at lines 1153–1157 and 1183–1188.

**Recommendation.** Give cancellation an explicit outcome for pending input. Start the oldest accepted user turn immediately when allowed, or retain it in a visible paused queue with an explicit resume event. Pass the next request back to the renderer. Silence the cancelled Hub fallback at line 660 when Quiet is active.

**Acceptance check.** Cover Hub and return turns, typed and heard input, Quiet and away, and late completion of the cancelled request. A must run exactly once before B. A cancelled Hub response must produce no notice during Quiet.

### FND-013 · Make Quiet's wake-up count match its wording · roadmap only

**Evidence.** `src/main.js:1633–1638,2005,2033–2048` increments an in-memory counter for new live notices while Quiet. I listed one notice, muted the room and woke Ai-01. The away list had zero unread notices and the wake-up line said one was in the tray. `src/core/quiet.js:74–78` describes current contents. The counter describes arrivals since Quiet began and resets across restarts.

**Recommendation.** For a line about current contents, derive the count from the away list when waking. If the intent is arrivals during Quiet, say that explicitly and persist enough state to survive a restart. Keep timer expiry silent as agreed in the S27 plan.

**Acceptance check.** Test opening or muting a room while quiet, older unread items, a replay, a restart and an extended timer. Compare the spoken or displayed count with the tray at the same instant.
