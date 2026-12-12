const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/sprite.js');

const at = (buf, x, y) => Array.from(buf.slice((y * S.W + x) * 4, (y * S.W + x) * 4 + 4)).join(',');
const differs = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) !== 0;
// standing still, no bob: head top at y = 7
const LENS = [15, 9]; // a front lens pixel (lit part, not the highlight)
const SCOPE = [21, 9]; // the front scope light

test('draw returns a W x H RGBA buffer for every status and facing', () => {
  const statuses = [undefined, {}, { sensing: true, t: 3 }, { health: 'limited' }, { health: 'offline' }, { thinking: true, t: 5 }];
  for (const dir of ['front', 'back', 'left', 'right']) {
    for (const status of statuses) assert.equal(S.draw({ dir, status }).length, S.W * S.H * 4);
  }
});

test('the lens colour follows brain health', () => {
  const ok = S.draw({ status: { health: 'ok' } });
  const limited = S.draw({ status: { health: 'limited' } });
  const offline = S.draw({ status: { health: 'offline' } });
  assert.notEqual(at(ok, ...LENS), at(offline, ...LENS));
  assert.notEqual(at(ok, ...LENS), at(limited, ...LENS));
  assert.notEqual(at(limited, ...LENS), at(offline, ...LENS));
  for (const dir of ['left', 'right']) assert.ok(differs(S.draw({ dir }), S.draw({ dir, status: { health: 'offline' } })));
});

test('the scope light shows sensing, in every facing', () => {
  assert.notEqual(at(S.draw({ status: {} }), ...SCOPE), at(S.draw({ status: { sensing: true } }), ...SCOPE));
  for (const dir of ['back', 'left', 'right']) {
    assert.ok(differs(S.draw({ dir, status: {} }), S.draw({ dir, status: { sensing: true } })), dir);
  }
  // it breathes: two phases of the cycle differ
  assert.ok(differs(S.draw({ status: { sensing: true, t: 0 } }), S.draw({ status: { sensing: true, t: 4 } })));
});

test('the back shows only the sensing light, not health or thinking', () => {
  const plain = S.draw({ dir: 'back', status: {} });
  assert.ok(!differs(plain, S.draw({ dir: 'back', status: { health: 'offline', thinking: true, t: 2 } })));
});

test('thinking sweeps a scan line across the lens', () => {
  const still = S.draw({ status: {} });
  const a = S.draw({ status: { thinking: true, t: 1 } });
  const b = S.draw({ status: { thinking: true, t: 3 } });
  assert.ok(differs(still, a));
  assert.ok(differs(a, b));
});

test('without a status Ai-01 looks as before (plain red scope)', () => {
  assert.equal(at(S.draw({}), ...SCOPE), '226,58,64,255');
});
