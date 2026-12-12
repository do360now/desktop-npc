// Presence: is anybody at the computer? Pure logic, no timers: main.js feeds it
// powerMonitor events and a 30-second idle poll, and sends each change it returns to
// the overlay, which stops thinking while the user is away. Loads with require() and
// with a <script> tag.
//
// States: here, slow (idle 10 min: ticks 3x slower), away (locked, asleep, or idle 20 min).
// Every method returns a change { state, reason, awaySeconds, back } or null for none.
// awaySeconds: how long the user has been gone, counted from their last input when the
// absence started with idling. back: true when they return after more than BACK_AFTER
// seconds away, which is when Ai-01 may greet them.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcPresence = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const SLOW_AFTER = 10 * 60; // idle seconds before ticks slow down
  const AWAY_AFTER = 20 * 60; // idle seconds before Ai-01 stops thinking
  const BACK_UNDER = 60; // idle below this means someone is at the keyboard again
  const BACK_AFTER = 5 * 60; // away longer than this: a [back] event
  const POLL_SECONDS = 30;

  // now: a function returning milliseconds, injectable for tests.
  function create({ now = Date.now } = {}) {
    let state = 'here';
    let reason = null; // why we're slow or away: idle, locked, asleep
    let since = 0; // ms: when the user was last there
    let locked = false;
    let asleep = false;

    const snapshot = () => ({ state, reason, locked, asleep });
    const awaySeconds = () => (state === 'here' ? 0 : Math.max(0, Math.round((now() - since) / 1000)));

    // Move to a new state; null if nothing changes.
    function go(next, why, gone = now()) {
      if (next === state && why === reason) return null;
      const wasAway = state === 'away';
      if (state === 'here' && next !== 'here') since = gone;
      const seconds = awaySeconds();
      state = next;
      reason = next === 'here' ? null : why;
      return {
        state,
        reason: next === 'here' ? why : reason,
        awaySeconds: seconds,
        back: next === 'here' && wasAway && seconds > BACK_AFTER,
      };
    }

    // Where the flags and the idle time put us, if they decide it.
    function settle() {
      if (locked) return go('away', 'locked');
      if (asleep) return go('away', 'asleep');
      return null;
    }

    return {
      get state() { return snapshot(); },

      lock() { locked = true; return settle(); },
      suspend() { asleep = true; return settle(); },

      unlock() {
        if (!locked) return null;
        locked = false;
        return asleep ? settle() : go('here', 'locked');
      },

      resume() {
        if (!asleep) return null;
        asleep = false;
        return locked ? settle() : go('here', 'asleep');
      },

      // The idle poll. seconds: powerMonitor.getSystemIdleTime(). isLocked: what
      // powerMonitor.getSystemIdleState() says, which catches a missed lock or unlock.
      idle(seconds, isLocked) {
        if (isLocked === true && !locked) return this.lock();
        if (isLocked === false && locked) return this.unlock();
        if (locked || asleep) return null;
        const last = now() - seconds * 1000;
        if (seconds >= AWAY_AFTER) return go('away', 'idle', last);
        if (state === 'here' && seconds >= SLOW_AFTER) return go('slow', 'idle', last);
        if (state !== 'here' && seconds < BACK_UNDER) return go('here', reason);
        return null;
      },
    };
  }

  // How the brain is told why the user was away.
  const REASON_TEXT = { locked: 'they locked the screen', asleep: 'the computer slept', idle: 'they stepped away' };

  return { create, REASON_TEXT, SLOW_AFTER, AWAY_AFTER, BACK_UNDER, BACK_AFTER, POLL_SECONDS };
});
