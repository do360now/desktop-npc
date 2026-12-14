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
    let listed = 0; // notices listed because of quiet since it started: the Wake up line's count (#7685)

    if (saved && typeof saved === 'object' && saved.on === true) {
      if (saved.until === null) on = true;
      else if (Number.isFinite(saved.until) && saved.until > now() && saved.until <= now() + MAX_AHEAD_MS) {
        on = true;
        until = saved.until;
      }
      if (on && Number.isInteger(saved.listed) && saved.listed > 0) listed = saved.listed;
    }

    // minutes: one of CHOICES. False for anything else, and nothing changes.
    function start(minutes) {
      if (!CHOICES.includes(minutes)) return false;
      if (!on) listed = 0; // a new quiet; changing the length keeps the count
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
    const data = () => ({ on, until, listed }); // quiet.json
    const nextAt = () => (on ? until : null); // when main's timer should call check()
    // A notice went to the list because of quiet. The count stays after quiet ends, for
    // the Wake up line, until the next start.
    const list = () => { if (on) listed++; };
    return { start, stop, check, state, data, nextAt, list, listed: () => listed };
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
  // listed: notices that went to the list while quiet. A count, never a room or a text.
  function ended(why, listed) {
    if (why !== 'woken') return '';
    const n = Number.isFinite(listed) && listed > 0 ? Math.floor(listed) : 0;
    if (!n) return 'Quiet time is over.';
    return `Quiet time is over. ${n === 1 ? '1 notice is' : `${n} notices are`} in my tray list.`;
  }

  // What the listen filter (wake.js) is given while quiet: "Always" counts as "Wake
  // word", and there is no follow-up window, so a call's talk is not taken as turns.
  function listenArgs(mode, quiet, followUntil) {
    if (!quiet) return { mode, followUntil };
    return { mode: mode === 'always' ? 'wake' : mode, followUntil: 0 };
  }

  return { CHOICES, MAX_AHEAD_MS, create, label, started, ended, listenArgs };
});
