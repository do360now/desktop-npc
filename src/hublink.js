// One Hub at a time (S27a, FND-004 and FND-003). Main process, plain Node, so the tests can
// switch between two fake Hubs. Owns the connection (hub.js) and everything that belongs to
// the destination it talks to:
// - the replay position, saved per Hub address through `seqs`;
// - the held notices (a HubPolicy gate) and the last room told about, per session;
// - the one reply offer waiting for the user's yes, bound to its Hub, account and room.
//
// A destination is { url, token, me, rooms: [watched room names] }. Its Hub is the ws://
// address; its account is the token (kept only as a hash here) together with `me`, the
// name the post is signed with. use(next) is the one settings transition:
// 1. the old connection is flushed and stopped while its store still writes to its own
//    Hub's position, and its callbacks are retired: nothing it delivers late counts;
// 2. when the Hub or the account changes, a new session starts (no held notices, no last
//    room) and the outstanding offer is cancelled and dismissed; when only the rooms
//    change, the offer goes if its room is no longer watched;
// 3. the new connection starts from its own Hub's saved position.
// confirm(id) checks the Hub, the account and the room again at the yes, and posts at most
// once, on the connection the offer was made for.
const crypto = require('crypto');
const Hub = require('./hub.js');
const Courier = require('./core/courier.js');
const HubPolicy = require('./core/hubpolicy.js');

const hubOf = (d) => (d ? Hub.wsUrl(d.url) : null);
const accountOf = (d) => (d ? `${crypto.createHash('sha256').update(String(d.token || '')).digest('hex').slice(0, 16)}\n${d.me}` : null);

// opts: {
//   seqs: { load(hub) -> seq | null, save(hub, seq) },   the replay position per Hub address
//   onMessage(msg, info), onState(state), onCaughtUp(info): as hub.js, only from the live connection
//   onOfferGone(id, why): the waiting offer was cancelled ('hub', 'account' or 'room'); dismiss it
//   onSession(): a new session started (another Hub or account): drop what the old one handed on
//   now, hubOpts (passed to createHub: WebSocket, timers, for tests)
// }
function createLink(opts) {
  const {
    seqs, onMessage = () => {}, onState = () => {}, onCaughtUp = () => {}, onOfferGone = () => {}, onSession = () => {},
    now = Date.now, hubOpts = {},
  } = opts;
  let dest = null;
  let client = null;
  let generation = 0; // bumped on every stop: callbacks of an older connection do nothing
  const newSession = (d) => ({ hub: hubOf(d), account: accountOf(d), gate: HubPolicy.createGate(), last: '' });
  let session = newSession(null);
  const confirm = Courier.createConfirm({
    now, keep: ({ room, text, hub, account }) => ({ room: String(room), text: String(text), hub, account }),
  });

  // Flush and stop the connection; its store is bound to its own Hub, so the flush lands there.
  function stop() {
    generation++;
    const old = client;
    client = null;
    old?.stop();
  }

  function dropOffer(why) {
    const o = confirm.pending();
    if (o && confirm.cancel(o.id)) onOfferGone(o.id, why);
  }

  function connect(d) {
    const hub = hubOf(d);
    const gen = generation;
    const live = () => gen === generation;
    const c = Hub.createHub({
      ...hubOpts, url: d.url, token: d.token, name: 'Ai-01',
      // Not guarded by live(): the store writes only to its own Hub's position, and the
      // flush that hub.js stop() does comes after the generation moved on (#7686). A stopped
      // hub.js saves nothing more: no take, no saveSoon, its timer cancelled.
      store: { load: () => ({ seq: seqs.load(hub) }), save: ({ seq }) => seqs.save(hub, seq) },
      onState: (s) => { if (live()) onState(s); },
      onMessage: (m, info) => { if (live()) onMessage(m, info); },
      onCaughtUp: (info) => { if (live()) onCaughtUp(info); },
    });
    client = c;
    c.start();
  }

  // next: a destination, or null for none (off, or not set up).
  function use(next) {
    const d = next ? { url: String(next.url || ''), token: String(next.token || ''), me: String(next.me ?? ''), rooms: [...(next.rooms || [])].map(String) } : null;
    // 1. the old Hub flushes into its own position before anything else changes
    stop();
    // 2. another Hub or account: a new session, and the offer goes
    const why = hubOf(d) !== session.hub ? 'hub' : accountOf(d) !== session.account ? 'account' : null;
    if (why) {
      dropOffer(why);
      session = newSession(d);
      onSession();
    } else {
      const o = confirm.pending();
      if (o && !(d?.rooms || []).includes(o.room)) dropOffer('room');
    }
    dest = d;
    // 3. the new connection, from its own Hub's position
    if (d && hubOf(d)) connect(d);
  }

  // An answer for the user to confirm, or null when the room isn't watched here.
  function offer(room, text) {
    const name = Courier.findRoom(room, dest?.rooms || []);
    if (!name) return null;
    const o = confirm.propose({
      room: name, text: Courier.format(dest.me, String(text).slice(0, Courier.MAX_CHARS)),
      hub: session.hub, account: session.account,
    });
    return { id: o.id, room: o.room, text: o.text, until: o.until };
  }

  // Is the offer still for where Ai-01 is now? The Hub, the account and the watched room.
  const stillHere = (o) => Boolean(dest) && o.hub === hubOf(dest) && o.account === accountOf(dest)
    && o.hub === session.hub && o.account === session.account && dest.rooms.includes(o.room);

  // The user's yes. { ok, code, offer, seq, ms }. The offer is taken before anything is
  // awaited, so a second yes finds nothing. code (S27b, FND-011), when not ok:
  // - gone, moved: no offer to post (expired, or the Hub, account or room changed);
  // - offline: never sent (not connected);
  // - refused: the Hub answered no;
  // - unknown: sent, and no answer came (the connection dropped or the Hub was silent).
  //   It may be in the room. Nothing is sent again by itself: the user looks first.
  const outcome = (error) => ({ lost: 'unknown', refused: 'refused' }[error?.code] || 'offline');
  async function confirmPost(id) {
    const o = confirm.take(String(id));
    if (!o) return { ok: false, code: 'gone' };
    const offerOut = { id: o.id, room: o.room, text: o.text };
    if (!stillHere(o)) return { ok: false, code: 'moved', offer: offerOut };
    const c = client;
    if (!c || c.state().state !== 'connected') return { ok: false, code: 'offline', offer: offerOut };
    const started = now();
    const post = () => c.request('room.post', { room: o.room, text: o.text, reply_to: null });
    const failed = (error, code = outcome(error)) => ({ ok: false, code, offer: offerOut, error: error.message, ms: now() - started });
    let res;
    try {
      res = await post();
    } catch (error) {
      // only a refusal for not being a member is answered by joining and posting once more
      if (error.code !== 'refused' || !/join|member/i.test(error.message)) return failed(error);
      try {
        await c.request('room.join', { room: o.room });
      } catch (joinError) {
        // the join failed or went unanswered: the post itself was refused, so it is not in the room
        return failed(joinError, joinError.code === 'refused' ? 'refused' : 'offline');
      }
      try {
        res = await post();
      } catch (again) {
        return failed(again);
      }
    }
    return { ok: true, offer: offerOut, seq: Number(res?.seq) || null, ms: now() - started };
  }

  return {
    use, stop, offer, confirm: confirmPost,
    cancel: (id) => confirm.cancel(id === undefined ? undefined : String(id)),
    pending: () => { const o = confirm.pending(); return o && { id: o.id, room: o.room, text: o.text }; },
    client: () => client,
    gate: () => session.gate,
    last: () => session.last,
    setLast: (room) => { session.last = String(room || ''); },
  };
}

module.exports = { createLink };
