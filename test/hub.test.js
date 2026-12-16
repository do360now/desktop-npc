const test = require('node:test');
const assert = require('node:assert/strict');
const { createHub, listRooms, wsUrl, NO_REPLAY, CONNECT_TIMEOUT_MS } = require('../src/hub.js');
const { startFakeHub } = require('./fakehub.js');

const TOKEN = 'secret-token';
const until = async (cond, ms = 3000) => {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await new Promise((r) => setTimeout(r, 10));
  }
};
const memStore = (seq) => { const s = { data: { seq }, saves: 0, load: () => ({ ...s.data }), save: (v) => { s.data = { ...v }; s.saves++; } }; return s; };
const message = (seq, over = {}) => ({ t: 'ev', ev: 'message', msg: { seq, id: `id${seq}`, room: 'ai-01-roadmap', from: 'guest-tester@guest', to: [], kind: 'chat', text: `message ${seq}`, created_at: new Date().toISOString(), reply_to: null, ...over } });

// A fake hub: checks the token, welcomes with seq 100, replays after since_seq from its log.
async function hub(log = []) {
  return startFakeHub((conn, f) => {
    if (f.t === 'hello') {
      if (f.token !== TOKEN) { conn.send({ t: 'error', code: 'unauthorized', message: 'bad token' }); conn.close(4001, 'unauthorized'); return; }
      conn.send({ t: 'welcome', seq: 100, addr: `guest-${f.name.toLowerCase()}@guest` });
      for (const m of log) if (m.msg.seq > f.since_seq) conn.send(m);
    }
    if (f.t === 'req' && f.op === 'room.list') conn.send({ t: 'res', rid: f.rid, ok: true, data: [{ code: 'ai-01-roadmap', members: [{}, {}] }, { code: 'dm:a+b', members: [] }] });
  });
}

test('wsUrl: http and ws addresses, with or without /ws', () => {
  assert.equal(wsUrl('http://host:3300'), 'ws://host:3300/ws');
  assert.equal(wsUrl('https://hub.example/'), 'wss://hub.example/ws');
  assert.equal(wsUrl('ws://host:3300/ws'), 'ws://host:3300/ws');
  assert.equal(wsUrl('host:3300'), null);
  assert.equal(wsUrl(''), null);
});

test('first connect: hello as Ai-01 with no replay, welcome seq saved, live messages passed on', async (t) => {
  const fake = await hub([message(90)]);
  t.after(() => fake.close());
  const store = memStore(undefined);
  const got = [], states = [];
  const h = createHub({ url: fake.url, token: TOKEN, store, onMessage: (m, info) => got.push({ m, info }), onState: (s) => states.push(s.state) });
  h.start();
  await until(() => h.state().state === 'connected');
  const conn = [...fake.conns][0];
  assert.equal(conn.path, '/ws');
  assert.equal(conn.hello.name, 'Ai-01');
  assert.equal(conn.hello.role, 'browser');
  assert.equal(conn.hello.since_seq, NO_REPLAY, 'never the whole history');
  assert.equal(store.data.seq, 100);
  assert.equal(h.state().addr, 'guest-ai-01@guest');
  assert.equal(got.length, 0, 'nothing old replayed');
  conn.send(message(101, { to: ['cmc@web'], reply_to: 'x' }));
  conn.send(message(101)); // a duplicate
  conn.send({ t: 'ev', ev: 'job', job: {} }); // ignored
  await until(() => got.length === 1);
  assert.deepEqual(got[0].m.to, ['cmc@web']);
  assert.equal(got[0].m.reply_to, 'x');
  assert.equal(got[0].info.old, false);
  h.stop();
  assert.equal(store.data.seq, 101, 'saved on stop');
  assert.deepEqual(states.slice(0, 2), ['connecting', 'connected']);
  assert.equal(states.at(-1), 'stopped');
});

test('a restart asks for what came after the saved seq; old messages are marked old', async (t) => {
  const stale = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const fake = await hub([message(98), message(99, { created_at: stale }), message(100)]);
  t.after(() => fake.close());
  const store = memStore(98);
  const got = [];
  const h = createHub({ url: fake.url, token: TOKEN, store, onMessage: (m, info) => got.push({ seq: m.seq, old: info.old }) });
  h.start();
  await until(() => got.length === 2);
  assert.equal([...fake.conns][0].hello.since_seq, 98);
  assert.deepEqual(got, [{ seq: 99, old: true }, { seq: 100, old: false }]);
  h.stop();
});

test('reconnects with backoff after the connection drops, without replaying', async (t) => {
  const fake = await hub();
  t.after(() => fake.close());
  const timers = [];
  const store = memStore(undefined);
  const got = [];
  const h = createHub({
    url: fake.url, token: TOKEN, store, onMessage: (m) => got.push(m.seq), random: () => 0.5,
    // retries run at once, but we record the wait asked for. The connect deadline keeps its
    // real 15 s: shortened, it fires before the welcome and every retry gives up again
    // (#7698 finding 1, seen on Linux).
    setTimeout: (fn, ms) => { timers.push(ms); return setTimeout(fn, ms >= 1000 && ms !== CONNECT_TIMEOUT_MS ? 0 : ms); },
  });
  t.after(() => h.stop()); // a failed wait must not leave it reconnecting
  h.start();
  await until(() => h.state().state === 'connected');
  [...fake.conns][0].send(message(105));
  await until(() => got.length === 1);
  [...fake.conns][0].drop();
  await until(() => h.state().state === 'connected' && fake.conns.size === 1 && [...fake.conns][0].hello?.since_seq === 105);
  assert.ok(timers.includes(30000), 'first retry after 30 s (the breaker)');
  h.stop();
});

test('a refused token stops retrying and says so', async (t) => {
  const fake = await hub();
  t.after(() => fake.close());
  const h = createHub({ url: fake.url, token: 'wrong', store: memStore() });
  h.start();
  await until(() => h.state().state === 'unauthorized');
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(h.state().state, 'unauthorized');
  h.stop();
});

test('unreachable hub: waiting, not crashing', async (t) => {
  const h = createHub({ url: 'http://127.0.0.1:1', token: TOKEN, store: memStore(), setTimeout: (fn, ms) => setTimeout(fn, ms >= 1000 ? 1e6 : ms) });
  t.after(() => h.stop());
  h.start();
  await until(() => h.state().state === 'waiting');
  assert.equal(h.state().code, 'unreachable');
  h.stop();
});

test('unconfigured: no address or token, no connection', () => {
  const h = createHub({ url: '', token: TOKEN, store: memStore() });
  h.start();
  assert.deepEqual([h.state().state, h.state().code], ['stopped', 'unconfigured']);
});

test('listRooms: names without direct messages; refused token reported', async (t) => {
  const fake = await hub();
  t.after(() => fake.close());
  const ok = await listRooms({ url: fake.url, token: TOKEN });
  assert.deepEqual(ok, { ok: true, rooms: [{ name: 'ai-01-roadmap', members: 2, created: '' }] });
  const bad = await listRooms({ url: fake.url, token: 'nope' });
  assert.equal(bad.code, 'unauthorized');
  assert.equal((await listRooms({ url: 'nonsense', token: TOKEN })).code, 'address');
});

test('S25: after a restart the replay is catch-up, what follows is live, and the end of the replay is announced once', async (t) => {
  const log = [101, 102, 103, 104, 105].map((n) => message(n));
  const fake = await startFakeHub((conn, f) => {
    if (f.t !== 'hello') return;
    conn.send({ t: 'welcome', seq: 105, addr: 'guest-ai-01@guest' });
    for (const m of log) if (m.msg.seq > f.since_seq) conn.send(m);
  });
  t.after(() => fake.close());
  const got = [];
  const order = [];
  const h = createHub({
    url: fake.url, token: TOKEN, store: memStore(100),
    onMessage: (m, info) => { got.push({ seq: m.seq, catchUp: info.catchUp }); order.push(m.seq); },
    onCaughtUp: (info) => { assert.equal(info.byLive, false); order.push('caught up'); },
  });
  h.start();
  await until(() => order.includes('caught up'));
  assert.equal([...fake.conns][0].hello.since_seq, 100, 'the saved seq is asked for, never the no-replay cursor');
  [...fake.conns][0].send(message(106));
  await until(() => got.length === 6);
  assert.deepEqual(got.map((g) => g.catchUp), [true, true, true, true, true, false]);
  assert.deepEqual(order, [101, 102, 103, 104, 105, 'caught up', 106], 'announced after the last replayed message, once, before anything live');
  h.stop();
});

test('S25: a first connection replays nothing and has nothing to catch up on', async (t) => {
  const fake = await hub([message(98), message(99), message(100)]);
  t.after(() => fake.close());
  const got = [];
  let caught = 0;
  const h = createHub({ url: fake.url, token: TOKEN, store: memStore(null), onMessage: (m, info) => got.push(info.catchUp), onCaughtUp: () => caught++ });
  h.start();
  await until(() => caught === 1);
  assert.equal([...fake.conns][0].hello.since_seq, NO_REPLAY);
  [...fake.conns][0].send(message(101));
  await until(() => got.length === 1);
  assert.deepEqual(got, [false]);
  assert.equal(caught, 1);
  h.stop();
});

test('S25: a live message with an old timestamp is still marked old, and catch-up keeps its age', async (t) => {
  const stale = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const fake = await startFakeHub((conn, f) => {
    if (f.t !== 'hello') return;
    conn.send({ t: 'welcome', seq: 51, addr: 'guest-ai-01@guest' });
    conn.send(message(51, { created_at: stale }));
  });
  t.after(() => fake.close());
  const got = [];
  const h = createHub({ url: fake.url, token: TOKEN, store: memStore(50), onMessage: (m, info) => got.push({ seq: m.seq, ...info }) });
  h.start();
  await until(() => got.length === 1);
  [...fake.conns][0].send(message(52, { created_at: stale })); // a skewed clock on a live message
  await until(() => got.length === 2);
  assert.deepEqual(got, [{ seq: 51, old: true, catchUp: true }, { seq: 52, old: true, catchUp: false }]);
  h.stop();
});

test('S25: a slow replay is announced once, complete, however long it takes; no timer guesses its end', async (t) => {
  const fake = await startFakeHub((conn, f) => {
    if (f.t !== 'hello') return;
    conn.send({ t: 'welcome', seq: 60, addr: 'guest-ai-01@guest' });
    conn.send(message(58));
  });
  t.after(() => fake.close());
  const order = [];
  const fired = [];
  const h = createHub({
    url: fake.url, token: TOKEN, store: memStore(57),
    onMessage: (m) => order.push(m.seq), onCaughtUp: () => order.push('caught up'),
    // every timer the hub sets fires almost at once: far "past 3 seconds" mid-replay
    setTimeout: (fn, ms) => setTimeout(() => { fired.push(ms); fn(); }, 5),
  });
  h.start();
  await until(() => order.length === 1);
  await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual(order, [58], 'mid-replay, time passing announces nothing');
  const conn = [...fake.conns][0];
  conn.send(message(59)); conn.send(message(60));
  await until(() => order.includes('caught up'));
  conn.send(message(61));
  await until(() => order.includes(61));
  assert.deepEqual(order, [58, 59, 60, 'caught up', 61]);
  h.stop();
});

test('S25: when the hub\'s latest seq never comes as a message, the first live message ends the replay', async (t) => {
  const fake = await startFakeHub((conn, f) => {
    if (f.t !== 'hello') return;
    conn.send({ t: 'welcome', seq: 60, addr: 'guest-ai-01@guest' });
    conn.send(message(58));
  });
  t.after(() => fake.close());
  const order = [];
  const h = createHub({ url: fake.url, token: TOKEN, store: memStore(57), onMessage: (m, info) => order.push(`${m.seq}${info.catchUp ? ' catch-up' : ' live'}`), onCaughtUp: (info) => order.push(`caught up${info.byLive ? ', by a live message' : ''}`) });
  t.after(() => h.stop()); // a failure must not leave it retrying: the run would never end
  h.start();
  await until(() => order.length === 1);
  [...fake.conns][0].send(message(61));
  await until(() => order.length === 3);
  assert.deepEqual(order, ['58 catch-up', 'caught up, by a live message', '61 live']); // byLive: main says no return line then
  h.stop();
});

// S27a (FND-004): a stopped connection is retired: nothing it receives late reaches the
// callbacks or the store, and a saved position of zero is a position, not "never".
test('S27a: after stop, a late frame on the old socket moves nothing and calls nothing', async (t) => {
  const fake = await hub([]);
  t.after(() => fake.close());
  const sockets = [];
  class WS extends globalThis.WebSocket { constructor(u) { super(u); sockets.push(this); } }
  const store = memStore(100);
  const got = [], states = [];
  const h = createHub({ url: fake.url, token: TOKEN, store, WebSocket: WS, onMessage: (m) => got.push(m.seq), onState: (s) => states.push(s.state) });
  t.after(() => h.stop());
  h.start();
  await until(() => h.state().state === 'connected');
  // the handlers as they were before the stop: a frame already on its way still reaches them
  const { onmessage, onopen } = sockets[0];
  h.stop();
  const saves = store.saves;
  const nStates = states.length;
  onmessage({ data: JSON.stringify(message(101)) });
  onopen();
  await new Promise((r) => setTimeout(r, 2300)); // past the save delay
  assert.deepEqual(got, []);
  assert.equal(h.seq(), 100);
  assert.equal(store.saves, saves, 'no save after stop');
  assert.equal(store.data.seq, 100);
  assert.equal(states.length, nStates, 'no state after stopped');
});

test('S27a: a saved position of zero asks the hub for everything after zero', async (t) => {
  const fake = await hub([message(1), message(2)]);
  t.after(() => fake.close());
  const got = [];
  const h = createHub({ url: fake.url, token: TOKEN, store: memStore(0), onMessage: (m, info) => got.push({ seq: m.seq, catchUp: info.catchUp }) });
  t.after(() => h.stop());
  h.start();
  await until(() => got.length === 2);
  assert.equal([...fake.conns][0].hello.since_seq, 0);
  assert.deepEqual(got, [{ seq: 1, catchUp: true }, { seq: 2, catchUp: true }]);
  h.stop();
});
