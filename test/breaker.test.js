const test = require('node:test');
const assert = require('node:assert/strict');
const { create, CAP } = require('../src/core/breaker.js');

const fail = (code, retryAfter) => ({ ok: false, say: 'x', error: { code, retryAfter } });
const ok = { ok: true, say: '', actions: [], next: 30 };
const middle = () => 0.5; // no jitter

test('starts fine', () => {
  assert.deepEqual(create().state(), { ok: true, failures: 0, code: null, suspended: false });
});

test('consecutive failures back off exponentially up to the cap', () => {
  const b = create({ random: middle });
  const waits = [];
  for (let i = 0; i < 8; i++) waits.push(b.report(fail('unreachable')).wait);
  assert.deepEqual(waits, [30, 60, 120, 240, 480, 900, 900, 900]);
  assert.equal(b.state().failures, 8);
});

test('jitter stays within +-20%', () => {
  assert.equal(create({ random: () => 0 }).report(fail('timeout')).wait, 24);
  const high = create({ random: () => 0.999999 }).report(fail('timeout')).wait;
  assert.ok(high > 35.9 && high <= 36);
  const b = create({ random: () => 0.999999 });
  for (let i = 0; i < 10; i++) b.report(fail('server'));
  assert.ok(b.report(fail('server')).wait <= CAP * 1.2);
});

test('a rate limit with retryAfter waits at least that long', () => {
  assert.equal(create({ random: middle }).report(fail('rate', 600)).wait, 600);
  assert.equal(create({ random: middle }).report(fail('rate', 5)).wait, 30, 'never shorter than the backoff');
  assert.equal(create({ random: middle }).report(fail('rate')).wait, 30, 'no retryAfter: plain backoff');
});

test('auth and model errors suspend ticks until reset', () => {
  for (const code of ['auth', 'model']) {
    const b = create();
    const got = b.report(fail(code));
    assert.equal(got.wait, Infinity);
    assert.equal(got.suspended, true);
    assert.equal(got.code, code);
    assert.deepEqual(b.reset(), { ok: true, failures: 0, code: null, suspended: false });
  }
});

test('one success resets everything', () => {
  const b = create({ random: middle });
  b.report(fail('server'));
  b.report(fail('auth'));
  const got = b.report(ok);
  assert.equal(got.wait, null);
  assert.deepEqual(b.state(), { ok: true, failures: 0, code: null, suspended: false });
  assert.equal(b.report(fail('server')).wait, 30, 'the backoff starts over');
});

test('a refusal is not a brain failure', () => {
  const b = create({ random: middle });
  b.report(fail('server'));
  assert.equal(b.report(fail('refusal')).wait, null);
  assert.equal(b.state().ok, true);
});

test('scrambled counts as a failure; a result with no code counts as a server error', () => {
  const b = create({ random: middle });
  assert.equal(b.report(fail('scrambled')).wait, 30);
  const got = b.report({ ok: false, say: 'Something went wrong inside me.' });
  assert.equal(got.code, 'server');
  assert.equal(got.wait, 60);
});
