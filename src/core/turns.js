// The turn manager: decides which request to the model runs, which waits and which is
// refused, so nothing the user types or says is silently lost and an idle tick never
// gets in the way of the user. Pure logic, no effects: npc.js carries out the decisions
// (sending, cancelling, speaking). Loads with a <script> tag and with require().
//
// State: `inflight` is the one request out to the model ({ id, kind }) or null;
// `pending` is at most one user turn waiting for it to finish.
//
// Only the in-flight request's result may play. A result for any other id (cancelled,
// cleared, or a duplicate) is ignored, and so is one the brain marked stale or aborted.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcTurns = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const BUSY_NOTE = 'Still answering, one moment.';

  function create() {
    let seq = 0;
    let inflight = null;
    let pending = null;

    const begin = (event, after) => {
      inflight = { id: ++seq, kind: event.kind };
      return { id: inflight.id, event, after };
    };

    return {
      get inflight() { return inflight; },
      get pending() { return pending; },
      busy: () => Boolean(inflight || pending),

      // A tick came due: { id, event } to send, or null to skip it.
      tick(event) {
        return inflight || pending ? null : begin(event, false);
      },

      // A typed or heard turn. Returns { accepted, start?, cancel?, queued?, note? }:
      // start is a request to send now, cancel an id to abort, note something to show.
      user(event) {
        if (!inflight) return { accepted: true, start: begin(event, false) };
        if (inflight.kind === 'tick') {
          const cancel = inflight.id;
          return { accepted: true, cancel, start: begin(event, false) };
        }
        if (!pending) {
          pending = event;
          return { accepted: true, queued: true };
        }
        if (event.kind === 'typed') return { accepted: false, note: BUSY_NOTE };
        if (pending.kind === 'heard') { // newer speech replaces older speech
          pending = event;
          return { accepted: true, queued: true };
        }
        return { accepted: false }; // heard while a typed turn waits: the typed one wins
      },

      // A result arrived for request id. Returns { play, start? }: whether to act on
      // it, and the pending turn to send next (after: true, it follows a reply).
      settle(id, result) {
        if (!inflight || inflight.id !== id) return { play: false, start: null };
        inflight = null;
        const play = Boolean(result) && !result.stale && !result.aborted;
        const next = pending;
        pending = null;
        return { play, start: next ? begin(next, true) : null };
      },

      // The user went away or quiet started: drop an in-flight tick, hub summary or
      // [back], never a user turn. A user turn waiting behind it starts now (FND-010), so
      // it is neither stranded nor overtaken by the next one.
      // Returns { cancel, start }: the id to abort, and a request to send now; each or null.
      cancelTick() {
        if (!inflight || inflight.kind === 'typed' || inflight.kind === 'heard') return { cancel: null, start: null };
        const cancel = inflight.id;
        inflight = null;
        const next = pending;
        pending = null;
        return { cancel, start: next ? begin(next, false) : null };
      },

      // Reset, brain change or leaving: forget both. Returns { cancel }: the id to abort.
      clear() {
        const cancel = inflight ? inflight.id : null;
        inflight = null;
        pending = null;
        return { cancel };
      },
    };
  }

  return { create, BUSY_NOTE };
});
