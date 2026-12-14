// The turn manager (src/core/turns.js): S02's acceptance cases as unit tests.
const test = require('node:test');
const assert = require('node:assert/strict');
const { create, BUSY_NOTE } = require('../src/core/turns.js');

const tick = { kind: 'tick', text: '30' };
const typed = (text) => ({ kind: 'typed', text });
const heard = (text) => ({ kind: 'heard', text });
const answer = (say) => ({ ok: true, say, actions: [], next: 30 });

test('a tick starts when nothing is in flight, and is skipped otherwise', () => {
  const t = create();
  const first = t.tick(tick);
  assert.equal(first.event, tick);
  assert.equal(t.tick(tick), null);
  t.settle(first.id, answer(''));
  assert.ok(t.tick(tick));
});

test('typing during a slow tick cancels the tick and answers the user', () => {
  const t = create();
  const slowTick = t.tick(tick);
  const d = t.user(typed('hi'));
  assert.equal(d.accepted, true);
  assert.equal(d.cancel, slowTick.id);
  assert.equal(d.start.event.text, 'hi');
  // the tick's late answer (or its abort) is ignored; the user turn's plays
  assert.equal(t.settle(slowTick.id, answer('tick talk')).play, false);
  assert.equal(t.settle(slowTick.id, { ok: false, aborted: true }).play, false);
  assert.equal(t.settle(d.start.id, answer('Hello')).play, true);
});

test('two messages typed in a row while busy are both answered, in order', () => {
  const t = create();
  const one = t.user(typed('one')).start;
  const two = t.user(typed('two'));
  assert.deepEqual(two, { accepted: true, queued: true });
  assert.equal(t.tick(tick), null, 'no tick while a turn waits');
  const settled = t.settle(one.id, answer('first'));
  assert.equal(settled.play, true);
  assert.equal(settled.start.event.text, 'two');
  assert.equal(settled.start.after, true, 'it follows a reply');
  const last = t.settle(settled.start.id, answer('second'));
  assert.deepEqual(last, { play: true, start: null });
  assert.equal(t.busy(), false);
});

test('a third typed message while the slot is full is refused, with a note', () => {
  const t = create();
  t.user(typed('one'));
  t.user(typed('two'));
  const d = t.user(typed('three'));
  assert.deepEqual(d, { accepted: false, note: BUSY_NOTE });
  assert.equal(t.pending.text, 'two');
});

test('newer speech replaces queued speech; speech never displaces a typed turn', () => {
  const t = create();
  t.user(typed('one'));
  assert.equal(t.user(heard('first words')).queued, true);
  assert.equal(t.user(heard('second words')).queued, true);
  assert.equal(t.pending.text, 'second words');

  const u = create();
  u.user(typed('one'));
  u.user(typed('two'));
  assert.deepEqual(u.user(heard('words')), { accepted: false });
  assert.equal(u.pending.text, 'two');
});

test('speech while a tick thinks pre-empts the tick like typing does', () => {
  const t = create();
  const slowTick = t.tick(tick);
  const d = t.user(heard('hello there'));
  assert.equal(d.cancel, slowTick.id);
  assert.equal(d.start.event.kind, 'heard');
});

test('stale and aborted results never play, but the next turn still starts', () => {
  const t = create();
  const one = t.user(typed('one')).start;
  t.user(typed('two'));
  const d = t.settle(one.id, { ok: false, stale: true, say: '', actions: [] });
  assert.equal(d.play, false);
  assert.equal(d.start.event.text, 'two');
  assert.equal(t.settle(d.start.id, { ok: false, aborted: true }).play, false);
});

test('reset (or a brain switch) during a slow reply: reply ignored, queue cleared', () => {
  const t = create();
  const one = t.user(typed('one')).start;
  t.user(typed('two'));
  assert.deepEqual(t.clear(), { cancel: one.id });
  assert.equal(t.pending, null);
  assert.deepEqual(t.settle(one.id, answer('late')), { play: false, start: null });
  assert.deepEqual(t.clear(), { cancel: null });
});

test('dismiss and re-summon mid-request: the old reply does not play', () => {
  const t = create();
  const old = t.user(typed('one')).start;
  t.clear(); // leave()
  const fresh = t.user(typed('back again')).start;
  assert.notEqual(fresh.id, old.id);
  assert.equal(t.settle(old.id, answer('old')).play, false);
  assert.equal(t.inflight.id, fresh.id, 'the old answer did not end the new turn');
  assert.equal(t.settle(fresh.id, answer('new')).play, true);
});

test('abort racing completion: whichever lands first, it plays at most once', () => {
  for (const order of [['done', 'aborted'], ['aborted', 'done']]) {
    const t = create();
    const req = t.user(typed('hi')).start;
    const plays = order.map((what) => t.settle(req.id, what === 'done' ? answer('hi') : { ok: false, aborted: true }).play);
    assert.ok(plays.filter(Boolean).length <= 1, order.join(' then '));
    assert.equal(t.busy(), false);
  }
  // cancelled first (clear), then the answer lands: nothing plays
  const t = create();
  const req = t.user(typed('hi')).start;
  t.clear();
  assert.equal(t.settle(req.id, answer('hi')).play, false);
});

test('cancelTick (S08, user went away) drops a tick but never a user turn', () => {
  const t = create();
  assert.deepEqual(t.cancelTick(), { cancel: null, start: null });
  const slowTick = t.tick(tick);
  assert.deepEqual(t.cancelTick(), { cancel: slowTick.id, start: null });
  assert.equal(t.busy(), false);
  assert.equal(t.settle(slowTick.id, answer('late')).play, false);
  const d = t.user(typed('hi'));
  assert.deepEqual(t.cancelTick(), { cancel: null, start: null });
  assert.equal(t.settle(d.start.id, answer('Hello')).play, true);
});

// FND-010: a hub summary or a [back] greeting is not replaced by a user turn, so the
// user turn waits behind it. Cancelling it (quiet starts, or the user goes away) must
// start that waiting turn at once, and a late result of the cancelled request changes
// nothing: A runs exactly once, before B.
for (const kind of ['hub', 'back']) {
  for (const make of [typed, heard]) {
    test(`FND-010: ${make('').kind} A waiting behind a ${kind} turn starts when it is cancelled, once, before B`, () => {
      const t = create();
      const bg = t.tick({ kind, text: 'x' });
      const a = t.user(make('A'));
      assert.equal(a.queued, true, 'A waits behind the background turn');
      const c = t.cancelTick();
      assert.equal(c.cancel, bg.id);
      assert.ok(c.start, 'A is handed back to be sent now');
      assert.equal(c.start.event.text, 'A');
      assert.equal(c.start.after, false, 'no reply plays before it');
      assert.equal(t.pending, null);
      assert.deepEqual(t.inflight, { id: c.start.id, kind: make('').kind });
      // the cancelled request completes late: ignored, starts nothing
      assert.deepEqual(t.settle(bg.id, answer('late summary')), { play: false, start: null });
      // B comes after A
      const b = t.user(make('B'));
      assert.equal(b.start, undefined, 'B does not start ahead of A');
      assert.equal(b.queued, true);
      const doneA = t.settle(c.start.id, answer('answer to A'));
      assert.equal(doneA.play, true);
      assert.equal(doneA.start.event.text, 'B');
      assert.equal(t.settle(doneA.start.id, answer('answer to B')).play, true);
      assert.equal(t.busy(), false);
      // A was sent once: a second cancel finds nothing
      assert.deepEqual(t.cancelTick(), { cancel: null, start: null });
    });
  }
}

test('FND-010: cancelling a background turn with nothing waiting starts nothing', () => {
  const t = create();
  const bg = t.tick({ kind: 'hub', text: 'x' });
  assert.deepEqual(t.cancelTick(), { cancel: bg.id, start: null });
  assert.equal(t.busy(), false);
});
