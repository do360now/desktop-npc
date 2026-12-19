// The bus (S20): one place in the main process where every signal passes. main.js emits;
// the activity panel, and later the courier (S22), subscribe; the hub connection (S21) emits.
// Internal only: no third-party plugins (parked until there's a permission model).
// Pure logic, no dependency. Loads with require() and with a <script> tag.
//
// Payloads carry metadata, never content (what was said, typed, heard or seen): the same
// rule as the activity panel. A subscriber that genuinely needs text gets it passed
// explicitly, not broadcast here.
//
// | Type       | Payload                                                                  |
// | ---------- | ------------------------------------------------------------------------ |
// | `input`    | { id, kind: typed|heard|tick|back|reminder|hub, at }                      |
// | `reply`    | { id, ok, code, ms, role, provider, model, actions: [types], mood,        |
// |            |   kind, at, image, clip, inTokens, outTokens }                            |
// |            |   code: null when ok; else the brain's code, 'cancelled' or 'stale'.      |
// |            |   at: when the turn started; image/clip: flags, never the picture/text.   |
// | `state`    | { presence, brain, listen, listening, camera, present, quiet } on change  |
// |            |   brain: 'ok' or the failure code; listen: the mode (off|ptt|wake|always);|
// |            |   listening: the microphone is really open; quiet: quiet mode (S27).     |
// | `speech`   | { id, started: true | ended: true, engine: system|kokoro|speech-api }     |
// | `reminder` | { id, fired: true, missed } | { id, snoozed: true } | { id, done: true }  |
// | `hub`      | { state, code } when the hub connection changes (S21):                   |
// |            |   state: connecting|connected|waiting|stopped|unauthorized               |
// |            | { room, seq, reason, held: true } a message deserves telling (never text) |
// |            | { id, room, count, told: true } Ai-01 was sent to tell about it            |
// |            | { room, seq, posted: true, ok, code, ms } the user's confirmed answer (S22) |
// | `desk`     | { ok } something from the desk list was opened (S26) or a folder's names  |
// |            |   were listed (S32), or could not be:                                    |
// |            |   never its name or its path                                             |
// | `screen`   | { pointed } a reply pointed at the window in a picture (S31): true when   |
// |            |   the mark was shown, false when not; never where, never which window    |
// | `click`    | { ok } a click the user confirmed was delivered (S33), or was not:        |
// |            |   never where, never in which app                                        |
// | `email`    | { ok, class } the outcome of an approved draft, never its recipient or text |
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcBus = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const TYPES = ['input', 'reply', 'state', 'speech', 'reminder', 'hub', 'desk', 'screen', 'click', 'email'];
  const INPUT_KINDS = ['typed', 'heard', 'tick', 'back', 'reminder', 'hub'];

  // log(type, error): where a throwing handler is reported; it never breaks emit().
  // strict: an unknown type is an error (a typo would otherwise go nowhere quietly).
  function create({ log = (type, error) => console.error(`[bus] ${type} handler failed:`, error), strict = true } = {}) {
    const handlers = new Map(); // type -> [fn], in subscription order

    const check = (type) => {
      if (strict && !TYPES.includes(type)) throw new Error(`unknown bus event: ${type}`);
    };

    // Returns off(): unsubscribes this handler (only this one, even if added twice).
    function on(type, fn) {
      check(type);
      if (typeof fn !== 'function') throw new TypeError('bus handler must be a function');
      const entry = { fn };
      if (!handlers.has(type)) handlers.set(type, []);
      handlers.get(type).push(entry);
      return () => {
        const list = handlers.get(type);
        const i = list ? list.indexOf(entry) : -1;
        if (i >= 0) list.splice(i, 1);
      };
    }

    // Handlers run synchronously, in the order they subscribed. Each gets its own
    // shallow copy, so one can't change what the next sees.
    function emit(type, payload = {}) {
      check(type);
      const list = handlers.get(type);
      if (!list || !list.length) return 0;
      let n = 0;
      for (const entry of list.slice()) { // a handler may unsubscribe during emit
        try {
          entry.fn({ ...payload });
          n++;
        } catch (error) {
          try { log(type, error); } catch { /* the logger itself failed: still carry on */ }
        }
      }
      return n;
    }

    const count = (type) => (handlers.get(type) || []).length;
    return { on, emit, count };
  }

  // For snapshots like `state`: returns update(snapshot), which emits only when a field
  // differs from the last snapshot emitted (shallow compare). Returns whether it emitted.
  function onChange(bus, type) {
    let last = null;
    return (snapshot) => {
      const same = last && Object.keys(snapshot).length === Object.keys(last).length
        && Object.keys(snapshot).every((k) => Object.is(snapshot[k], last[k]));
      if (same) return false;
      last = { ...snapshot };
      bus.emit(type, snapshot);
      return true;
    };
  }

  return { create, onChange, TYPES, INPUT_KINDS };
});
