// Ai-01 as a courier between hub rooms and the user (S22). Pure logic, no Electron, no
// timers: main.js asks it what a room's web address is, what a /reply means, and whether a
// post has been confirmed. Loads with require() and with a <script> tag.
//
// The promises it keeps:
// - Open room only ever opens the configured hub address plus /c/<room>, for a watched
//   room: never a URL from a message or a reply.
// - Nothing is posted without the user's yes: an offer waits up to 30 s for a click on
//   Post, or a "yes" typed or said, and is gone after that (or when another replaces it).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcCourier = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const CONFIRM_MS = 30 * 1000;
  const MAX_CHARS = 1000; // what the user writes; "cmc (via Ai-01): " comes on top

  // A watched room's name as configured, matched without case or a leading # or @; null if
  // it isn't one of rooms.
  function findRoom(name, rooms) {
    const want = String(name || '').trim().replace(/^[#@]/, '').toLowerCase();
    if (!want) return null;
    return (rooms || []).find((r) => String(r).toLowerCase() === want) || null;
  }

  // The hub's web page for a room: http(s)://host[:port]/c/<room>, built only from the hub
  // address in settings. The hub's web UI routes rooms at /c/<code> (checked 2026-12-12).
  // null when the address isn't an http(s) or ws(s) one, or the room isn't watched.
  function roomUrl(address, room, rooms) {
    const s = String(address || '').trim().replace(/\/+$/, '').replace(/\/ws$/i, '');
    const m = /^(https?|wss?):\/\/([^/\s?#]+)$/i.exec(s);
    if (!m) return null;
    const name = findRoom(room, rooms);
    if (!name) return null;
    const scheme = m[1].toLowerCase().replace(/^ws/, 'http');
    return `${scheme}://${m[2]}/c/${encodeURIComponent(name)}`;
  }

  // What the user typed: "/reply <text>", "/reply <room> <text>" or "@<room> <text>" (what the
  // Reply chip fills in). rooms: the watched rooms; last: the room of the latest notice.
  // Returns null for an ordinary message (an @ that names no watched room is just text),
  // { error } when it can't be answered, or { room, text }.
  function parseTyped(typed, rooms, last) {
    const t = String(typed || '').trim();
    let m = /^\/reply(?:\s+([\s\S]*))?$/i.exec(t);
    if (m) {
      const rest = (m[1] || '').trim();
      const [first, ...words] = rest.split(/\s+/);
      const named = words.length ? findRoom(first, rooms) : null;
      const room = named || findRoom(last, rooms);
      const text = named ? rest.slice(first.length).trim() : rest;
      if (!text) return { error: 'Write the answer after /reply, for example: /reply thanks, I will test it tonight' };
      if (text.length > MAX_CHARS) return { error: `That is ${text.length} characters; a reply can have at most ${MAX_CHARS}.` };
      if (!room) return { error: (rooms || []).length ? 'Which room? For example: /reply ' + rooms[0] + ' thanks' : 'Ai-01 is not watching any hub room. Choose some in Hub settings.' };
      return { room, text };
    }
    m = /^@(\S+)\s+([\s\S]*\S)/.exec(t);
    if (m) {
      const room = findRoom(m[1], rooms);
      if (room && m[2].trim().length > MAX_CHARS) return { error: `That is ${m[2].trim().length} characters; a reply can have at most ${MAX_CHARS}.` };
      if (room) return { room, text: m[2].trim() };
    }
    return null;
  }

  // The text as it goes to the room, so everyone there knows who is speaking.
  // me: the user's name from Hub settings ("cmc", or "cmc, cmc@web"): its first name, local part.
  function format(me, text) {
    const first = String(Array.isArray(me) ? me[0] || '' : me || '').split(',')[0].trim().split('@')[0];
    const who = first.replace(/[^\w .-]/g, '').trim() || 'The user';
    return `${who} (via Ai-01): ${String(text).replace(/\s+/g, ' ').trim()}`;
  }

  // "yes" (or "post it", "go ahead"...) typed or said to a showing offer. Since E1 "send" and
  // "send it" are not among them: they belong to an email draft (isSendWord).
  const YES = /^(?:yes|yeah|yep|yup|sure|ok|okay|post|post it|do it|go ahead|confirm)(?:,? please)?[.!]*$/i;
  const NO = /^(?:no|nope|cancel|don't|do not|stop|never mind|nevermind|don't post( it)?|don't send( it)?)[.!]*$/i;
  const isYes = (text) => YES.test(String(text || '').trim());
  const isNo = (text) => NO.test(String(text || '').trim());
  // "send it", "send the email": an email's word (E1). Said to a post offer it posts nothing:
  // the overlay answers with SEND_HINT and the offer stays.
  const SEND = /^(?:send|send it|send the email|send the mail)(?:,? please)?[.!]*$/i;
  const isSendWord = (text) => SEND.test(String(text || '').trim());
  const SEND_HINT = "Say 'post it' to post that.";

  // One offer at a time. propose() replaces any earlier one; take() hands it over once, if
  // it is the one asked about and still fresh; anything else gives null.
  // keep: what an offer holds (a post: the room and the text); prefix: what its ids start
  // with, so another kind of offer (S26: o1, o2...) can never be taken with a post's id.
  const keepPost = ({ room, text }) => ({ room: String(room), text: String(text) });
  function createConfirm({ now = Date.now, ms = CONFIRM_MS, prefix = 'p', keep = keepPost } = {}) {
    let offer = null;
    let n = 0;
    const fresh = () => {
      if (offer && now() - offer.at > ms) offer = null;
      return offer;
    };
    return {
      propose(what) {
        offer = { ...keep(what), id: `${prefix}${++n}`, at: now() };
        return { ...offer, until: offer.at + ms };
      },
      take(id) {
        const o = fresh();
        if (!o || o.id !== String(id)) return null;
        offer = null;
        return { ...o };
      },
      cancel(id) {
        if (offer && (id === undefined || offer.id === String(id))) { offer = null; return true; }
        return false;
      },
      pending: () => (fresh() ? { ...offer } : null),
    };
  }

  // What the overlay does with a hub turn's result: 'present' the summary, a fallback
  // 'note' (the turn was cut short, but there was something), or 'none'. 'moved': the Hub
  // or account changed meanwhile (S27a). While quiet a cut-short turn says nothing: the
  // notice is in the away list (FND-010). stale: the overlay saw a Hub switch after the
  // turn started, which main cannot report for a notice it already handed over (#7697).
  function hubOutcome({ result, play, active, quiet, stale = false }) {
    if (stale || result?.error?.code === 'moved') return 'none';
    if (play) return 'present';
    return active && !quiet ? 'note' : 'none';
  }

  return { CONFIRM_MS, MAX_CHARS, SEND_HINT, findRoom, roomUrl, parseTyped, format, isYes, isNo, isSendWord, createConfirm, hubOutcome };
});
