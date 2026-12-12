// Every model reply goes through here before it is remembered or acted on.
// Models wrap JSON in all sorts of things (reasoning tags, code fences, chatter)
// and fill it with all sorts of things (unknown actions, text where a number
// should be, fifty moves in a row). extractJson() finds the object; validateReply()
// bounds it. Pure logic with no dependencies, so it runs in Node, in the renderer
// and under `npm test`.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Reply = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const LIMITS = Object.freeze({ maxActions: 8, maxSayChars: 600, minNext: 15, maxNext: 180, defaultNext: 45, maxRememberChars: 140 });
  const ACTION_TYPES = Object.freeze(['move', 'jump', 'wave', 'spin', 'leave']);
  // How Ai-01 feels, shown in its lens (S16). Most replies are neutral.
  const MOODS = Object.freeze(['neutral', 'happy', 'curious', 'sleepy', 'surprised', 'concerned']);
  const USER_TURNS = ['typed', 'heard'];

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // The parsed object from a model's raw text, or null.
  function extractJson(raw) {
    const text = String(raw == null ? '' : raw).replace(/<think>[\s\S]*?<\/think>/g, '');
    const start = text.indexOf('{'), end = text.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    try {
      const parsed = JSON.parse(text.slice(start, end + 1));
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  // Cut text to at most max characters: at the end of the last whole sentence if
  // that keeps at least half of it, otherwise at the last whole word.
  function shorten(text, max) {
    if (text.length <= max) return text;
    const head = text.slice(0, max + 1); // one extra, to see whether a boundary falls exactly at the limit
    let cut = -1;
    const sentence = /[.!?…]["')\]]*(?=\s)/g;
    for (let m; (m = sentence.exec(head));) cut = m.index + m[0].length;
    if (cut < max / 2) cut = head.search(/\s\S*$/);
    if (cut <= 0) {
      cut = max;
      const last = text.charCodeAt(cut - 1);
      if (last >= 0xd800 && last <= 0xdbff) cut--; // don't split a surrogate pair
    }
    return text.slice(0, cut).trimEnd();
  }

  // obj: what extractJson() returned. kind: the event being answered
  // ('typed' | 'heard' | 'tick' | 'back'). Returns { ok: true, say, actions, next, mood,
  // remember, fixes }
  // or { ok: false, reason }. fixes lists what had to be repaired.
  function validateReply(obj, { kind } = {}) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, reason: 'the reply is not an object' };
    if (typeof obj.say !== 'string') return { ok: false, reason: 'say is missing or not a string' };
    // A long list of bad actions must not create an unbounded log or echo model text.
    const fixes = new Set();

    let say = obj.say.trim();
    if (say.length > LIMITS.maxSayChars) {
      fixes.add('shortened speech');
      say = shorten(say, LIMITS.maxSayChars);
    }

    const actions = [];
    const given = Array.isArray(obj.actions) ? obj.actions : [];
    if (given !== obj.actions) fixes.add('defaulted actions');
    for (const a of given) {
      if (actions.length === LIMITS.maxActions) {
        fixes.add('limited actions');
        break;
      }
      if (!a || typeof a !== 'object' || !ACTION_TYPES.includes(a.type)) {
        fixes.add('dropped invalid action');
        continue;
      }
      let action = { type: a.type, x: 0, depth: 0 };
      if (a.type === 'move') {
        if (!Number.isFinite(a.x) || !Number.isFinite(a.depth)) {
          fixes.add('dropped invalid move');
          continue;
        }
        action = { type: 'move', x: clamp(a.x, 0, 1), depth: clamp(a.depth, 0, 1) };
        if (action.x !== a.x || action.depth !== a.depth) fixes.add('clamped move');
      } else if (a.type === 'leave' && !USER_TURNS.includes(kind)) {
        fixes.add('dropped unsolicited leave');
        continue;
      }
      actions.push(action);
    }

    let next = LIMITS.defaultNext;
    if (Number.isFinite(obj.next_check_seconds)) {
      next = clamp(obj.next_check_seconds, LIMITS.minNext, LIMITS.maxNext);
      if (next !== obj.next_check_seconds) fixes.add('clamped next');
    } else {
      fixes.add('defaulted next');
    }

    // A missing mood is just neutral (older replies have none); an unknown one is repaired.
    let mood = 'neutral';
    if (MOODS.includes(obj.mood)) mood = obj.mood;
    else if (obj.mood !== undefined) fixes.add('defaulted mood');

    // A note to keep about the user (S17). Missing is just "" (older replies have none).
    // Only something the user said may create one: never a tick, a welcome back or a
    // hub message.
    let remember = '';
    if (typeof obj.remember === 'string') remember = obj.remember.replace(/\s+/g, ' ').trim();
    else if (obj.remember !== undefined) fixes.add('defaulted remember');
    if (remember && !USER_TURNS.includes(kind)) {
      fixes.add('dropped remember');
      remember = '';
    }
    if (remember.length > LIMITS.maxRememberChars) {
      fixes.add('shortened remember');
      remember = shorten(remember, LIMITS.maxRememberChars);
    }

    return { ok: true, say, actions, next, mood, remember, fixes: [...fixes] };
  }

  // Raw model text to a validated reply ({ say, actions, next, mood, remember, fixes }),
  // or null when there is nothing usable in it.
  function parseReply(raw, opts) {
    const result = validateReply(extractJson(raw), opts);
    if (!result.ok) return null;
    const { say, actions, next, mood, remember, fixes } = result;
    return { say, actions, next, mood, remember, fixes };
  }

  return { LIMITS, ACTION_TYPES, MOODS, extractJson, validateReply, parseReply };
});
