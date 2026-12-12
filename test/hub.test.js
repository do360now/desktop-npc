const test = require('node:test');
const assert = require('node:assert/strict');
const { createHub, listRooms, wsUrl, NO_REPLAY } = require('../src/hub.js');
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
    // retries run at once, but we record the wait asked for
    setTimeout: (fn, ms) => { timers.push(ms); return setTimeout(fn, ms >= 1000 ? 0 : ms); },
  });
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

test('unreachable hub: waiting, not crashing', async () => {
  const h = createHub({ url: 'http://127.0.0.1:1', token: TOKEN, store: memStore(), setTimeout: (fn, ms) => setTimeout(fn, ms >= 1000 ? 1e6 : ms) });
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
