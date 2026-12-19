// The speech sequencer (src/core/speech.js): S03's acceptance cases as unit tests.
const test = require('node:test');
const assert = require('node:assert/strict');
const { create, CANCEL_DELAY_MS, SILENCE_MS } = require('../src/core/speech.js');

// A harness with fake time and recording effects. `advance` moves the clock and runs
// every timer that came due, awaiting the async run() they start.
function harness() {
  const calls = [];
  const state = { busy: false, now: 0 };
  const timers = new Map();
  let nextHandle = 1;
  let wakeGate = null; // when set, wake() waits on this promise
  let lastHooks = null;
  const deps = {
    now: () => state.now,
    setTimeout: (fn, ms) => { const h = nextHandle++; timers.set(h, { fn, at: state.now + ms }); return h; },
    clearTimeout: (h) => { timers.delete(h); },
    isBusy: () => state.busy,
    cancel: () => { calls.push(['cancel']); }, // busy stays as the test set it: Chromium can still report true right after cancel()
    wake: async () => { calls.push(['wake']); if (wakeGate) await wakeGate; },
    speak: async (text, hooks) => { lastHooks = hooks; calls.push(['speak', text, hooks.isCurrent()]); },
    onEvent: (what) => calls.push(['log', what]),
  };
  const seq = create(deps);
  const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
  const advance = async (ms) => {
    state.now += ms;
    const due = [...timers.entries()].filter(([, t]) => t.at <= state.now).sort((a, b) => a[1].at - b[1].at);
    for (const [h, t] of due) { timers.delete(h); await t.fn(); }
    await flush();
  };
  const spoken = () => calls.filter((c) => c[0] === 'speak').map((c) => c[1]);
  return { seq, calls, state, advance, flush, spoken, get lastHooks() { return lastHooks; }, setWakeGate: (p) => { wakeGate = p; } };
}

test('idle: no cancel, no delay, speaks at once', async () => {
  const h = harness();
  h.seq.say('warm'); await h.flush(); // the very first sentence wakes the device
  h.calls.length = 0;
  h.state.now = 1000;
  h.seq.say('hi');
  await h.flush();
  assert.deepEqual(h.calls.filter((c) => c[0] !== 'log'), [['speak', 'hi', true]]);
});

test('busy: cancel once, and speak only after the cancel delay', async () => {
  const h = harness();
  h.seq.say('warm'); await h.flush();
  await h.advance(1000);
  h.state.busy = true;
  h.seq.say('next');
  await h.flush();
  assert.deepEqual(h.calls.filter((c) => c[0] === 'cancel').length, 1);
  assert.deepEqual(h.spoken(), ['warm'], 'nothing speaks in the same instant as the cancel');
  await h.advance(CANCEL_DELAY_MS - 1);
  assert.deepEqual(h.spoken(), ['warm']);
  await h.advance(1);
  assert.deepEqual(h.spoken(), ['warm', 'next']);
});

test('a newer sentence inside the delay window: the old one never speaks', async () => {
  const h = harness();
  h.seq.say('warm'); await h.flush();
  await h.advance(1000);
  h.state.busy = true;
  h.seq.say('old');
  h.seq.say('new'); // still busy: another cancel, a new timer, the old timer dropped
  await h.advance(CANCEL_DELAY_MS + 10);
  assert.deepEqual(h.spoken(), ['warm', 'new']);
});

test('stop inside the delay window: nothing ever speaks later', async () => {
  const h = harness();
  h.seq.say('warm'); await h.flush();
  await h.advance(1000);
  h.state.busy = true;
  h.seq.say('old');
  h.seq.stop();
  await h.advance(10000);
  assert.deepEqual(h.spoken(), ['warm']);
  assert.equal(h.calls.filter((c) => c[0] === 'cancel').length, 2); // at say() and at stop()
});

test('stop while busy cancels at once; stop while idle does not cancel', async () => {
  const h = harness();
  h.seq.say('warm'); await h.flush();
  h.calls.length = 0;
  h.seq.stop();
  assert.equal(h.calls.filter((c) => c[0] === 'cancel').length, 0, 'idle: no cancel');
  h.state.busy = true;
  h.seq.stop();
  assert.equal(h.calls.filter((c) => c[0] === 'cancel').length, 1, 'busy: cancelled');
});

test('after SILENCE_MS of quiet the device wakes before the sentence; before it, not', async () => {
  const h = harness();
  h.seq.say('warm'); await h.flush();
  h.calls.length = 0;
  await h.advance(SILENCE_MS); // exactly at the threshold: not yet
  h.seq.say('edge');
  await h.flush();
  assert.deepEqual(h.calls.filter((c) => c[0] === 'wake'), []);
  h.calls.length = 0;
  await h.advance(SILENCE_MS + 1); // now past it since the last sentence
  h.seq.say('later');
  await h.flush();
  assert.deepEqual(h.calls.filter((c) => c[0] !== 'log').map((c) => c[0]), ['wake', 'speak']);
});

test('replaced while the device wakes: the stale sentence never starts', async () => {
  const h = harness();
  h.seq.say('warm'); await h.flush();
  await h.advance(SILENCE_MS + 1);
  let release;
  h.setWakeGate(new Promise((r) => { release = r; }));
  h.seq.say('stale');
  h.seq.say('fresh'); // both are stuck in wake(); the first is now superseded
  release();
  await h.flush();
  assert.deepEqual(h.spoken(), ['warm', 'fresh']);
});

test('hooks.isCurrent() turns false once the sentence was stopped', async () => {
  const h = harness();
  h.seq.say('warm'); await h.flush();
  await h.advance(1000);
  h.seq.say('x');
  await h.flush();
  assert.equal(h.lastHooks.isCurrent(), true);
  h.seq.stop();
  assert.equal(h.lastHooks.isCurrent(), false);
});

// N2: onvoice and onsettled, for the turn timeline.
const ear = () => { const heard = []; return { heard, hooks: { onvoice: () => heard.push('voice'), onsettled: () => heard.push('settled') } }; };

test('onsettled comes once: at the first real start, or at the end without one', async () => {
  const h = harness();
  const a = ear();
  const origin = h.seq.say('a', a.hooks);
  assert.equal(origin, 1);
  assert.deepEqual(a.heard, [], 'not inside say()');
  await h.flush();
  assert.deepEqual(a.heard, ['settled'], 'ended, never started');
  h.lastHooks.onvoice(); // a straggler
  h.seq.stop();
  assert.equal(a.heard.filter((x) => x === 'settled').length, 1);
});

test('a start is told before it is settled, and not once the sentence was replaced or stopped', async () => {
  for (const end of ['say', 'stop', null]) {
    let hooks, finish;
    const seq = create({ now: () => 0, setTimeout, clearTimeout, isBusy: () => false, cancel() {}, wake: async () => {},
      speak: (_t, k) => { hooks = hooks || k; return new Promise((r) => { finish = finish || r; }); } });
    const a = ear();
    seq.say('a', a.hooks);
    for (let i = 0; i < 5; i++) await Promise.resolve();
    if (end) seq[end]('b');
    assert.deepEqual(a.heard, end ? ['settled'] : []);
    hooks.onvoice();
    hooks.onvoice();
    finish();
    await new Promise(setImmediate);
    assert.deepEqual(a.heard.filter((x) => x === 'settled'), ['settled']);
    assert.equal(a.heard[0], end ? 'settled' : 'voice');
    if (end) assert.ok(!a.heard.includes('voice'));
  }
});

test('replaced or stopped before it was ever asked of the engine: settled', async () => {
  for (const end of ['say', 'stop']) {
    const h = harness();
    h.seq.say('warm'); await h.flush();
    h.state.busy = true;
    const a = ear();
    h.seq.say('old', a.hooks);
    h.seq[end]('new');
    assert.deepEqual(a.heard, ['settled']);
    await h.advance(CANCEL_DELAY_MS * 2);
    assert.ok(!h.spoken().includes('old'));
    assert.deepEqual(a.heard, ['settled']);
  }
});

test('an engine that fails is settled, and a hook that throws breaks nothing', async () => {
  const boom = () => { throw new Error('hook'); };
  let fail;
  const seq = create({ now: () => 0, setTimeout, clearTimeout, isBusy: () => false, cancel() {}, wake: async () => {},
    speak: (_t, k) => { k.onvoice(); return fail ? Promise.reject(new Error('engine')) : Promise.resolve(); } });
  assert.equal(seq.say('a', { onvoice: boom, onsettled: boom }), 1);
  await new Promise(setImmediate);
  seq.stop();
  fail = true;
  const a = ear();
  const lost = [];
  const keep = process.listeners('unhandledRejection');
  process.removeAllListeners('unhandledRejection');
  process.on('unhandledRejection', (e) => lost.push(e.message));
  seq.say('b', a.hooks);
  await new Promise(setImmediate);
  await new Promise(setImmediate);
  process.removeAllListeners('unhandledRejection');
  for (const l of keep) process.on('unhandledRejection', l);
  assert.deepEqual(a.heard, ['voice', 'settled']);
  assert.deepEqual(lost, ['engine'], 'the failure is reported as before');
});
