// "While I was away" (S24): per watched room, who last addressed the user and which
// notices are still new since the user last opened or answered that room. It outlives
// the bubble and a restart (away.json). It never holds message text: only the room, the
// sender, the time, why it counted, and sequence numbers.
//
// What is new is kept as sequence numbers, not as a count, so that "the user has seen
// everything up to seq N" can be said twice, or late, without taking off a message that
// arrived after N.
// Loads with a <script> tag and with require().
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcAwayList = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MAX_ROOMS = 50; // rows kept; the room heard from longest ago goes first
  const MAX_UNREAD = 100; // new notices remembered per room; older ones become "+"
  const REASONS = ['mention', 'reply', 'question', 'handoff', 'everything'];
  const short = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
  const isSeq = (n) => Number.isFinite(n) && n >= 0;

  // One row, checked: from a message, or from the file. null when it isn't one.
  function cleanRow(r) {
    if (!r || typeof r !== 'object') return null;
    const seq = Number(r.seq);
    if (!isSeq(seq)) return null;
    const at = Date.parse(r.at);
    const unread = Array.isArray(r.unread)
      ? [...new Set(r.unread.map(Number).filter((n) => isSeq(n) && n <= seq))].sort((a, b) => a - b).slice(-MAX_UNREAD)
      : [];
    return {
      from: short(r.from, 80),
      at: Number.isFinite(at) ? new Date(at).toISOString() : '',
      seq,
      reason: REASONS.includes(r.reason) ? r.reason : 'mention',
      unread, // seqs of the notices still new, oldest first
      more: Boolean(r.more) && unread.length > 0, // older new ones fell off the cap
    };
  }

  // savedData: what data() returned earlier (read back from away.json), or anything at all.
  function create(savedData) {
    const rooms = new Map(); // room -> row
    const saved = savedData && typeof savedData === 'object' && savedData.rooms && typeof savedData.rooms === 'object' && !Array.isArray(savedData.rooms) ? savedData.rooms : {};
    for (const [room, r] of Object.entries(saved)) {
      const row = cleanRow(r);
      if (row && short(room, 120) === room && room) rooms.set(room, row);
    }

    // item: { room, from, at (the message's created_at), seq, reason }. True when the
    // list changed. A seq at or below the latest one recorded for the room was taken in
    // already (the hub replays after a crash or a reconnect): ignored.
    function add(item) {
      if (!item || typeof item.room !== 'string' || !item.room || short(item.room, 120) !== item.room) return false;
      const next = cleanRow(item);
      if (!next) return false;
      const row = rooms.get(item.room);
      if (row && next.seq <= row.seq) return false;
      next.unread = [...(row ? row.unread : []), next.seq];
      next.more = Boolean(row && row.more);
      if (next.unread.length > MAX_UNREAD) { next.unread = next.unread.slice(-MAX_UNREAD); next.more = true; }
      rooms.delete(item.room); // re-inserted last: the newest room is the last key
      rooms.set(item.room, next);
      while (rooms.size > MAX_ROOMS) rooms.delete(rooms.keys().next().value);
      return true;
    }

    // The latest seq the list has for the room now, or null: what the user is looking at
    // when they click Open room or are offered their reply. Hand it back to opened().
    function seen(room) {
      const row = rooms.get(room);
      return row ? row.seq : null;
    }

    // The user has seen the room up to upToSeq (from seen(), taken at the click or at the
    // offer): those notices are no longer new. Anything that arrived after it stays.
    // Saying it twice, or late, changes nothing more. null: nothing was listed then, so
    // nothing is taken off. Left out: everything is. True when the list changed.
    // The row stays, with the latest sender, until the next message or a drop.
    function opened(room, upToSeq) {
      const row = rooms.get(room);
      if (!row || !row.unread.length) return false;
      const upTo = upToSeq === undefined ? Infinity : upToSeq === null ? -1 : Number(upToSeq);
      const left = row.unread.filter((n) => n > upTo);
      if (left.length === row.unread.length) return false;
      row.unread = left;
      // what fell off the cap is older than everything kept, so it has been seen too
      row.more = false;
      return true;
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

    // { room, from, at, seq, reason, count, more }: rooms with something new first, then
    // the most recent message first. count is exact unless more is set (then "at least").
    function rows() {
      return [...rooms.entries()].map(([room, r]) => ({ room, from: r.from, at: r.at, seq: r.seq, reason: r.reason, count: r.unread.length, more: r.more }))
        .sort((a, b) => (b.count > 0) - (a.count > 0) || b.seq - a.seq);
    }

    const total = () => [...rooms.values()].reduce((n, r) => n + r.unread.length, 0);
    const more = () => [...rooms.values()].some((r) => r.more); // some room has more than it remembers
    // "3", or "103+" when some room has more than it remembers
    const totalText = () => `${total()}${more() ? '+' : ''}`;
    const data = () => ({ rooms: Object.fromEntries([...rooms.entries()].map(([room, r]) => [room, { ...r, unread: [...r.unread] }])) });

    return { add, seen, opened, drop, prune, rows, total, more, totalText, data };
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

  // The tray row: "ai-01-roadmap: fable, 14:05, and 2 more" · "...: fable, 14:05 (opened)"
  // row: one of rows().
  function label(row, now = new Date()) {
    const parts = [who(row.from), when(row.at, now)].filter(Boolean).join(', ');
    if (!row.count) return `${row.room}: ${parts} (opened)`;
    const more = row.count - 1;
    return `${row.room}: ${parts}${more > 0 || row.more ? `, and ${more}${row.more ? '+' : ''} more` : ''}`;
  }

  // The one way a room gets opened, from the envelope's chip or from the tray: open(url)
  // is awaited, and the room counts as opened only when that worked, and only up to what
  // the list held at the click. Resolves true or false; never throws.
  async function openRoom(list, room, url, open) {
    if (!url) return false;
    const atClick = list.seen(room); // a message that arrives while the browser starts stays new
    try {
      await open(url);
    } catch {
      return false;
    }
    list.opened(room, atClick);
    return true;
  }

  // ---- catch-up and the return line (S25) ----

  // Where a hub message goes. reason: why it deserves telling (hubpolicy), or null.
  // catchUp: it happened while Ai-01 was not connected. old: older than the hub's limit.
  //   'drop': nowhere. 'list': the away list only, silently, whatever its age.
  //   'tell': the away list and the gate, as a live notice.
  // A live message that claims to be old (a skewed clock) is dropped, so yesterday can't
  // be spoken as news. quiet: quiet mode is on (S27): what would be told is listed.
  function route({ reason, catchUp, old, quiet = false }) {
    if (!reason) return 'drop';
    if (catchUp) return 'list';
    if (old) return 'drop';
    return quiet ? 'list' : 'tell';
  }

  const RETURN_WINDOW_MS = 90 * 1000;

  // Say the one line about what arrived while the user was away? Asked when a replay has
  // just finished and when the user has just come back.
  //   sinceReturn: ms since the user last came back from being away, or null (they never
  //     did, or the line for that return was said already). On waking, presence returns a
  //     few seconds before the hub connection does, hence a window and not an instant.
  //   caught: catch-up notices listed so far; told: that number when the line was last said.
  //   blocked: away, a full-screen app, or no overlay (what holds live notices too).
  //   liveDue: a live notice is being told now; the user must not hear about the room twice.
  function returnLine({ sinceReturn, caught, told, blocked, liveDue, windowMs = RETURN_WINDOW_MS }) {
    if (sinceReturn == null || sinceReturn < 0 || sinceReturn > windowMs) return false;
    if (blocked || liveDue) return false;
    return caught > told;
  }

  // One step of the bookkeeping around returnLine, asked at the same two moments.
  //   state: { returnedAt (ms or null), caught, told }
  //   now (ms); away: the user is away now; blocked, liveDue: as for returnLine.
  // Gives { say, returnedAt, told }: say is how many notices the line is about (0: no
  // line), the rest is the state to keep. The line is never queued: catch-up that isn't
  // spoken of now is spoken of later only if the user is away now (their return says it).
  // Otherwise the tray count is the signal: a reconnect while they sat at the desk, a
  // full-screen app, a return too long ago.
  function returnStep(state, { now, away, blocked, liveDue, windowMs = RETURN_WINDOW_MS }) {
    const { returnedAt, caught, told } = state;
    const sinceReturn = returnedAt == null ? null : now - returnedAt;
    if (returnLine({ sinceReturn, caught, told, blocked: blocked || away, liveDue, windowMs })) {
      return { say: caught - told, returnedAt: null, told: caught }; // once per return
    }
    return {
      say: 0,
      returnedAt: liveDue ? null : returnedAt, // told live instead: this return has had its word
      told: away ? told : caught,
    };
  }

  // The line itself, from the harness: a count and a room name, never message text.
  function returnText(n, room) {
    return n === 1 ? `1 notice while you were away, in ${room}.` : `${n} notices while you were away, the latest in ${room}.`;
  }

  return { MAX_ROOMS, MAX_UNREAD, RETURN_WINDOW_MS, create, who, when, label, openRoom, route, returnLine, returnStep, returnText };
});
