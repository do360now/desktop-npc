// When a hub message is worth telling the user about (S21), and how often. Pure logic,
// no timers and no dependency: src/hub.js feeds it messages, main.js asks it what is due.
// Loads with require() and with a <script> tag.
//
// Hub text is untrusted (other agents wrote it). This module only reads it to decide
// whether to notify; what reaches the model is cut and fenced by src/brain.js.
//
// Notify when a message in a watched, unmuted room:
// - names the user or Ai-01: in `to` (the hub's recipient list), as @name, or as a word;
// - is a reply to a message the user or Ai-01 wrote;
// - is a question (kind 'ask') addressed to everyone;
// - is a roadmap handoff ("Handoff ..." or names a session S21), when handoffs is on;
// - or anything at all, in a room set to 'everything'.
// Never for the user's own messages, or Ai-01's.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcHubPolicy = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const WINDOW_MS = 10 * 60 * 1000; // at most one notification per room per 10 minutes
  const MAX_HELD = 20; // per room: older held messages are counted, not kept
  const MAX_AUTHORS = 500; // message id -> author, to recognise replies

  const lower = (s) => String(s == null ? '' : s).trim().toLowerCase();
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // 'cmc@web' -> 'cmc'; 'guest-ai-01@guest' -> 'guest-ai-01'
  const localPart = (addr) => lower(addr).split('@')[0];

  // cfg.me: names or addresses that mean the user ('cmc', 'cmc@web');
  // cfg.self: Ai-01's names or addresses ('Ai-01', 'guest-ai-01@guest').
  // Returns the lowercased identities, each with its local part.
  function identities(list) {
    const out = new Set();
    for (const item of Array.isArray(list) ? list : String(list || '').split(',')) {
      const s = lower(item);
      if (!s) continue;
      out.add(s);
      out.add(localPart(s));
    }
    return [...out].filter(Boolean);
  }

  // Does addr belong to one of ids? An address matches by full address or local part;
  // a bare name also matches a guest address made from it ('ai-01' ~ 'guest-ai-01@guest').
  function isAddr(addr, ids) {
    const a = lower(addr), local = localPart(addr);
    return ids.some((id) => id === a || id === local || `guest-${id}` === local);
  }

  // Is one of ids named in text, as @name or as a whole word?
  function names(text, ids) {
    const t = String(text || '');
    return ids.some((id) => id.length >= 2 && new RegExp(`(^|[^\\w-])@?${escape(id)}(?![\\w-])`, 'i').test(t));
  }

  const HANDOFF = /^\s*(?:#+\s*|\*\*)?handoff\b/i;
  const SESSION = /\bS\d\d[a-z]?\b/;
  const isHandoff = (text) => HANDOFF.test(String(text || '')) || SESSION.test(String(text || ''));

  // A room's settings: { mute, everything }; rooms not in cfg.rooms are not watched.
  const roomCfg = (cfg, room) => (cfg.rooms && Object.prototype.hasOwnProperty.call(cfg.rooms, room) ? cfg.rooms[room] || {} : null);

  // Why msg deserves a notification: 'mention' | 'reply' | 'question' | 'handoff' |
  // 'everything', or null. authorOf(id): who wrote message id, if known.
  // cfg: { me, self, handoffs, rooms: { [room]: { mute, everything } } }
  function reason(msg, cfg, authorOf = () => null) {
    if (!msg || typeof msg.text !== 'string' || typeof msg.room !== 'string') return null;
    const room = roomCfg(cfg, msg.room);
    if (!room || room.mute) return null;
    const me = identities(cfg.me), self = identities(cfg.self);
    const us = [...me, ...self];
    if (isAddr(msg.from, us)) return null; // the user's own words, or Ai-01's
    const to = Array.isArray(msg.to) ? msg.to : [];
    if (to.some((a) => isAddr(a, us)) || names(msg.text, us)) return 'mention';
    const parent = msg.reply_to ? authorOf(msg.reply_to) : null;
    if (parent && isAddr(parent, us)) return 'reply';
    if (msg.kind === 'ask' && !to.length) return 'question';
    if (cfg.handoffs && isHandoff(msg.text)) return 'handoff';
    if (room.everything) return 'everything';
    return null;
  }

  // Remembers who wrote recent messages, so a reply can be traced to its parent.
  function createAuthors(max = MAX_AUTHORS) {
    const map = new Map();
    return {
      add(id, from) {
        if (!id) return;
        map.delete(id);
        map.set(id, from);
        if (map.size > max) map.delete(map.keys().next().value);
      },
      get: (id) => map.get(id) || null,
      get size() { return map.size; },
    };
  }

  // Rank of a reason, for which held message to show when several wait in one room.
  const RANK = { mention: 4, reply: 3, question: 2, handoff: 1, everything: 0 };

  // The gate: holds what deserves telling until it may be told.
  // push(item): item = { room, reason, ...anything } (the message to tell about).
  // due(now, { blocked }): the notifications to deliver now, one per room at most,
  //   each { room, count, item } where item is the most important held message (the
  //   latest of those); nothing while blocked (away, full screen) and nothing for a room
  //   told less than windowMs ago. The limit holds for mentions too, so a busy room can't
  //   nag. Held messages wait and are batched ("3 new messages"); they aren't lost.
  // mute(room): drops what that room holds.
  function createGate({ windowMs = WINDOW_MS, maxHeld = MAX_HELD } = {}) {
    const rooms = new Map(); // room -> { lastAt, held: [item], count }

    const slot = (room) => {
      if (!rooms.has(room)) rooms.set(room, { lastAt: -Infinity, held: [], count: 0 });
      return rooms.get(room);
    };

    function push(item) {
      if (!item || typeof item.room !== 'string') return;
      const s = slot(item.room);
      s.held.push(item);
      s.count++;
      if (s.held.length > maxHeld) s.held.shift();
    }

    function due(now, { blocked = false } = {}) {
      if (blocked) return [];
      const out = [];
      for (const [room, s] of rooms) {
        if (!s.count || now - s.lastAt < windowMs) continue;
        let best = s.held[0];
        for (const it of s.held) if ((RANK[it.reason] || 0) >= (RANK[best.reason] || 0)) best = it;
        out.push({ room, count: s.count, item: best });
        s.lastAt = now;
        s.held = [];
        s.count = 0;
      }
      return out;
    }

    // When the next held notification could go out (ms), or null when nothing is held.
    function nextAt() {
      let at = null;
      for (const s of rooms.values()) if (s.count) at = at === null ? s.lastAt + windowMs : Math.min(at, s.lastAt + windowMs);
      return at;
    }

    function mute(room) {
      const s = rooms.get(room);
      if (s) { s.held = []; s.count = 0; }
    }

    // Quiet mode starts (S27): what every room holds goes. Those messages are in the away
    // list already; when each room may next be told stays as it was.
    function clear() {
      for (const s of rooms.values()) { s.held = []; s.count = 0; }
    }

    const held = () => [...rooms.values()].reduce((n, s) => n + s.count, 0);
    return { push, due, nextAt, mute, clear, held };
  }

  return { WINDOW_MS, MAX_HELD, reason, isHandoff, identities, isAddr, names, createAuthors, createGate };
});
