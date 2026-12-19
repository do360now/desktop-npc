// The turn timeline (N1): how long each accepted turn waited, from being accepted to its
// reply showing and sounding. It only watches: it is told what the turn manager (turns.js)
// decided, after the fact, and nothing it returns may steer a turn. Pure logic, no effects.
// Loads with a <script> tag and with require(). npc.js calls it (N2).
//
// A turn is accepted -> begun (it got its request id) -> dispatched (really sent: a queued
// turn first waits for the reply before it to be heard) -> valid reply -> shown, voiced -> done.
//
// Tell it, right after each step:
//   user(event, turns.user(event))            typed or heard
//   tick(turns.tick(event))                   Ai-01's own turns
//   dispatched(requestId)                     just before the request goes out
//   settled(requestId, result, turns.settle(requestId, result))
//                                             returns the turn's number if there is a valid
//                                             reply to present, else null
//   interrupted(turns.cancelTick())
//   cleared()                                 after turns.clear(); a reply already in stays open
//                                             until its done(), which says if any of it showed
//   shown(turn), voiced(turn)                 first character, first sound; only the first counts
//   enable(on)                              N3: opt-in. A change forgets every open turn and all
//                                             samples; the turn numbers go on, so a reply from
//                                             before can't be taken for a later turn
//   done(turn, how)                           always, also for a silent reply; how: 'suppressed'
//                                             for a reply that was hidden, replaced or skipped
//                                             (ignored if any of it was presented, or if it
//                                             had no words)
//
// The turn's number is for local callbacks only. Never put it on the event or the result:
// ask() copies the event into the IPC call. It is not a request id nor a speech id.
//
// A sample holds only enums, a boolean and milliseconds; null means it didn't happen or
// couldn't be measured, never zero:
//   waitedMs     accepted -> begun       queueMs   accepted -> dispatched
//   roundTripMs  dispatched -> reply     displayMs accepted -> shown    speechMs accepted -> voiced
// finished: done() was called; false when it was cut short.
// words: there was a valid reply with something to say. A silent reply is replied, finished,
// words false and nothing shown or voiced: a card (a post offer) can show without words.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcTurnTiming = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const KINDS = ['typed', 'heard', 'tick', 'back', 'hub', 'other'];
  // replaced: newer speech took its place in the queue; interrupted: one of Ai-01's own turns
  // gave way (to the user, quiet or away); cancelled: reset, leaving or an aborted request;
  // invalid: the brain answered, but not with a reply that can be used; failed: anything else
  const OUTCOMES = ['replied', 'suppressed', 'failed', 'invalid', 'stale', 'replaced', 'interrupted', 'cancelled'];
  const MAX_SAMPLES = 200;
  const MAX_PRESENTING = 4; // replies in whose done() hasn't come

  // clock: monotonic milliseconds. onSample(sample): told of each closed turn. A clock or
  // observer that throws is ignored. enabled false: every call does nothing.
  function create({ clock = () => performance.now(), onSample = null, enabled = true, max = MAX_SAMPLES } = {}) {
    const limit = Number.isInteger(max) && max > 0 ? max : MAX_SAMPLES;
    const samples = [];
    let seq = 0;
    let waiting = null; // accepted, no request id yet: at most one, as in turns.js
    let active = null; // has a request id, not settled
    const presenting = new Map(); // number -> turn with a valid reply

    const read = () => {
      try {
        const t = clock();
        return Number.isFinite(t) ? t : null;
      } catch { return null; }
    };
    // Time only goes forward: a reading before the turn's last good one is dropped, so it
    // can't make the next interval look right.
    const stamp = (turn, step, at) => {
      const ok = at !== null && (turn.latest === undefined || at >= turn.latest);
      turn[step] = ok ? at : null;
      if (ok) turn.latest = at;
    };
    const span = (from, to) => {
      if (from == null || to == null || to < from) return null;
      const ms = to - from;
      return Number.isFinite(ms) ? ms : null;
    };

    function close(turn, outcome, finished = false) {
      if (!turn) return;
      const sample = Object.freeze({
        kind: turn.kind,
        outcome,
        finished,
        words: Boolean(turn.words),
        waitedMs: span(turn.accepted, turn.begun),
        queueMs: span(turn.accepted, turn.dispatched),
        roundTripMs: span(turn.dispatched, turn.replied),
        displayMs: span(turn.accepted, turn.shown),
        speechMs: span(turn.accepted, turn.voiced),
      });
      samples.push(sample);
      if (samples.length > limit) samples.shift();
      try { // an observer never breaks a turn, also not an async one
        const back = onSample ? onSample(sample) : null;
        if (back && typeof back.then === 'function') back.then(null, () => {});
      } catch { /* ignored */ }
    }

    function accept(event, at) {
      const turn = { number: ++seq, kind: KINDS.includes(event && event.kind) ? event.kind : 'other' };
      stamp(turn, 'accepted', at);
      return turn;
    }

    function closeActive(outcome) {
      const turn = active;
      active = null;
      close(turn, outcome);
    }

    function begin(turn, start, at) {
      closeActive('cancelled'); // only if a step was missed: there is one request at a time
      turn.requestId = start.id;
      stamp(turn, 'begun', at);
      active = turn;
    }

    // The turn manager handed back a start: that is the turn that was waiting.
    function beginWaiting(start, at) {
      const turn = waiting;
      if (!start || !turn) return;
      waiting = null;
      begin(turn, start, at);
    }

    const isActive = (requestId) => Boolean(active) && active.requestId === requestId;

    function mark(number, step) {
      const turn = presenting.get(number);
      if (turn && turn[step] === undefined) stamp(turn, step, read()); // null (no reading) stays: a later one would be wrong
    }

    const calls = {
      // Returns the turn's number, or null for a refused input.
      user(event, decision) {
        if (!decision.accepted) return null;
        const at = read();
        if (decision.start) {
          if (active && isActive(decision.cancel)) closeActive('interrupted');
          const turn = accept(event, at);
          begin(turn, decision.start, at);
          return turn.number;
        }
        if (!decision.queued) return null;
        const old = waiting; // turns.js has one place in the queue: whatever waited was replaced
        waiting = accept(event, at);
        const { number } = waiting;
        close(old, 'replaced');
        return number;
      },

      tick(start) {
        if (!start) return null; // skipped
        const at = read();
        const turn = accept(start.event, at);
        begin(turn, start, at);
        return turn.number;
      },

      dispatched(requestId) {
        if (isActive(requestId) && active.dispatched === undefined) stamp(active, 'dispatched', read());
        return null;
      },

      settled(requestId, result, decision) {
        const at = read();
        if (!isActive(requestId)) { // late, a duplicate, or asked before the timeline was switched on
          beginWaiting(decision.start, at);
          return null;
        }
        const turn = active;
        active = null;
        let number = null;
        if (decision.play && result && result.ok) {
          stamp(turn, 'replied', at);
          turn.words = typeof result.say === 'string' && result.say.trim() !== '';
          number = turn.number;
          presenting.set(number, turn);
        } else {
          close(turn, result && result.aborted ? 'cancelled' : result && result.stale ? 'stale'
            : result && result.error && result.error.code === 'scrambled' ? 'invalid' : 'failed');
        }
        beginWaiting(decision.start, at);
        if (presenting.size > MAX_PRESENTING) {
          const [oldest, lost] = presenting.entries().next().value;
          presenting.delete(oldest);
          close(lost, 'replied');
        }
        return number;
      },

      interrupted(decision) {
        if (decision.cancel == null) return null;
        const at = read();
        if (isActive(decision.cancel)) closeActive('interrupted');
        beginWaiting(decision.start, at);
        return null;
      },

      // Every turn without a reply ends here: some (begun, still waiting for quiet) never reach
      // settled(). A reply that is already in may still show (Ai-01 walks off with its bubble)
      // or never will (a reset hides it): its own done() tells which.
      cleared() {
        const queued = waiting;
        waiting = null;
        closeActive('cancelled');
        close(queued, 'cancelled');
        return null;
      },

      shown(number) { mark(number, 'shown'); return null; },
      voiced(number) { mark(number, 'voiced'); return null; },

      done(number, how) {
        const turn = presenting.get(number);
        if (!turn) return null;
        presenting.delete(number);
        const hidden = how === 'suppressed' && turn.words && turn.shown === undefined && turn.voiced === undefined;
        close(turn, hidden ? 'suppressed' : 'replied', true);
        return null;
      },
    };

    // A mistake in here, or a decision it doesn't understand, must never reach the caller.
    const api = {};
    for (const [name, call] of Object.entries(calls)) {
      api[name] = (...args) => {
        if (!enabled) return null;
        try { return call(...args); } catch { return null; }
      };
    }
    api.enable = (on) => {
      if ((on === true) === enabled) return;
      enabled = on === true;
      waiting = null;
      active = null;
      presenting.clear();
      samples.length = 0;
    };
    api.samples = () => samples.slice();
    api.open = () => (waiting ? 1 : 0) + (active ? 1 : 0) + presenting.size;
    return api;
  }

  return { create, KINDS, OUTCOMES, MAX_SAMPLES, MAX_PRESENTING };
});
