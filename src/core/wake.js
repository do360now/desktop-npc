// Listen modes and the wake word (S15). Pure logic, no Electron: main.js runs every
// recognised phrase through filter() before it goes to the overlay as 'heard'.
// Loads with require() and with a <script> tag.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcWake = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // off: the microphone is off. ptt: the hotkey listens for one phrase.
  // wake: always on, but only phrases that start with "Ai-01". always: every phrase.
  const MODES = Object.freeze(['off', 'ptt', 'wake', 'always']);
  const ON_MODES = Object.freeze(['ptt', 'wake', 'always']);
  const DEFAULT_ON = 'ptt'; // what switching Listen on picks the first time
  const FOLLOW_UP_MS = 10000; // after an answer, this long without the wake word
  const PTT_MS = 8000; // push to talk: the longest it waits for a phrase

  // The wake word as Windows' recogniser tends to write it, as token sequences after
  // normalize(): digits and number words become '0' and '1', "a i" becomes "ai".
  // Add new mishearings here (and a test).
  const WAKE = Object.freeze([
    ['ai', '0', '1'], ['ai', '1'],
    ['a', '0', '1'], ['a', '1'],
    ['ay', '0', '1'], ['ay', '1'],
    ['eye', '0', '1'], ['eye', '1'],
    ['hey', 'ai', '0', '1'], ['hey', 'ai', '1'], ['hey', 'ai'],
  ]);
  const NUMBER = { zero: '0', oh: '0', o: '0', one: '1', '0': '0', '1': '1', '01': ['0', '1'] };
  // Parts a hyphenated word may be split into ("ai-01", "a-one"); "one-off" stays whole.
  const PARTS = new Set(['ai', 'a', 'i', 'ay', 'eye', 'hey', ...Object.keys(NUMBER)]);

  const clean = (word) => String(word).toLowerCase().replace(/[^\p{L}\p{N}-]/gu, '').replace(/^-+|-+$/g, '');

  // text -> [{ token, word }]: lowercase tokens, each with the index of its word in
  // text.split(/\s+/), so the rest of the phrase can be cut from the original.
  function normalize(text) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    const out = [];
    words.forEach((raw, word) => {
      const w = clean(raw.replace(/\./g, '')); // "A.I." -> "ai"
      if (!w) return;
      const parts = w.split('-');
      const pieces = parts.length > 1 && parts.every((p) => PARTS.has(p)) ? parts : [w];
      for (const p of pieces) {
        const n = NUMBER[p];
        const tokens = n === undefined ? [p] : [].concat(n);
        for (const token of tokens) out.push({ token, word });
      }
    });
    // "a i" (spelled out) -> "ai"
    for (let i = 0; i < out.length - 1; i++) {
      if (out[i].token === 'a' && out[i + 1].token === 'i') out.splice(i, 2, { token: 'ai', word: out[i + 1].word });
    }
    return out;
  }

  // Does text start with the wake word? { wake: true, rest } with the rest of the
  // phrase as said (leading punctuation dropped), or { wake: false }.
  function match(text) {
    const tokens = normalize(text);
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    // longest pattern first, so "ai zero one" isn't cut at "ai"
    const patterns = [...WAKE].sort((a, b) => b.length - a.length);
    for (const p of patterns) {
      if (tokens.length < p.length || !p.every((t, i) => tokens[i].token === t)) continue;
      const lastWord = tokens[p.length - 1].word;
      // the match must end at a word boundary: every token of its last word used
      if (tokens[p.length] && tokens[p.length].word === lastWord) continue;
      const rest = words.slice(lastWord + 1).join(' ').replace(/^[\s,.;:!?-]+/, '').trim();
      return { wake: true, rest };
    }
    return { wake: false };
  }

  const wordCount = (text) => String(text || '').trim().split(/\s+/).filter(Boolean).length;

  // A recognised phrase in a listen mode -> what to do with it:
  //   { send: text }   pass it to the model
  //   { wake: true }   only the wake word: answer with a cue and open the follow-up window
  //   { drop: reason } ignore it
  // followUntil: ms timestamp until which wake mode takes phrases without the wake word.
  function filter(text, { mode, now = 0, followUntil = 0 } = {}) {
    const phrase = String(text || '').trim();
    if (!phrase) return { drop: 'empty' };
    if (mode === 'ptt') return { send: phrase }; // the user pressed the hotkey: one word is fine
    if (mode === 'always') return wordCount(phrase) >= 2 ? { send: phrase } : { drop: 'short' };
    if (mode !== 'wake') return { drop: 'off' };
    const m = match(phrase);
    if (m.wake) return m.rest ? { send: m.rest } : { wake: true };
    if (now < followUntil) return wordCount(phrase) >= 2 ? { send: phrase } : { drop: 'short' };
    return { drop: 'no-wake' };
  }

  // The follow-up window: open from the end of an answer for FOLLOW_UP_MS.
  const followUp = (now, ms = FOLLOW_UP_MS) => now + ms;

  const normalizeMode = (m, fallback = 'off') => (MODES.includes(m) ? m : fallback);
  const normalizeOnMode = (m) => (ON_MODES.includes(m) ? m : DEFAULT_ON);

  return {
    MODES, ON_MODES, DEFAULT_ON, FOLLOW_UP_MS, PTT_MS, WAKE,
    normalize, match, filter, followUp, normalizeMode, normalizeOnMode,
  };
});
