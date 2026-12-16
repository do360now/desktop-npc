// S27b (FND-012): bounded connecting. A fake socket and a fake clock: every failure of a
// connection (an error with no close, no welcome in time, an error then a close) ends in
// exactly one retry; stop leaves no timer; a refused token stays refused.
// Simulated destinations only: nothing here opens a network connection.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHub, CONNECT_TIMEOUT_MS } = require('../src/hub.js');

const TOKEN = 'secret-token';

function fakes() {
  const sockets = [];
  class WS {
    constructor(url) { this.url = url; this.sent = []; this.closed = 0; sockets.push(this); }
    send(s) { this.sent.push(JSON.parse(s)); }
    close() { this.closed++; }
    // what a real socket would do
    open() { this.onopen?.(); }
    frame(f) { this.onmessage?.({ data: JSON.stringify(f) }); }
    error() { this.onerror?.({}); }
    shut(code = 1006) { this.onclose?.({ code }); }
  }
  let next = 0;
  const timers = new Map(); // id -> { fn, ms }
  const clock = {
    setTimeout: (fn, ms) => { const id = ++next; timers.set(id, { fn, ms }); return id; },
    clearTimeout: (id) => { timers.delete(id); },
    random: () => 0.5,
  };
  // Run the one timer of this length (the deadline or the retry).
  const fire = (ms) => {
    const hit = [...timers].filter(([, t]) => t.ms === ms);
    assert.equal(hit.length, 1, `one timer of ${ms} ms`);
    timers.delete(hit[0][0]);
    hit[0][1].fn();
  };
  const states = [];
  const h = createHub({ url: 'http://hub.test:3300', token: TOKEN, store: { load: () => ({ seq: 7 }), save() {} }, WebSocket: WS, ...clock, onState: (s) => states.push(s.state) });
  return { h, sockets, timers, fire, states };
}

const retries = (timers) => [...timers.values()].filter((t) => t.ms !== CONNECT_TIMEOUT_MS);

test('FND-012: an error with no close event schedules one retry', () => {
  const { h, sockets, timers } = fakes();
  h.start();
  sockets[0].error();
  assert.equal(h.state().state, 'waiting');
  assert.equal(h.state().code, 'unreachable');
  assert.equal(timers.size, 1, 'one timer: the retry; the deadline is gone');
  assert.equal(retries(timers).length, 1);
  assert.equal(sockets[0].closed, 1, 'the failed socket is closed');
  h.stop();
  assert.equal(timers.size, 0);
});

test('FND-012: a socket that opens but never welcomes gives up at the deadline and retries once', () => {
  const { h, sockets, timers, fire } = fakes();
  h.start();
  sockets[0].open();
  assert.equal(sockets[0].sent[0].t, 'hello');
  assert.equal(h.state().state, 'connecting');
  fire(CONNECT_TIMEOUT_MS);
  assert.equal(h.state().state, 'waiting');
  assert.equal(h.state().code, 'unreachable');
  assert.equal(sockets[0].closed, 1);
  assert.equal(timers.size, 1);
  sockets[0].shut(); // the close that follows our own close(): retired, nothing more
  sockets[0].frame({ t: 'welcome', seq: 9 }); // a late welcome: retired too
  assert.equal(timers.size, 1);
  assert.equal(h.state().state, 'waiting');
  h.stop();
});

test('FND-012: a socket that never opens at all also gives up at the deadline', () => {
  const { h, timers, fire } = fakes();
  h.start();
  fire(CONNECT_TIMEOUT_MS);
  assert.equal(h.state().state, 'waiting');
  assert.equal(timers.size, 1);
  h.stop();
});

test('FND-012: an error followed by a close schedules one retry, not two', () => {
  const { h, sockets, timers } = fakes();
  h.start();
  sockets[0].error();
  sockets[0].shut();
  assert.equal(timers.size, 1);
  assert.equal(h.state().state, 'waiting');
  h.stop();
});

test('FND-012: an error then a close after the welcome: one retry, as "closed"', () => {
  const { h, sockets, timers } = fakes();
  h.start();
  sockets[0].open();
  sockets[0].frame({ t: 'welcome', seq: 9, addr: 'a@b' });
  assert.equal(h.state().state, 'connected');
  assert.equal(timers.size, 0, 'the welcome clears the deadline');
  sockets[0].error();
  sockets[0].shut();
  assert.equal(h.state().code, 'closed');
  assert.equal(timers.size, 1);
  h.stop();
});

test('FND-012: the retry connects again, with its own deadline', () => {
  const { h, sockets, timers, fire } = fakes();
  h.start();
  sockets[0].error();
  const [retry] = retries(timers);
  fire(retry.ms);
  assert.equal(sockets.length, 2);
  assert.equal(h.state().state, 'connecting');
  assert.deepEqual([...timers.values()].map((t) => t.ms), [CONNECT_TIMEOUT_MS]);
  h.stop();
});

test('FND-012: stop while connecting leaves no timer, and the old socket schedules none later', () => {
  const { h, sockets, timers } = fakes();
  h.start();
  sockets[0].open();
  h.stop();
  assert.equal(timers.size, 0);
  sockets[0].error?.();
  sockets[0].shut();
  assert.equal(timers.size, 0);
  assert.equal(h.state().state, 'stopped');
});

test('FND-012: a refused token stays refused: no retry, no deadline', () => {
  const { h, sockets, timers } = fakes();
  h.start();
  sockets[0].open();
  sockets[0].frame({ t: 'error', code: 'unauthorized' });
  sockets[0].shut(4001);
  assert.equal(h.state().state, 'unauthorized');
  assert.equal(timers.size, 0);
  h.stop();
});

test('FND-012: a refusal close with no error frame is still a refusal', () => {
  const { h, sockets, timers } = fakes();
  h.start();
  sockets[0].open();
  sockets[0].shut(4001);
  assert.equal(h.state().state, 'unauthorized');
  assert.equal(timers.size, 0);
});
