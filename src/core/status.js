// What Ai-01's body shows about its state (S10): brain health from the breaker,
// and the short line shown when the pointer is over Ai-01.
// Loads with a <script> tag and with require().
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcStatus = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // ok: fine. offline: it isn't answering at all (suspended for a bad key or model, or
  // it can't be reached, e.g. Ollama isn't running). limited: backing off after other
  // failures (rate limit, timeouts, server errors).
  function health(state) {
    if (!state || state.ok) return 'ok';
    if (state.suspended || state.code === 'unreachable') return 'offline';
    return 'limited';
  }

  const TROUBLE = {
    auth: 'key not accepted',
    login: 'ChatGPT sign-in needed',
    limit: 'ChatGPT plan limit reached',
    model: 'model not found',
    unreachable: 'not responding',
    rate: 'rate limited',
    timeout: 'slow to answer',
  };

  // s: { listen, camera, thinking, health, code, retrying }
  function describe(s) {
    const parts = [];
    if (s.listen) parts.push('Listening');
    if (s.camera) parts.push('Camera on');
    if (!s.listen && !s.camera) parts.push('Mic and camera off');
    if (s.retrying) parts.push('Brain: trying again...');
    else if (!s.health || s.health === 'ok') parts.push(s.thinking ? 'Thinking...' : 'Brain: ok');
    else parts.push(`Brain: ${TROUBLE[s.code] || (s.health === 'offline' ? 'not responding' : 'having trouble')} (click to retry)`);
    return parts.join(' · ');
  }

  return { health, describe };
});
