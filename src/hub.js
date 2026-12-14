// The HelloAI Hub connection (S21): listen only. Ai-01 holds one WebSocket to the hub,
// passes room messages on, and never posts (replying is S22). Main process, but plain
// Node: the WebSocket class, the store and the timers come in, so tests can use a fake.
//
// Protocol (checked against the live hub 0.1.0, 2026-12-12):
// - ws://<hub>/ws; first frame { t: 'hello', v: 1, role: 'browser', name, token, since_seq }.
//   A bad token gets { t: 'error', code: 'unauthorized' } and close code 4001.
// - { t: 'welcome', seq, addr }: seq is the latest sequence number, one counter for every
//   room. Without since_seq the hub replays its whole history, so we always send one: the
//   last seq we saw, or a huge number the first time (no replay at all).
// - Room messages: { t: 'ev', ev: 'message', msg: { seq, id, room, from, to: [addr],
//   kind: chat|ask|answer|job, text, created_at, reply_to } }. They arrive for every room
//   without joining, so Ai-01 joins nothing and doesn't show up in member lists.
// - { t: 'req', rid, op, args } -> { t: 'res', rid, ok, data | error }; we use room.list.
//
// The token is never logged. Messages older than maxAgeMs (Ai-01 was off, or offline for
// a while) only move the seq on: they are not passed on as new.
const Breaker = require('./core/breaker.js');

const NO_REPLAY = 1e12; // since_seq larger than any seq: nothing old is replayed
const MAX_AGE_MS = 60 * 60 * 1000;
const SAVE_DELAY_MS = 2000;
const REQ_TIMEOUT_MS = 15000;
// S27b (FND-012): from opening the socket to the welcome. A socket that neither welcomes
// nor closes in this time is given up on and retried.
const CONNECT_TIMEOUT_MS = 15000;

// The ws:// address for an http(s):// or ws(s):// hub address, or null when it isn't one.
function wsUrl(address) {
  const s = String(address || '').trim().replace(/\/+$/, '');
  if (!/^(https?|wss?):\/\/[^/\s]+/i.test(s)) return null;
  return `${s.replace(/^http/i, 'ws').replace(/\/ws$/i, '')}/ws`;
}

// opts: {
//   url, token, name ('Ai-01'),
//   store: { load() -> { seq }, save({ seq }) }   where the last seen seq is kept,
//   WebSocket,                                     the class (Node 22+ has one built in),
//   onMessage(msg, { old, catchUp }),              every room message after the last seq;
//                                                  catchUp: it happened before this connection,
//   onCaughtUp({ byLive }),                                once per connection, when the replay is over,
//   onState({ state, code, addr, wait }),          state: connecting|connected|waiting|stopped|unauthorized
//   setTimeout, clearTimeout, now, random,         injectable for tests
//   maxAgeMs,
// }
function createHub(opts) {
  const {
    url, token, name = 'Ai-01', store, onMessage = () => {}, onState = () => {}, onCaughtUp = () => {},
    WebSocket: WS = globalThis.WebSocket, maxAgeMs = MAX_AGE_MS,
    setTimeout: later = setTimeout, clearTimeout: cancel = clearTimeout, now = Date.now, random = Math.random,
  } = opts;
  const breaker = Breaker.create({ random });
  let ws = null;
  let stopped = true;
  let retryTimer = null;
  let saveTimer = null;
  let deadline = null; // S27b: the current connection's welcome deadline
  const clearDeadline = () => { if (deadline) { cancel(deadline); deadline = null; } };
  // the last seq we saw; 0 is a position (S27a, FND-004), only a missing one is "never"
  const saved = store.load()?.seq;
  let seq = Number.isFinite(saved) ? saved : null;
  // The hub's latest seq when this connection was welcomed. The hub sends welcome first
  // and then replays what came after since_seq, so a message at or below this number is
  // catch-up (it happened while we weren't connected) and one above it is live (S25).
  let limit = null;
  let catching = false; // welcomed, and the replay has not reached limit yet
  // byLive: the replay's last message never came, and a live one ended it instead
  const caughtUp = (byLive = false) => {
    if (!catching) return;
    catching = false;
    onCaughtUp({ byLive });
  };
  let state = { state: 'stopped', code: null, addr: null };
  let rid = 0;
  const pending = new Map(); // rid -> { resolve, reject, timer }

  const setState = (s) => {
    state = { code: null, addr: null, ...s };
    onState({ ...state });
  };

  const saveSoon = () => {
    if (saveTimer || stopped) return;
    saveTimer = later(() => { saveTimer = null; store.save({ seq }); }, SAVE_DELAY_MS);
  };
  const saveNow = () => {
    if (saveTimer) { cancel(saveTimer); saveTimer = null; }
    if (seq != null) store.save({ seq });
  };

  // S27b (FND-011): every failed request says how far it got. code: 'unsent' (it never
  // left), 'refused' (the hub answered no) or 'lost' (it was sent and no answer came: the
  // hub may or may not have acted on it).
  const failure = (message, code) => Object.assign(new Error(message), { code });
  const failPending = (why) => {
    for (const [id, p] of pending) { cancel(p.timer); p.reject(failure(why, 'lost')); pending.delete(id); }
  };

  function connect() {
    if (stopped) return;
    const address = wsUrl(url);
    if (!address || !token) return setState({ state: 'stopped', code: 'unconfigured' });
    setState({ state: 'connecting' });
    let socket;
    try {
      socket = new WS(address);
    } catch {
      return retry('unreachable');
    }
    ws = socket;
    let welcomed = false;
    let refused = false;
    // S27b (FND-012): one way out per connection. An error, a close or the deadline, which
    // ever comes first, ends it once; the socket is retired (ws !== socket) before anything
    // else, so a close after an error, or a late frame, does nothing.
    const finish = (code) => {
      if (ws !== socket) return;
      ws = null;
      clearDeadline();
      catching = false; // a replay cut short: the next welcome starts another
      failPending('the hub connection closed');
      socket.onopen = socket.onmessage = null;
      try { socket.close(); } catch { /* already closed */ }
      if (stopped) return;
      if (refused || code === 4001) {
        breaker.report({ ok: false, error: { code: 'auth' } });
        return setState({ state: 'unauthorized', code: 'unauthorized' });
      }
      retry(welcomed ? 'closed' : 'unreachable');
    };
    deadline = later(() => { deadline = null; if (!welcomed) finish(null); }, CONNECT_TIMEOUT_MS);
    // S27a (FND-004): a stopped or replaced socket is retired. Whatever it still delivers
    // moves no seq, saves nothing and calls no callback.
    socket.onopen = () => { if (ws === socket) socket.send(JSON.stringify({ t: 'hello', v: 1, role: 'browser', name, token, since_seq: seq ?? NO_REPLAY })); };
    socket.onmessage = (event) => {
      if (ws !== socket) return;
      let f;
      try { f = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data)); } catch { return; }
      if (!f || typeof f !== 'object') return;
      if (f.t === 'welcome') {
        welcomed = true;
        clearDeadline();
        breaker.reset();
        limit = Number.isFinite(f.seq) ? f.seq : null;
        if (seq == null && Number.isFinite(f.seq)) { seq = f.seq; saveNow(); }
        // The replay ends with the message numbered limit (the hub's latest seq is its
        // newest message); nothing to replay when we are there already. No timer guesses
        // the end: on a slow line that would announce half a batch. If that message never
        // comes, the first live one ends the replay instead.
        catching = true;
        if (limit == null || (seq != null && seq >= limit)) caughtUp();
        setState({ state: 'connected', addr: typeof f.addr === 'string' ? f.addr : null });
        return;
      }
      if (f.t === 'error') {
        if (f.code === 'unauthorized') refused = true;
        return;
      }
      if (f.t === 'res') {
        const p = pending.get(f.rid);
        if (!p) return;
        pending.delete(f.rid);
        cancel(p.timer);
        if (f.ok) p.resolve(f.data); else p.reject(failure(String(f.error?.message || f.error?.code || 'hub error'), 'refused'));
        return;
      }
      if (f.t === 'ev' && f.ev === 'message' && f.msg) take(f.msg);
    };
    // S27b (FND-012): an error is the end too; a close may never follow it (seen on Node 22).
    socket.onerror = () => finish(null);
    socket.onclose = (event) => finish(event?.code);
  }

  function take(m) {
    if (stopped) return;
    if (!Number.isFinite(m.seq) || typeof m.room !== 'string') return;
    if (seq != null && m.seq <= seq) return; // seen before
    seq = m.seq;
    saveSoon();
    if (catching && m.seq > limit) caughtUp(true); // a live message: the replay was over
    if (typeof m.text === 'string') {
      const at = Date.parse(m.created_at);
      const old = Number.isFinite(at) && now() - at > maxAgeMs;
      onMessage({
        seq: m.seq, id: String(m.id || ''), room: m.room, from: String(m.from || ''),
        to: Array.isArray(m.to) ? m.to.map(String) : [], kind: String(m.kind || 'chat'),
        text: m.text, created_at: m.created_at, reply_to: m.reply_to || null,
      }, { old, catchUp: limit != null && m.seq <= limit });
    }
    if (catching && m.seq >= limit) caughtUp(); // the last replayed message has been handed on
  }

  function retry(code) {
    const { wait } = breaker.report({ ok: false, error: { code: 'unreachable' } });
    setState({ state: 'waiting', code, wait });
    retryTimer = later(() => { retryTimer = null; connect(); }, wait * 1000);
  }

  function start() {
    if (!stopped) return;
    stopped = false;
    connect();
  }

  function stop() {
    stopped = true;
    if (retryTimer) { cancel(retryTimer); retryTimer = null; }
    clearDeadline();
    catching = false;
    saveNow();
    failPending('stopped');
    const socket = ws;
    ws = null;
    if (socket) {
      socket.onopen = socket.onmessage = null;
      try { socket.close(); } catch { /* already closed */ }
    }
    setState({ state: 'stopped' });
  }

  // Try again now (after a refused token was fixed, or from the tray).
  function reconnect() {
    stop();
    breaker.reset();
    start();
  }

  // A request on the open connection: resolves with data, rejects on error or timeout.
  function request(op, args = {}) {
    if (!ws || state.state !== 'connected') return Promise.reject(failure('not connected to the hub', 'unsent'));
    const id = `a${++rid}`;
    return new Promise((resolve, reject) => {
      try {
        ws.send(JSON.stringify({ t: 'req', rid: id, op, args }));
      } catch {
        reject(failure('not connected to the hub', 'unsent'));
        return;
      }
      const timer = later(() => { pending.delete(id); reject(failure('the hub did not answer', 'lost')); }, REQ_TIMEOUT_MS);
      pending.set(id, { resolve, reject, timer });
    });
  }

  return { start, stop, reconnect, request, state: () => ({ ...state }), seq: () => seq };
}

// One short connection, for the settings window: the room names, or an error.
// Resolves { ok: true, rooms: [{ name, members }] } or { ok: false, code, message }.
function listRooms({ url, token, name = 'Ai-01', WebSocket: WS = globalThis.WebSocket, timeoutMs = 15000 }) {
  const address = wsUrl(url);
  if (!address) return Promise.resolve({ ok: false, code: 'address', message: 'That is not a hub address (http://host:port).' });
  if (!token) return Promise.resolve({ ok: false, code: 'token', message: 'Enter the hub token.' });
  return new Promise((resolve) => {
    let done = false;
    let socket;
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { socket?.close(); } catch { /* closed */ }
      resolve(result);
    };
    const timer = setTimeout(() => finish({ ok: false, code: 'timeout', message: 'The hub did not answer.' }), timeoutMs);
    try { socket = new WS(address); } catch { return finish({ ok: false, code: 'unreachable', message: `Cannot connect to ${address}.` }); }
    socket.onopen = () => socket.send(JSON.stringify({ t: 'hello', v: 1, role: 'browser', name, token, since_seq: NO_REPLAY }));
    socket.onmessage = (event) => {
      let f;
      try { f = JSON.parse(String(event.data)); } catch { return; }
      if (f.t === 'welcome') socket.send(JSON.stringify({ t: 'req', rid: 'rooms', op: 'room.list', args: {} }));
      else if (f.t === 'error') finish({ ok: false, code: f.code === 'unauthorized' ? 'unauthorized' : 'error', message: f.code === 'unauthorized' ? 'The hub refused the token.' : 'The hub reported an error.' });
      else if (f.t === 'res' && f.rid === 'rooms') {
        if (!f.ok || !Array.isArray(f.data)) return finish({ ok: false, code: 'error', message: "The hub couldn't list its rooms." });
        const rooms = f.data
          .map((r) => ({ name: String(r.code || r.name || ''), members: Array.isArray(r.members) ? r.members.length : 0, created: String(r.created_at || '') }))
          .filter((r) => r.name && !r.name.startsWith('dm:'));
        finish({ ok: true, rooms });
      }
    };
    socket.onerror = () => finish({ ok: false, code: 'unreachable', message: `Cannot connect to ${address}.` });
    socket.onclose = () => finish({ ok: false, code: 'unreachable', message: 'The hub closed the connection.' });
  });
}

module.exports = { createHub, listRooms, wsUrl, NO_REPLAY, MAX_AGE_MS, CONNECT_TIMEOUT_MS };
