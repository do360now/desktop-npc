// Quiet mode (S27): for a windowed call or a focus block. While it is on, Ai-01 sits,
// starts nothing by itself, makes no sound, and hub notices go to the away list. Pure
// logic with an injected clock: main.js keeps the timer, quiet.json and the tray.
// Loads with require() and with a <script> tag.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcQuiet = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const CHOICES = Object.freeze([30, 60, null]); // minutes; null: until the user wakes it
  const MAX_AHEAD_MS = 24 * 60 * 60 * 1000; // a saved end further off than this is not believed

  // now: a function returning ms. saved: what data() returned earlier (quiet.json), or anything.
  function create({ now = Date.now, saved } = {}) {
    let on = false;
    let until = null; // ms, or null while on: until woken

    if (saved && typeof saved === 'object' && saved.on === true) {
      if (saved.until === null) on = true;
      else if (Number.isFinite(saved.until) && saved.until > now() && saved.until <= now() + MAX_AHEAD_MS) {
        on = true;
        until = saved.until;
      }
    }

    // minutes: one of CHOICES. False for anything else, and nothing changes.
    function start(minutes) {
      if (!CHOICES.includes(minutes)) return false;
      on = true;
      until = minutes === null ? null : now() + minutes * 60 * 1000;
      return true;
    }

    // True when it was on.
    function stop() {
      const was = on;
      on = false;
      until = null;
      return was;
    }

    // Ends it when its time has come: true once, at the first call after the end.
    function check() {
      if (!on || until === null || now() < until) return false;
      on = false;
      until = null;
      return true;
    }

    const state = () => ({ on, until });
    const data = () => ({ on, until }); // quiet.json
    const nextAt = () => (on ? until : null); // when main's timer should call check()
    return { start, stop, check, state, data, nextAt };
  }

  const hhmm = (ms) => {
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  // The tray's line for the submenu.
  function label(state) {
    if (!state || !state.on) return 'Quiet';
    return state.until === null ? 'Quiet until you wake me' : `Quiet until ${hhmm(state.until)}`;
  }

  // What Ai-01 shows when quiet starts (and once at start-up while it is on).
  function started(state) {
    const end = state && state.until != null ? `until ${hhmm(state.until)}` : 'until you wake me';
    return `I'll be quiet ${end}. Hub notices go to my tray list.`;
  }

  // What Ai-01 shows when quiet ends. why: 'woken' (the user ended it) or 'timer'.
  // The timer ends it without a word (the user may still be in the call): ''.
  // unread, more: what the tray's away list holds now (total(), more()), so the line says
  // the number the tray shows, "100+" included (FND-013). A count, never a room or a text.
  function ended(why, unread, more = false) {
    if (why !== 'woken') return '';
    const n = Number.isFinite(unread) && unread > 0 ? Math.floor(unread) : 0;
    if (!n) return 'Quiet time is over.';
    const count = `${n}${more ? '+' : ''}`;
    return `Quiet time is over. ${count === '1' ? '1 notice is' : `${count} notices are`} in my tray list.`;
  }

  // What the listen filter (wake.js) is given while quiet: "Always" counts as "Wake
  // word", and there is no follow-up window, so a call's talk is not taken as turns.
  function listenArgs(mode, quiet, followUntil) {
    if (!quiet) return { mode, followUntil };
    return { mode: mode === 'always' ? 'wake' : mode, followUntil: 0 };
  }

  // ---- S28: the words ----
  // "quiet for an hour", "wake up": a strict one-line grammar the harness matches itself;
  // a sentence that does not match goes to the brain, which cannot change quiet mode.
  const DEFAULT_MINUTES = 60; // "be quiet", "/quiet": no length given
  const LENGTHS = {
    '30 minutes': 30, 'thirty minutes': 30, 'half an hour': 30,
    '60 minutes': 60, 'sixty minutes': 60, 'an hour': 60, '1 hour': 60, 'one hour': 60,
  };
  const STOPS = new Set(['/wake', 'wake up', 'you can talk again', 'quiet off']);
  const NEED_NAME = 'Say my name with it: Ai-01, be quiet.';

  // event: { kind, text }. { start: 30 | 60 | null }, { stop: true }, { keep: true } or null.
  // Only text the user typed or said (kind typed or heard); one line; an optional leading
  // "please" and one final "." or "!". stop only while quiet (opts.quiet), else null: it is a
  // sentence. keep: "be quiet" or "/quiet" while already quiet names no length, so the end
  // stays as it is (#7705 finding 2, cmc); a named length still sets it.
  function parse(event, { quiet = false } = {}) {
    if (!event || (event.kind !== 'typed' && event.kind !== 'heard') || typeof event.text !== 'string') return null;
    if (/[\r\n]/.test(event.text)) return null; // one line, as desk.js asks()
    const t = event.text.trim().toLowerCase().replace(/\s+/g, ' ')
      .replace(/^please,? /, '').replace(/[.!]$/, '');
    if (STOPS.has(t)) return quiet ? { stop: true } : null;
    if (t === '/quiet' || t === 'be quiet') return quiet ? { keep: true } : { start: DEFAULT_MINUTES };
    const slash = /^\/quiet (\d+)$/.exec(t);
    if (slash) return CHOICES.includes(Number(slash[1])) ? { start: Number(slash[1]) } : null;
    const m = /^(?:be )?quiet (?:for (.+)|until i wake you)$/.exec(t);
    if (!m) return null;
    if (m[1] === undefined) return { start: null };
    return Object.prototype.hasOwnProperty.call(LENGTHS, m[1]) ? { start: LENGTHS[m[1]] } : null;
  }

  // #7647 point 13 (cmc): with Listen on "Always" and quiet off, a heard phrase starts
  // quiet only when it begins with the wake word. match: wake.js match(). { send: rest }
  // (the name taken off, so parse sees the sentence), { note } (a start without the name:
  // nothing starts and the brain is not asked), or null: as before, unchanged.
  function heardAlways(phrase, { mode, quiet, match }) {
    if (mode !== 'always' || quiet) return null;
    const m = match(phrase);
    if (m.wake) return parse({ kind: 'heard', text: m.rest }) ? { send: m.rest } : null;
    return parse({ kind: 'heard', text: phrase })?.start !== undefined ? { note: NEED_NAME } : null;
  }

  return { CHOICES, MAX_AHEAD_MS, DEFAULT_MINUTES, NEED_NAME, create, label, started, ended, listenArgs, parse, heardAlways };
});
