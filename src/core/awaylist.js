// "While I was away" (S24): per watched room, who last addressed the user and how many
// notices arrived since the user last opened that room. It outlives the bubble and a
// restart (away.json). It never holds message text: only the room, the sender, the
// time, the sequence number and why it counted.
// Loads with a <script> tag and with require().
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcAwayList = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MAX_ROOMS = 50; // rows kept; the room heard from longest ago goes first
  const MAX_COUNT = 99; // counted exactly up to here, then shown as "99+"
  const REASONS = ['mention', 'reply', 'question', 'handoff', 'everything'];
  const short = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

  // One row, checked: from a message, or from the file. null when it isn't one.
  function cleanRow(r) {
    if (!r || typeof r !== 'object') return null;
    const seq = Number(r.seq);
    if (!Number.isFinite(seq) || seq < 0) return null;
    const at = Date.parse(r.at);
    return {
      from: short(r.from, 80),
      at: Number.isFinite(at) ? new Date(at).toISOString() : '',
      seq,
      reason: REASONS.includes(r.reason) ? r.reason : 'mention',
      count: Math.max(0, Math.min(MAX_COUNT + 1, Math.floor(Number(r.count)) || 0)),
    };
  }

  // savedData: what data() returned earlier (read back from away.json), or anything at all.
  function create(savedData) {
    const rooms = new Map(); // room -> { from, at, seq, reason, count }
    const saved = savedData && typeof savedData === 'object' && savedData.rooms && typeof savedData.rooms === 'object' && !Array.isArray(savedData.rooms) ? savedData.rooms : {};
    for (const [room, r] of Object.entries(saved)) {
      const row = cleanRow(r);
      if (row && short(room, 120) === room && room) rooms.set(room, row);
    }

    // item: { room, from, at (the message's created_at), seq, reason }. True when the
    // list changed. A seq at or below the latest one recorded for the room was counted
    // already (the hub replays after a crash or a reconnect): ignored.
    function add(item) {
      if (!item || typeof item.room !== 'string' || !item.room || short(item.room, 120) !== item.room) return false;
      const next = cleanRow({ ...item, count: 1 });
      if (!next) return false;
      const row = rooms.get(item.room);
      if (row && next.seq <= row.seq) return false;
      next.count = Math.min(MAX_COUNT + 1, (row ? row.count : 0) + 1);
      rooms.delete(item.room); // re-inserted last: the newest room is the last key
      rooms.set(item.room, next);
      while (rooms.size > MAX_ROOMS) rooms.delete(rooms.keys().next().value);
      return true;
    }

    // The user opened the room: nothing is new there any more. The row stays, with the
    // latest sender, until the next message or until the room is dropped.
    // seenThen: what seen(room) returned when the user asked for the room or was offered
    // their reply to it. What arrived after that (while the browser started, or during
    // the 30 seconds a reply waits for its yes) is still new: only what was there then is
    // taken off. null: there was no row then, so nothing is taken off. Left out:
    // everything is.
    function opened(room, seenThen) {
      const row = rooms.get(room);
      if (!row || !row.count) return false;
      const then = seenThen === null ? { seq: -1, count: 0 } : seenThen;
      const stillNew = then && row.seq > then.seq ? Math.max(0, row.count - then.count) : 0;
      if (stillNew === row.count) return false;
      row.count = stillNew;
      return true;
    }

    // The row as it is now, to hand back to opened() once the room has been shown.
    function seen(room) {
      const row = rooms.get(room);
      return row ? { seq: row.seq, count: row.count } : null;
    }

    // The room is muted or no longer watched.
    const drop = (room) => rooms.delete(room);

    // Rooms that aren't in `keep` any more (a list of room names) are dropped.
    function prune(keep) {
      const set = new Set(keep);
      let changed = false;
      for (const room of [...rooms.keys()]) if (!set.has(room)) { rooms.delete(room); changed = true; }
      return changed;
    }

    // Rooms with something new first, then the most recent message first.
    function rows() {
      return [...rooms.entries()].map(([room, r]) => ({ room, ...r }))
        .sort((a, b) => (b.count > 0) - (a.count > 0) || b.seq - a.seq);
    }

    const total = () => [...rooms.values()].reduce((n, r) => n + r.count, 0);
    const data = () => ({ rooms: Object.fromEntries([...rooms.entries()].map(([room, r]) => [room, { ...r }])) });

    return { add, opened, seen, drop, prune, rows, total, data };
  }

  // 'guest-fable@guest' -> 'fable'
  const who = (from) => String(from || '').split('@')[0].replace(/^guest-/, '') || 'someone';

  // "14:05" today, "12 Dec" on another day (local time), '' when unknown.
  function when(at, now = new Date()) {
    const d = new Date(at);
    if (!at || Number.isNaN(d.getTime())) return '';
    const two = (n) => String(n).padStart(2, '0');
    const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
    if (sameDay) return `${two(d.getHours())}:${two(d.getMinutes())}`;
    return `${d.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]}`;
  }

  // How many notices, for the tray: exact up to the cap, then "99+".
  const countText = (n) => (n > MAX_COUNT ? `${MAX_COUNT}+` : String(n));
  const moreText = (count) => (count > MAX_COUNT ? `${MAX_COUNT}+` : String(count - 1));

  // The tray row: "ai-01-roadmap: fable, 14:05, and 2 more" · "...: fable, 14:05 (opened)"
  function label(row, now = new Date()) {
    const parts = [who(row.from), when(row.at, now)].filter(Boolean).join(', ');
    if (!row.count) return `${row.room}: ${parts} (opened)`;
    return `${row.room}: ${parts}${row.count > 1 ? `, and ${moreText(row.count)} more` : ''}`;
  }

  // The one way a room gets opened, from the envelope's chip or from the tray: open(url)
  // is awaited, and the room counts as opened only when that worked. Resolves true or
  // false; never throws.
  async function openRoom(list, room, url, open) {
    if (!url) return false;
    const atClick = list.seen(room); // a message that arrives while the browser starts stays new (null: no row yet)
    try {
      await open(url);
    } catch {
      return false;
    }
    list.opened(room, atClick);
    return true;
  }

  return { MAX_ROOMS, MAX_COUNT, create, who, when, countText, label, openRoom };
});
