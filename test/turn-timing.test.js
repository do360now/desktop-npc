// The turn timeline (src/core/turn-timing.js), N1: how long each accepted turn waited,
// watched beside the real turn manager with a fake clock. Nothing here sends or speaks.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Turns = require('../src/core/turns.js');
const { create, OUTCOMES, KINDS, MAX_PRESENTING } = require('../src/core/turn-timing.js');

const typed = (text) => ({ kind: 'typed', text });
const heard = (text) => ({ kind: 'heard', text });
const tick = { kind: 'tick', text: '30' };
const answer = (say) => ({ ok: true, say, actions: [], next: 30 });
const failure = { ok: false, say: 'Something went wrong inside me. Try again?', actions: [] };

// The turn manager with the timeline beside it, wired as N2 will wire npc.js.
// After every call, all the events, decisions and results so far must be as they were: the
// timeline may write nothing onto them (ask() copies the event into the IPC call). They are
// not frozen, because a write to a frozen object fails silently here.
function rig(options = {}) {
  const r = { at: 0, decisions: [] };
  const turns = Turns.create();
  const time = create({ clock: () => r.at, ...options });
  const given = []; // [object, copy of it]
  const keep = (x) => { if (x && typeof x === 'object') given.push([x, structuredClone(x)]); return x; };
  const log = (d) => { r.decisions.push(structuredClone(d)); return keep(d); };
  const watched = (call) => {
    const back = call();
    for (const [x, copy] of given) assert.deepEqual(x, copy, 'the timeline wrote onto something it was given');
    return back;
  };
  return Object.assign(r, {
    turns,
    time,
    user(event) { const d = log(turns.user(keep(event))); watched(() => time.user(event, d)); return d; },
    tick(event) { const s = log(turns.tick(keep(event))); watched(() => time.tick(s)); return s; },
    dispatch(id) { watched(() => time.dispatched(id)); },
    // returns { d, turn }: the decision, and the number to present under (or null)
    settle(id, result) { const d = log(turns.settle(id, keep(result))); return { d, turn: watched(() => time.settled(id, result, d)) }; },
    cancelTick() { const d = log(turns.cancelTick()); watched(() => time.interrupted(d)); return d; },
    clear() { const d = log(turns.clear()); watched(() => time.cleared()); return d; },
  });
}
const outcomes = (r) => r.time.samples().map((s) => `${s.kind}:${s.outcome}`);

test('the plan\'s case: accept 0, dispatch 400, reply 950, display 1000, audio 1100', () => {
  const r = rig();
  const { start } = r.user(typed('hi'));
  r.at = 400; r.dispatch(start.id);
  r.at = 950; const { turn } = r.settle(start.id, answer('Hello'));
  r.at = 1000; r.time.shown(turn);
  r.at = 1100; r.time.voiced(turn);
  assert.deepEqual(r.time.samples(), [], 'not a sample until it is done');
  r.at = 5000; r.time.done(turn);
  assert.deepEqual(r.time.samples(), [{
    kind: 'typed', outcome: 'replied', finished: true, words: true,
    waitedMs: 0, queueMs: 400, roundTripMs: 550, displayMs: 1000, speechMs: 1100,
  }]);
  assert.equal(r.time.open(), 0);
});

test('a queued input: begun and dispatched are separate, the quiet wait lies between', () => {
  const r = rig();
  const one = r.user(typed('one')).start;
  r.dispatch(one.id);
  r.at = 100; assert.equal(r.user(typed('two')).queued, true);
  r.at = 300; const a = r.settle(one.id, answer('first'));
  r.at = 310; r.time.shown(a.turn);
  r.at = 2000; r.time.done(a.turn); // the first reply has been heard
  r.at = 2100; r.dispatch(a.d.start.id);
  r.at = 2600; const b = r.settle(a.d.start.id, answer('second'));
  r.at = 2700; r.time.shown(b.turn); r.time.done(b.turn);
  const [first, second] = r.time.samples();
  assert.deepEqual([first.displayMs, first.speechMs], [310, null]);
  assert.deepEqual(second, {
    kind: 'typed', outcome: 'replied', finished: true, words: true,
    waitedMs: 200, queueMs: 2000, roundTripMs: 500, displayMs: 2600, speechMs: null,
  });
});

test('a tick interrupted by the user closes; its late answer touches nothing', () => {
  const r = rig();
  const slow = r.tick(tick);
  r.dispatch(slow.id);
  r.at = 50; const d = r.user(typed('hi'));
  assert.equal(d.cancel, slow.id);
  assert.deepEqual(outcomes(r), ['tick:interrupted']);
  r.at = 60; assert.equal(r.settle(slow.id, answer('late')).turn, null);
  r.at = 70; r.dispatch(slow.id); // and a late dispatch
  r.at = 80; r.dispatch(d.start.id);
  r.at = 180; const { turn } = r.settle(d.start.id, answer('Hello'));
  r.time.done(turn);
  assert.deepEqual(outcomes(r), ['tick:interrupted', 'typed:replied']);
  assert.equal(r.time.samples()[1].queueMs, 30);
  assert.equal(r.time.samples()[1].roundTripMs, 100);
});

test('newer speech replaces waiting speech, seen from the timeline\'s own waiting turn', () => {
  const r = rig();
  const one = r.user(typed('one')).start;
  r.at = 10; r.user(heard('first words'));
  r.at = 20; r.user(heard('second words'));
  assert.deepEqual(outcomes(r), ['heard:replaced']);
  assert.equal(r.time.samples()[0].finished, false);
  r.at = 100; const a = r.settle(one.id, answer('x'));
  r.at = 120; r.dispatch(a.d.start.id);
  const b = r.settle(a.d.start.id, answer('y'));
  r.time.done(b.turn);
  const last = r.time.samples().at(-1);
  assert.deepEqual([last.kind, last.waitedMs, last.queueMs], ['heard', 80, 100], 'counted from the newer words');
});

test('a refused input leaves no turn and no sample, and the waiting typed turn stays', () => {
  const r = rig();
  const one = r.user(typed('one')).start;
  r.at = 10; r.user(typed('two'));
  r.at = 20; assert.equal(r.user(typed('three')).accepted, false);
  r.at = 30; assert.equal(r.user(heard('words')).accepted, false);
  assert.equal(r.time.open(), 2);
  assert.deepEqual(r.time.samples(), []);
  r.at = 100; const a = r.settle(one.id, answer(''));
  r.dispatch(a.d.start.id);
  r.time.done(r.settle(a.d.start.id, answer('')).turn);
  assert.equal(r.time.samples()[0].queueMs, 90, 'the second message, not a refused one');
});

test('a skipped tick is nothing', () => {
  const r = rig();
  r.user(typed('one'));
  assert.equal(r.tick(tick), null);
  assert.equal(r.time.open(), 1);
  assert.deepEqual(r.time.samples(), []);
});

test('reset between queue and dispatch: clear closes turns that never reach settle', () => {
  const r = rig();
  const one = r.user(typed('one')).start;
  r.dispatch(one.id);
  r.user(typed('two'));
  r.at = 100; const a = r.settle(one.id, answer('first'));
  r.user(typed('three')); // waits behind two, which waits for quiet
  r.time.done(a.turn);
  r.at = 150; r.clear();
  assert.equal(r.time.open(), 0);
  assert.deepEqual(outcomes(r), ['typed:replied', 'typed:cancelled', 'typed:cancelled']);
  const [, two, three] = r.time.samples();
  assert.deepEqual([two.waitedMs, two.queueMs], [100, null], 'begun, never dispatched');
  assert.deepEqual([three.waitedMs, three.queueMs], [null, null], 'never begun');
  // the late callbacks of the cleared turns change nothing, also not the next turn
  const fresh = r.user(typed('again')).start;
  r.dispatch(a.d.start.id);
  r.settle(a.d.start.id, answer('late'));
  r.at = 400; r.dispatch(fresh.id);
  r.time.done(r.settle(fresh.id, answer('')).turn);
  assert.equal(r.time.samples().length, 4);
  assert.equal(r.time.samples()[3].queueMs, 250);
});

test('clear with a request out: cancelled, whatever its kind', () => {
  for (const begin of [(r) => r.user(typed('hi')), (r) => r.tick(tick)]) {
    const r = rig();
    begin(r);
    r.clear();
    r.clear();
    assert.deepEqual(r.time.samples().map((s) => s.outcome), ['cancelled']);
  }
});

test('a reply already in is closed by its own done, also after clear', () => {
  const r = rig();
  const { start } = r.user(typed('hi'));
  r.dispatch(start.id);
  r.at = 100; const { turn } = r.settle(start.id, answer('Hello'));
  r.at = 120; r.time.shown(turn);
  r.clear();
  assert.deepEqual([r.time.samples().length, r.time.open()], [0, 1]);
  r.at = 900; r.time.done(turn, 'suppressed');
  r.time.voiced(turn); r.time.shown(turn); r.time.done(turn);
  assert.deepEqual(r.time.samples(), [{
    kind: 'typed', outcome: 'replied', finished: true, words: true,
    waitedMs: 0, queueMs: 0, roundTripMs: 100, displayMs: 120, speechMs: null,
  }]);
});

test('a reply cleared before any of it showed is not shown; one that still shows is replied', () => {
  for (const [shows, outcome, displayMs] of [[false, 'suppressed', null], [true, 'replied', 300]]) {
    const r = rig();
    const { turn } = r.settle(r.user(typed('hi')).start.id, answer('Hello'));
    r.clear();
    r.at = 300;
    if (shows) r.time.shown(turn);
    r.time.done(turn, 'suppressed');
    const [s] = r.time.samples();
    assert.deepEqual([s.outcome, s.displayMs, r.time.open()], [outcome, displayMs, 0]);
  }
});

test('a duplicate settlement counts once', () => {
  const r = rig();
  const { start } = r.user(typed('hi'));
  r.dispatch(start.id);
  r.at = 100; const { turn } = r.settle(start.id, answer('Hello'));
  r.at = 200; assert.equal(r.settle(start.id, answer('Hello')).turn, null);
  r.time.done(turn); r.time.done(turn);
  assert.equal(r.time.samples().length, 1);
  assert.equal(r.time.samples()[0].roundTripMs, 100);
});

test('play:true with ok:false is a failed turn, not a valid reply', () => {
  const r = rig();
  const { start } = r.user(typed('hi'));
  r.dispatch(start.id);
  r.at = 100; const { d, turn } = r.settle(start.id, failure);
  assert.equal(d.play, true, 'the failure line is still shown');
  assert.equal(turn, null, 'but there is no reply to time');
  const [s] = r.time.samples();
  assert.deepEqual([s.outcome, s.roundTripMs, s.displayMs], ['failed', null, null]);
});

test('stale and aborted results close their turn, and the waiting one still starts', () => {
  for (const [result, outcome] of [[{ ok: false, stale: true }, 'stale'], [{ ok: false, aborted: true }, 'cancelled'], [null, 'failed']]) {
    const r = rig();
    const one = r.user(typed('one')).start;
    r.at = 10; r.user(typed('two'));
    r.at = 50; const a = r.settle(one.id, result);
    assert.equal(a.turn, null);
    assert.deepEqual(outcomes(r), [`typed:${outcome}`]);
    r.at = 60; r.dispatch(a.d.start.id);
    r.time.done(r.settle(a.d.start.id, answer('')).turn);
    assert.equal(r.time.samples()[1].queueMs, 50);
  }
});

test('a waiting turn starts from cancelTick as well as from settle', () => {
  for (const kind of ['hub', 'back']) {
    const r = rig();
    const bg = r.tick({ kind, text: 'x' });
    r.dispatch(bg.id);
    r.at = 100; r.user(typed('A'));
    r.at = 400; const c = r.cancelTick();
    assert.deepEqual(outcomes(r), [`${kind}:interrupted`]);
    r.at = 410; r.dispatch(c.start.id);
    r.settle(bg.id, answer('late summary'));
    r.at = 500; r.time.done(r.settle(c.start.id, answer('')).turn);
    const a = r.time.samples()[1];
    assert.deepEqual([a.kind, a.waitedMs, a.queueMs, a.roundTripMs], ['typed', 300, 310, 90]);
    assert.equal(r.time.samples().length, 2);
  }
});

test('cancelTick leaves a user turn alone', () => {
  const r = rig();
  r.user(typed('hi'));
  r.cancelTick();
  assert.equal(r.time.open(), 1);
  assert.deepEqual(r.time.samples(), []);
});

test('a silent reply ends with done and has no display or audio, not zero', () => {
  const r = rig();
  const { start } = r.user(typed('wave'));
  r.dispatch(start.id);
  r.at = 100; const { turn } = r.settle(start.id, answer(''));
  assert.equal(r.time.open(), 1, 'open until done');
  r.time.done(turn);
  const [s] = r.time.samples();
  assert.deepEqual([s.outcome, s.finished, s.displayMs, s.speechMs], ['replied', true, null, null]);
});

test('a hidden reply is suppressed, unless something of it was shown', () => {
  for (const [show, outcome] of [[false, 'suppressed'], [true, 'replied']]) {
    const r = rig();
    const { turn } = r.settle(r.user(typed('hi')).start.id, answer('Hello'));
    if (show) r.time.shown(turn);
    r.time.done(turn, 'suppressed');
    assert.equal(r.time.samples()[0].outcome, outcome);
  }
});

test('only the first display and the first audio count', () => {
  const r = rig();
  const { turn } = r.settle(r.user(typed('hi')).start.id, answer('Hello'));
  r.at = 10; r.time.voiced(turn); r.at = 20; r.time.shown(turn);
  r.at = 90; r.time.voiced(turn); r.time.shown(turn);
  r.time.done(turn);
  assert.deepEqual([r.time.samples()[0].speechMs, r.time.samples()[0].displayMs], [10, 20]);
});

test('a first reading that fails is not filled in by a later callback', () => {
  const r = rig();
  const { turn } = r.settle(r.user(typed('hi')).start.id, answer('Hello'));
  r.at = NaN; r.time.shown(turn);
  r.at = 90; r.time.shown(turn); r.time.done(turn);
  assert.equal(r.time.samples()[0].displayMs, null);
});

test('reversed, infinite and non-numeric readings give null, never a number', () => {
  for (const bad of [-1, Infinity, -Infinity, NaN, '500', null, undefined, 5n, {}]) {
    const r = rig();
    const { start } = r.user(typed('hi'));
    r.at = bad; r.dispatch(start.id);
    r.at = 200; const { turn } = r.settle(start.id, answer('Hello'));
    r.at = 300; r.time.shown(turn); r.time.done(turn);
    const [s] = r.time.samples();
    assert.deepEqual([s.queueMs, s.displayMs], [null, 300], String(bad));
    assert.equal(s.roundTripMs, null, String(bad));
  }
  const r = rig(); // a clock that steps back
  r.at = 500; const { start } = r.user(typed('hi'));
  r.at = 100; r.dispatch(start.id);
  r.time.done(r.settle(start.id, answer('')).turn);
  assert.equal(r.time.samples()[0].queueMs, null);
});

test('a reading that went backwards is dropped, not used for the next interval', () => {
  const r = rig();
  r.at = 500; const { start } = r.user(typed('hi'));
  r.at = 100; r.dispatch(start.id);
  r.at = 600; const { turn } = r.settle(start.id, answer('Hello'));
  r.at = 550; r.time.shown(turn); // after accepted, but before the reply
  r.at = 700; r.time.voiced(turn); r.time.done(turn);
  const [s] = r.time.samples();
  assert.deepEqual([s.queueMs, s.roundTripMs, s.displayMs, s.speechMs], [null, null, null, 200]);
});

test('a silent reply, words never shown and an unreadable display can be told apart', () => {
  const run = (say, show, how) => {
    const r = rig();
    const { turn } = r.settle(r.user(typed('hi')).start.id, answer(say));
    if (show) { r.at = NaN; r.time.shown(turn); }
    r.time.done(turn, how);
    const [s] = r.time.samples();
    assert.equal(s.displayMs, null);
    return [s.outcome, s.words];
  };
  assert.deepEqual(run('', false), ['replied', false], 'silent');
  assert.deepEqual(run('  ', false), ['replied', false], 'silent');
  assert.deepEqual(run(undefined, false), ['replied', false], 'silent');
  assert.deepEqual(run('Hello', false, 'suppressed'), ['suppressed', true], 'never shown');
  assert.deepEqual(run('Hello', true, 'suppressed'), ['replied', true], 'shown, not measured');
});

test('an async observer that fails is caught too', async () => {
  const seen = [];
  const note = (e) => seen.push(e);
  process.on('unhandledRejection', note);
  try {
    const r = rig({ onSample: async () => { throw new Error('no'); } });
    r.user(typed('hi')); r.clear();
    await new Promise((done) => setImmediate(() => setImmediate(done)));
    assert.deepEqual(seen, []);
    assert.equal(r.time.samples().length, 1);
  } finally { process.off('unhandledRejection', note); }
});

test('two finite readings whose difference overflows give null', () => {
  const r = rig();
  r.at = -Number.MAX_VALUE; const { start } = r.user(typed('hi'));
  r.at = Number.MAX_VALUE; r.dispatch(start.id);
  r.clear();
  assert.equal(r.time.samples()[0].queueMs, null);
});

// Everything the turn manager can be asked, in one run; returns what it decided.
function everything(r) {
  const t1 = r.tick(tick); r.dispatch(t1.id);
  const one = r.user(typed('one')); r.at += 10;
  r.settle(t1.id, answer('late'));
  r.dispatch(one.start.id);
  r.user(heard('a')); r.user(heard('b')); r.user(typed('refused')); r.at += 10;
  const s1 = r.settle(one.start.id, answer('first'));
  r.time.shown(s1.turn); r.time.voiced(s1.turn); r.time.done(s1.turn);
  r.settle(one.start.id, answer('again'));
  r.user(typed('two')); r.clear();
  r.dispatch(s1.d.start.id); r.settle(s1.d.start.id, answer('late'));
  const hub = r.tick({ kind: 'hub', text: 'x' });
  r.user(typed('three')); r.at += 10;
  const c = r.cancelTick(); r.dispatch(c.start.id);
  const s2 = r.settle(c.start.id, failure); r.time.done(s2.turn);
  r.settle(hub.id, { ok: false, aborted: true });
  const last = r.user(heard('bye')); r.settle(last.start.id, { ok: false, stale: true });
  return r.decisions;
}

test('on, off, with a failing clock or a failing observer: the same decisions', () => {
  const plain = everything(Object.assign(rig(), {}));
  const boom = () => { throw new Error('no'); };
  const off = rig({ enabled: false, clock: boom });
  assert.deepEqual(everything(off), plain);
  assert.deepEqual([off.time.samples(), off.time.open()], [[], 0], 'off keeps nothing');

  const badClock = rig({ clock: boom });
  assert.deepEqual(everything(badClock), plain);
  assert.ok(badClock.time.samples().length > 0);
  for (const s of badClock.time.samples()) for (const [k, v] of Object.entries(s)) if (k.endsWith('Ms')) assert.equal(v, null);

  const badObserver = rig({ onSample: boom });
  assert.deepEqual(everything(badObserver), plain);
  assert.ok(badObserver.time.samples().length > 0);

  const none = rig({ clock: 'not a function', onSample: 'nor this' });
  assert.deepEqual(everything(none), plain);
});

test('nonsense from a caller never throws', () => {
  const time = create({ clock: () => 0 });
  for (const x of [undefined, null, 7, 'x', {}, { start: {} }, { accepted: true, start: null }]) {
    for (const call of [() => time.user(x, x), () => time.tick(x), () => time.dispatched(x), () => time.settled(x, x, x),
      () => time.interrupted(x), () => time.shown(x), () => time.voiced(x), () => time.done(x, x)]) assert.doesNotThrow(call);
  }
  time.cleared();
  assert.equal(time.open(), 0);
});

test('nothing written or said, and no id, gets into a sample; no timing number onto an event', () => {
  const secret = 'PRIVATE-words';
  const seen = [];
  const r = rig({ onSample: (s) => seen.push(s) });
  const event = { kind: 'typed', text: secret };
  const d = r.turns.user(event);
  const turn0 = r.time.user(event, d);
  assert.equal(typeof turn0, 'number');
  assert.deepEqual(event, { kind: 'typed', text: secret });
  assert.deepEqual(Object.keys(d.start).sort(), ['after', 'event', 'id']);
  assert.equal(d.start.event, event);
  const result = { ...answer(secret), error: { code: secret } };
  const before = structuredClone(result);
  const { turn } = r.settle(d.start.id, result);
  assert.equal(turn, turn0, 'the number given at acceptance');
  assert.deepEqual(result, before);
  r.time.done(turn, secret);
  r.tick({ kind: secret, text: secret }); r.clear();
  assert.doesNotMatch(JSON.stringify([seen, r.time.samples()]), /PRIVATE/);
  assert.equal(seen.length, 2);
  for (const s of seen) {
    assert.deepEqual(Object.keys(s), ['kind', 'outcome', 'finished', 'words', 'waitedMs', 'queueMs', 'roundTripMs', 'displayMs', 'speechMs']);
    assert.ok(KINDS.includes(s.kind) && OUTCOMES.includes(s.outcome));
  }
});

test('an observer or reader cannot change the kept samples', () => {
  const r = rig({ onSample: (s) => { s.outcome = 'x'; } });
  r.user(typed('hi')); r.clear();
  r.time.samples().length = 0;
  assert.throws(() => { 'use strict'; r.time.samples()[0].outcome = 'x'; }, TypeError);
  assert.deepEqual(outcomes(r), ['typed:cancelled']);
});

test('samples and open turns are bounded', () => {
  const r = rig({ max: 5 });
  for (let i = 0; i < 20; i++) { r.user(heard(String(i))); r.clear(); }
  assert.equal(r.time.samples().length, 5);
  // replies whose done never comes: the oldest are closed, unfinished
  const p = rig();
  for (let i = 0; i < 50; i++) p.settle(p.user(typed('hi')).start.id, answer('x'));
  assert.equal(p.time.open(), MAX_PRESENTING);
  assert.equal(p.time.samples().length, 50 - MAX_PRESENTING);
  assert.ok(p.time.samples().every((s) => s.outcome === 'replied' && !s.finished));
  for (const max of [0, -1, NaN, Infinity, 'x']) {
    const q = rig({ max });
    for (let i = 0; i < 300; i++) { q.user(typed('hi')); q.clear(); }
    assert.equal(q.time.samples().length, 200, `max ${max}: the default`);
  }
});

test('it also loads with a <script> tag, as the renderer will', () => {
  const self = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/core/turn-timing.js'), 'utf8'), { self });
  assert.equal(typeof self.NpcTurnTiming.create, 'function');
});

test("'suppressed' for a reply with nothing to say: nothing was hidden", () => {
  const t = create({ clock: () => 0 });
  const turns = Turns.create();
  const event = { kind: 'typed', text: 'x' };
  const d = turns.user(event);
  t.user(event, d);
  const result = { ok: true, say: '' };
  t.done(t.settled(d.start.id, result, turns.settle(d.start.id, result)), 'suppressed');
  assert.equal(t.samples()[0].outcome, 'replied');
});

// ---- N3: switched on and off while turns are going on ----
test('off from the start, switched on later: only whole turns are measured', () => {
  const r = rig({ enabled: false });
  const a = r.user(typed('before')); // asked while off
  r.dispatch(a.start.id);
  r.time.enable(true);
  r.user(typed('queued')); // accepted while on, behind a turn the timeline never saw
  r.at = 400;
  const { d, turn } = r.settle(a.start.id, answer('Old'));
  assert.equal(turn, null);
  r.at = 600; r.dispatch(d.start.id);
  r.at = 900; const b = r.settle(d.start.id, answer('New'));
  r.time.shown(b.turn); r.time.done(b.turn);
  assert.deepEqual(r.time.samples().map((s) => [s.outcome, s.waitedMs, s.queueMs, s.roundTripMs]), [['replied', 400, 600, 300]]);
  assert.equal(r.time.open(), 0);
});

test('switched on during a tick: a user turn waiting behind it is measured when quiet drops the tick', () => {
  const r = rig({ enabled: false });
  const a = r.tick({ kind: 'hub', text: '' });
  r.dispatch(a.id);
  r.time.enable(true);
  r.user(typed('queued'));
  r.at = 50; const d = r.cancelTick();
  r.dispatch(d.start.id);
  const b = r.settle(d.start.id, answer('Yes'));
  r.time.done(b.turn);
  assert.deepEqual(r.time.samples().map((s) => [s.kind, s.outcome, s.queueMs]), [['typed', 'replied', 50]]);
});

test('a reply still being told when it is switched off and on is not taken for a later turn', () => {
  const r = rig();
  const a = r.user(typed('one'));
  r.dispatch(a.start.id);
  const old = r.settle(a.start.id, answer('One')).turn;
  r.time.enable(false);
  assert.deepEqual([r.time.open(), r.time.samples()], [0, []]);
  r.time.enable(true);
  const b = r.user(typed('two'));
  r.dispatch(b.start.id);
  const now = r.settle(b.start.id, answer('Two')).turn;
  assert.notEqual(now, old);
  r.at = 70; r.time.shown(old); r.time.voiced(old); r.time.done(old);
  assert.deepEqual(r.time.samples(), []);
  r.at = 90; r.time.shown(now); r.time.done(now);
  assert.deepEqual(r.time.samples().map((s) => [s.displayMs, s.speechMs]), [[90, null]]);
});

test('being told on again changes nothing; only true switches it on', () => {
  const r = rig();
  const a = r.user(typed('one'));
  r.time.enable(true);
  r.dispatch(a.start.id);
  r.time.done(r.settle(a.start.id, answer('One')).turn);
  r.time.enable(true);
  assert.equal(r.time.samples().length, 1);
  for (const not of [undefined, 1, 'yes']) {
    r.time.enable(true); r.time.enable(not);
    r.user(typed('x')); r.clear();
    assert.equal(r.time.samples().length, 0);
  }
});

test('an answer that made no sense is invalid, any other failure failed', () => {
  const r = rig();
  for (const error of [{ code: 'scrambled' }, { code: 'rate' }, undefined]) {
    const a = r.user(typed('x'));
    r.dispatch(a.start.id);
    r.settle(a.start.id, { ...failure, error });
  }
  assert.deepEqual(outcomes(r), ['typed:invalid', 'typed:failed', 'typed:failed']);
});
