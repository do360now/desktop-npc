const test = require('node:test');
const assert = require('node:assert/strict');
const { health, describe } = require('../src/core/status.js');

test('health from the breaker state', () => {
  assert.equal(health({ ok: true, failures: 0, code: null, suspended: false }), 'ok');
  assert.equal(health({ ok: false, failures: 1, code: 'auth', suspended: true }), 'offline');
  assert.equal(health({ ok: false, failures: 2, code: 'unreachable', suspended: false }), 'offline');
  assert.equal(health({ ok: false, failures: 1, code: 'rate', suspended: false }), 'limited');
  assert.equal(health({ ok: false, failures: 3, code: 'server', suspended: false }), 'limited');
  assert.equal(health(undefined), 'ok');
});

test('the hover line names the senses and the brain', () => {
  assert.equal(describe({ listen: true, camera: true, health: 'offline', code: 'unreachable' }),
    'Listening · Camera on · Brain: not responding (click to retry)');
  assert.equal(describe({ health: 'ok' }), 'Mic and camera off · Brain: ok');
  assert.equal(describe({ camera: true, health: 'ok', thinking: true }), 'Camera on · Thinking...');
  assert.equal(describe({ health: 'limited', code: 'rate' }), 'Mic and camera off · Brain: rate limited (click to retry)');
  assert.equal(describe({ health: 'limited', code: 'scrambled' }), 'Mic and camera off · Brain: having trouble (click to retry)');
  assert.equal(describe({ health: 'offline', code: 'auth', retrying: true }), 'Mic and camera off · Brain: trying again...');
});
