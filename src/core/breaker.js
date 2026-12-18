// The circuit breaker: after the brain fails, how long until Ai-01 asks it again on its
// own. Pure logic, no timers: npc.js reads the wait and schedules the next tick.
// Loads with a <script> tag and with require().
//
// - n consecutive failures: the next tick in min(15 x 2^n, 900) seconds, +-20% jitter;
// - a rate limit with retryAfter: at least that long;
// - auth, login, plan limit or model errors: no autonomous ticks at all until reset();
// - one success (or a refusal, which is not the brain failing) resets everything.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcBreaker = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const BASE = 15;
  const CAP = 900;
  const JITTER = 0.2;
  const SUSPEND = ['auth', 'login', 'limit', 'model'];

  // random: a function returning [0, 1), injectable for tests.
  function create({ random = Math.random } = {}) {
    let failures = 0;
    let code = null;
    let suspended = false;

    const state = () => ({ ok: failures === 0, failures, code, suspended });

    function reset() {
      failures = 0;
      code = null;
      suspended = false;
      return state();
    }

    // result: what think() gave back ({ ok, error: { code, retryAfter } }).
    // Returns the new state plus wait: seconds until the next autonomous tick when
    // failing (Infinity while suspended), null when the brain is fine.
    function report(result) {
      const errorCode = result && result.error ? result.error.code : result && result.ok ? null : 'server';
      if (!errorCode || errorCode === 'refusal') return { ...reset(), wait: null };
      failures++;
      code = errorCode;
      suspended = SUSPEND.includes(errorCode);
      if (suspended) return { ...state(), wait: Infinity };
      let wait = Math.min(BASE * 2 ** failures, CAP) * (1 + (random() * 2 - 1) * JITTER);
      const retryAfter = Number(result.error && result.error.retryAfter);
      if (errorCode === 'rate' && Number.isFinite(retryAfter)) wait = Math.max(wait, retryAfter);
      return { ...state(), wait };
    }

    return { report, reset, state };
  }

  return { create, BASE, CAP, JITTER };
});
