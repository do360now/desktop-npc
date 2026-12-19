// The internal event bus (S20).
const test = require('node:test');
const assert = require('node:assert/strict');
const Bus = require('../src/core/bus.js');
const Activity = require('../src/core/activity.js');

const quiet = () => Bus.create({ log: () => {} });

test('handlers run in subscription order and get the payload', () => {
  const bus = quiet();
  const seen = [];
  bus.on('input', (p) => seen.push(['a', p.kind]));
  bus.on('input', (p) => seen.push(['b', p.kind]));
  assert.equal(bus.emit('input', { id: 1, kind: 'typed', at: 5 }), 2);
  assert.deepEqual(seen, [['a', 'typed'], ['b', 'typed']]);
});

test('events of one type never reach handlers of another', () => {
  const bus = quiet();
  let n = 0;
  bus.on('reply', () => n++);
  bus.emit('input', { id: 1, kind: 'tick' });
  assert.equal(n, 0);
});

test('off() unsubscribes only that handler, and twice is harmless', () => {
  const bus = quiet();
  const seen = [];
  const fn = (p) => seen.push(p.id);
  const off1 = bus.on('state', fn);
  bus.on('state', fn); // the same function twice: two subscriptions
  off1();
  off1();
  bus.emit('state', { id: 7 });
  assert.deepEqual(seen, [7]);
  assert.equal(bus.count('state'), 1);
});

test('a handler may unsubscribe during emit; the rest still run this time', () => {
  const bus = quiet();
  const seen = [];
  const off = bus.on('speech', () => { seen.push('first'); off(); });
  bus.on('speech', () => seen.push('second'));
  bus.emit('speech', {});
  bus.emit('speech', {});
  assert.deepEqual(seen, ['first', 'second', 'second']);
});

test('a throwing handler is caught, logged and never breaks the others', () => {
  const logged = [];
  const bus = Bus.create({ log: (type, error) => logged.push([type, error.message]) });
  const seen = [];
  bus.on('reminder', () => { throw new Error('boom'); });
  bus.on('reminder', (p) => seen.push(p.id));
  assert.doesNotThrow(() => bus.emit('reminder', { id: 'r1', fired: true }));
  assert.deepEqual(seen, ['r1']);
  assert.deepEqual(logged, [['reminder', 'boom']]);
});

test('even a throwing logger does not break emit', () => {
  const bus = Bus.create({ log: () => { throw new Error('logger down'); } });
  let n = 0;
  bus.on('input', () => { throw new Error('x'); });
  bus.on('input', () => n++);
  assert.doesNotThrow(() => bus.emit('input', {}));
  assert.equal(n, 1);
});

test('each handler gets its own copy of the payload', () => {
  const bus = quiet();
  const payload = { id: 1, ok: true };
  bus.on('reply', (p) => { p.ok = false; });
  let seen;
  bus.on('reply', (p) => { seen = p.ok; });
  bus.emit('reply', payload);
  assert.equal(seen, true);
  assert.equal(payload.ok, true);
});

test('unknown event types are refused (a typo would go nowhere)', () => {
  const bus = quiet();
  assert.throws(() => bus.on('replies', () => {}), /unknown bus event/);
  assert.throws(() => bus.emit('inptu', {}), /unknown bus event/);
  assert.throws(() => bus.on('input', 'not a function'), TypeError);
  assert.deepEqual(Bus.TYPES, ['input', 'reply', 'state', 'speech', 'reminder', 'hub', 'desk', 'screen', 'click', 'email']);
});

test('the result of an approved email can be emitted even with no subscribers', () => {
  const bus = quiet();
  assert.equal(bus.emit('email', { ok: true, class: 'sent' }), 0);
  assert.equal(bus.emit('email', { ok: false, class: 'auth' }), 0);
});

test('onChange emits a snapshot only when a field changed', () => {
  const bus = quiet();
  const seen = [];
  bus.on('state', (s) => seen.push(s));
  const update = Bus.onChange(bus, 'state');
  const base = { presence: 'here', brain: 'ok', listen: 'off', listening: false, camera: false, present: true };
  assert.equal(update(base), true);
  assert.equal(update({ ...base }), false);
  assert.equal(update({ ...base, listen: 'ptt' }), true);
  assert.equal(update({ ...base, listen: 'ptt' }), false);
  assert.deepEqual(seen.map((s) => s.listen), ['off', 'ptt']);
});

test('the activity panel as a subscriber records replies as S11 expects', () => {
  const bus = quiet();
  const log = Activity.createLog({ now: () => 3000 });
  const off = Activity.subscribe(bus, log);
  bus.emit('reply', {
    id: 'r1', ok: false, code: 'rate', ms: 1234, role: 'idle', provider: 'ollama', model: 'qwen3:1.7b',
    actions: ['wave'], mood: undefined, kind: 'tick', at: 1000, image: false, clip: false, inTokens: 10, outTokens: 2,
  });
  bus.emit('reply', {
    id: 'r2', ok: true, code: null, ms: 50, role: 'main', provider: 'claude', model: 'x',
    actions: [], mood: 'happy', kind: 'typed', at: 2000, image: true, clip: true, inTokens: null, outTokens: null,
  });
  const [ok, bad] = log.list();
  assert.deepEqual(Object.keys(ok).sort(), [...Activity.FIELDS].sort()); // id, actions, mood dropped
  assert.equal(bad.code, 'rate');
  assert.equal(bad.kind, 'tick');
  assert.equal(bad.role, 'idle');
  assert.equal(bad.ms, 1234);
  assert.equal(ok.code, null);
  assert.equal(ok.image, true);
  assert.equal(ok.clip, true);
  assert.deepEqual(log.totals().day, { calls: 2, failures: 1, images: 1, tokens: 12 });
  off();
  bus.emit('reply', { id: 'r3', ok: true, kind: 'typed' });
  assert.equal(log.size, 2);
});

test('a hub notice shows as hub, a reminder kind as "other" in the activity list', () => {
  const bus = quiet();
  const log = Activity.createLog();
  Activity.subscribe(bus, log);
  bus.emit('reply', { id: 'h', ok: true, kind: 'hub', at: 1 });
  bus.emit('reply', { id: 'r', ok: true, kind: 'reminder', at: 2 });
  assert.deepEqual(log.list().map((e) => e.kind), ['other', 'hub']);
});

test('a post to a hub room (S22) is listed by room, never its text, and is not a brain call', () => {
  const bus = quiet();
  const log = Activity.createLog();
  Activity.subscribe(bus, log);
  bus.emit('hub', { state: 'connected' }); // connection changes are not listed
  bus.emit('hub', { room: 'ai-01-features', seq: 9, posted: true, ok: true, ms: 120, text: 'secret words' });
  const [entry] = log.list();
  assert.equal(log.size, 1);
  assert.equal(entry.kind, 'post');
  assert.equal(entry.model, 'ai-01-features');
  assert.equal(entry.ok, true);
  assert.ok(!JSON.stringify(entry).includes('secret'));
  assert.equal(log.totals().day.calls, 0);
});
