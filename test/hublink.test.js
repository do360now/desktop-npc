// S27a: switching Hubs (FND-004) and confirming a reply (FND-003), with two fake Hubs.
// Simulated destinations only: nothing here reaches a real hub.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createLink } = require('../src/hublink.js');
const { wsUrl, NO_REPLAY } = require('../src/hub.js');
const { startFakeHub } = require('./fakehub.js');

const ROOM = 'ai-01-roadmap';
const until = async (cond, ms = 3000) => {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await new Promise((r) => setTimeout(r, 10));
  }
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const message = (seq, over = {}) => ({ t: 'ev', ev: 'message', msg: { seq, id: `id${seq}`, room: ROOM, from: 'guest-tester@guest', to: ['cmc@web'], kind: 'chat', text: `message ${seq}`, created_at: new Date().toISOString(), reply_to: null, ...over } });

// A fake Hub: welcomes with `welcome`, replays its log after since_seq, takes posts.
// tokens: the tokens it accepts. hellos and posts: what its sockets sent.
async function fakeHub({ welcome, log = [], tokens = ['token-a'] }) {
  const hellos = [], posts = [];
  let n = welcome;
  const fake = await startFakeHub((conn, f) => {
    if (f.t === 'hello') {
      hellos.push(f);
      if (!tokens.includes(f.token)) { conn.send({ t: 'error', code: 'unauthorized' }); conn.close(4001); return; }
      conn.send({ t: 'welcome', seq: welcome, addr: 'guest-ai-01@guest' });
      for (const m of log) if (m.msg.seq > f.since_seq) conn.send(m);
    }
    if (f.t === 'req' && f.op === 'room.post') { posts.push(f.args); conn.send({ t: 'res', rid: f.rid, ok: true, data: { seq: ++n } }); }
  });
  return Object.assign(fake, { hellos, posts, live: () => [...fake.conns].at(-1) });
}

// The replay positions, kept by Hub address, as main.js keeps them in hub.json.
const memSeqs = (data = {}) => ({ data, load: (k) => (k in data ? data[k] : null), save: (k, s) => { data[k] = s; } });

// Every WebSocket the link opens, so a test can hand an old one a late frame.
function trackedWS() {
  const sockets = [];
  class WS extends globalThis.WebSocket { constructor(u) { super(u); sockets.push(this); } }
  return { WS, sockets };
}

function setup(t, seqs = memSeqs()) {
  const { WS, sockets } = trackedWS();
  const got = [], gone = [];
  const link = createLink({
    seqs, hubOpts: { WebSocket: WS },
    onMessage: (m, info) => got.push({ seq: m.seq, catchUp: info.catchUp }),
    onOfferGone: (id) => gone.push(id),
  });
  t.after(() => link.use(null));
  const connected = () => until(() => link.client()?.state().state === 'connected');
  return { link, seqs, sockets, got, gone, connected };
}

const dest = (fake, over = {}) => ({ url: fake.url, token: 'token-a', me: 'cmc', rooms: [ROOM], ...over });

async function switchCase(t, { aWelcome, bWelcome, bSaved, bLog = [] }) {
  const A = await fakeHub({ welcome: aWelcome });
  const B = await fakeHub({ welcome: bWelcome, log: bLog });
  t.after(() => Promise.all([A.close(), B.close()]));
  const seqs = memSeqs(bSaved === undefined ? {} : { [wsUrl(B.url)]: bSaved });
  const { link, sockets, got, connected } = setup(t, seqs);

  link.use(dest(A));
  await connected();
  assert.equal(seqs.data[wsUrl(A.url)], aWelcome, 'A: first connection saves its welcome');
  const aSocket = sockets[0];
  const aLate = aSocket.onmessage; // as it was before the switch: a frame already on its way
  link.gate().push({ room: ROOM, reason: 'mention', from: 'x', text: 'held on A', seq: aWelcome });
  link.setLast(ROOM);

  link.use(dest(B));
  await connected();
  assert.equal(seqs.data[wsUrl(A.url)], aWelcome, 'A keeps its own position');
  assert.equal(B.hellos[0].since_seq, bSaved ?? NO_REPLAY, "B asks from B's own position, never A's");
  assert.equal(link.gate().held(), 0, "A's held notice does not reach B");
  assert.equal(link.last(), '', "A's last room is not B's");
  await until(() => got.length >= bLog.length);
  assert.deepEqual(got.map((g) => g.seq), bLog.map((m) => m.msg.seq), 'only B catch-up so far');

  B.live().send(message(bWelcome + 1));
  B.live().send(message(bWelcome + 1)); // a duplicate
  await until(() => got.length > bLog.length);
  await pause(100);
  assert.deepEqual(got.slice(bLog.length), [{ seq: bWelcome + 1, catchUp: false }], 'B takes its live message exactly once');

  link.client().reconnect();
  await until(() => B.hellos.length === 2);
  assert.equal(B.hellos[1].since_seq, bWelcome + 1, 'B reconnects from its live message');
  await connected();

  // a late frame on A's old socket: B's position, messages, notices and last room stay
  const before = got.length;
  aLate({ data: JSON.stringify(message(aWelcome + 1)) });
  await pause(2300); // past hub.js's save delay
  assert.equal(got.length, before, 'no message from A after the switch');
  assert.equal(seqs.data[wsUrl(B.url)], bWelcome + 1, "B's saved position unchanged");
  assert.equal(link.client().seq(), bWelcome + 1, "B's position unchanged");
  assert.equal(seqs.data[wsUrl(A.url)], aWelcome, "A's saved position unchanged");
  assert.equal(link.gate().held(), 0);
}

test('FND-004: A stops at 500, B welcomes at 5: B takes 6 once, reconnects from 6, a late A frame changes nothing', (t) =>
  switchCase(t, { aWelcome: 500, bWelcome: 5 }));

test('FND-004: the same when A stops at a position of zero', (t) =>
  switchCase(t, { aWelcome: 0, bWelcome: 5 }));

test("FND-004: B's saved position of zero is a position: B replays from it", (t) =>
  switchCase(t, { aWelcome: 500, bWelcome: 5, bSaved: 0, bLog: [1, 2, 3, 4, 5].map((s) => message(s)) }));

// ---- FND-003: a confirmed reply goes only where it was offered ----

async function offerThenChange(t, change) {
  const A = await fakeHub({ welcome: 10, tokens: ['token-a', 'token-b'] });
  const B = await fakeHub({ welcome: 20, tokens: ['token-a', 'token-b'] });
  t.after(() => Promise.all([A.close(), B.close()]));
  const { link, gone, connected } = setup(t);
  link.use(dest(A, { rooms: [ROOM, 'other'] }));
  await connected();
  const o = link.offer(ROOM, 'thanks');
  assert.ok(o?.id && link.pending(), 'an offer is waiting');
  link.use(change(A, B));
  await connected();
  assert.ok(Date.now() < o.until, 'still within the 30 seconds');
  const r = await link.confirm(o.id);
  await pause(100);
  assert.deepEqual(A.posts, [], 'A sent no post');
  assert.deepEqual(B.posts, [], 'B sent no post');
  assert.equal(r.ok, false);
  assert.deepEqual(gone, [o.id], 'the offer is cancelled and dismissed when the destination changes');
  assert.equal(link.pending(), null);
}

test('FND-003: an offer made on A is not posted after switching to B with the same room name', (t) =>
  offerThenChange(t, (A, B) => dest(B, { rooms: [ROOM, 'other'] })));

test('FND-003: an offer is not posted after the account (token) changes', (t) =>
  offerThenChange(t, (A) => dest(A, { token: 'token-b', rooms: [ROOM, 'other'] })));

test('FND-003: an offer is not posted after the account name changes', (t) =>
  offerThenChange(t, (A) => dest(A, { me: 'someone-else', rooms: [ROOM, 'other'] })));

test('FND-003: an offer is not posted after its room is removed', (t) =>
  offerThenChange(t, (A) => dest(A, { rooms: ['other'] })));

test('FND-003: an unchanged offer confirmed twice posts exactly once', async (t) => {
  const A = await fakeHub({ welcome: 10 });
  t.after(() => A.close());
  const { link, gone, connected } = setup(t);
  link.use(dest(A, { rooms: [ROOM, 'other'] }));
  await connected();
  link.use(dest(A, { rooms: ['other', ROOM] })); // saved again, same destination: the offer stands
  await connected();
  const o = link.offer(ROOM, 'thanks');
  const [r1, r2] = await Promise.all([link.confirm(o.id), link.confirm(o.id)]);
  const r3 = await link.confirm(o.id);
  assert.deepEqual([r1.ok, r2.ok, r3.ok].filter(Boolean).length, 1);
  assert.deepEqual(A.posts, [{ room: ROOM, text: 'cmc (via Ai-01): thanks', reply_to: null }]);
  assert.deepEqual(gone, []);
});

test('FND-003: saving the same destination again keeps the offer', async (t) => {
  const A = await fakeHub({ welcome: 10 });
  t.after(() => A.close());
  const { link, gone, connected } = setup(t);
  link.use(dest(A));
  await connected();
  const o = link.offer(ROOM, 'thanks');
  link.use(dest(A, { rooms: [ROOM, 'new-room'] }));
  await connected();
  assert.deepEqual(gone, []);
  assert.equal((await link.confirm(o.id)).ok, true);
  assert.equal(A.posts.length, 1);
});

// S27a verification (#7686, finding 1): the flush on stop lands in the old Hub's position.
// A live message less than SAVE_DELAY_MS before a switch or a quit is not replayed later.
for (const [label, leave] of [['switching to B', (link, B) => link.use(dest(B))], ['stopping (quit)', (link) => link.stop()]]) {
  test(`FND-004: a message A took just before ${label} is in A's saved position`, async (t) => {
    const A = await fakeHub({ welcome: 500 });
    const B = await fakeHub({ welcome: 5 });
    t.after(() => Promise.all([A.close(), B.close()]));
    const { link, seqs, got, connected } = setup(t);
    link.use(dest(A));
    await connected();
    A.live().send(message(501));
    await until(() => got.length === 1);
    leave(link, B);
    assert.equal(seqs.data[wsUrl(A.url)], 501, "A's position includes the message it handed on");
  });
}

// S27b (FND-011): what the user is told after a yes. Never sent, refused, confirmed and
// unknown stay apart; a lost acknowledgement is unknown whether or not the Hub kept the
// post, and nothing is posted again by itself.
async function postHub(t, onPost) {
  const posts = [];
  const fake = await startFakeHub((conn, f) => {
    if (f.t === 'hello') conn.send({ t: 'welcome', seq: 10, addr: 'guest-ai-01@guest' });
    if (f.t === 'req' && f.op === 'room.post') onPost(conn, f, posts);
  });
  t.after(() => fake.close());
  const s = setup(t);
  s.link.use(dest(fake));
  await s.connected();
  const o = s.link.offer(ROOM, 'hello');
  return { ...s, fake, posts, o };
}

test('FND-011: the Hub saved the post and the connection dropped before its answer: unknown', async (t) => {
  const { link, posts, o } = await postHub(t, (conn, f, posts) => { posts.push(f.args); conn.close(1011); });
  const r = await link.confirm(o.id);
  assert.deepEqual([r.ok, r.code, r.offer.room], [false, 'unknown', ROOM]);
  await pause(150);
  assert.equal(posts.length, 1, 'not posted again by itself');
});

test('FND-011: the Hub never kept the post and the connection dropped: unknown as well', async (t) => {
  const { link, posts, o } = await postHub(t, (conn) => conn.close(1011));
  const r = await link.confirm(o.id);
  assert.deepEqual([r.ok, r.code], [false, 'unknown']);
  assert.equal(posts.length, 0);
});

test('FND-011: an explicit refusal is refused, not unknown', async (t) => {
  const { link, o } = await postHub(t, (conn, f) => conn.send({ t: 'res', rid: f.rid, ok: false, error: { code: 'too_long', message: 'text too long' } }));
  const r = await link.confirm(o.id);
  assert.deepEqual([r.ok, r.code], [false, 'refused']);
});

test('FND-011: a confirmed post is ok, with its seq', async (t) => {
  const { link, posts, o } = await postHub(t, (conn, f, posts) => { posts.push(f.args); conn.send({ t: 'res', rid: f.rid, ok: true, data: { seq: 11 } }); });
  const r = await link.confirm(o.id);
  assert.deepEqual([r.ok, r.seq, posts.length], [true, 11, 1]);
});

test('FND-011: not connected at the yes: never sent', async (t) => {
  const { link, o, fake, posts } = await postHub(t, (conn, f, posts) => posts.push(f.args));
  link.client().stop();
  const r = await link.confirm(o.id);
  assert.deepEqual([r.ok, r.code, posts.length], [false, 'offline', 0]);
  void fake;
});
