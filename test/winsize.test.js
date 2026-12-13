const test = require('node:test');
const assert = require('node:assert/strict');
const { fit, MIN } = require('../src/core/winsize.js');

test('a window that fits opens at the size it asks for', () => {
  assert.deepEqual(fit({ width: 540, height: 860 }, { width: 1920, height: 1040 }), { width: 540, height: 860 });
});

test('a window taller than the work area is cut to it', () => {
  // a 1366x768 laptop with a 40 px taskbar
  assert.deepEqual(fit({ width: 540, height: 860 }, { width: 1366, height: 728 }), { width: 540, height: 728 });
  assert.deepEqual(fit({ width: 540, height: 860 }, { width: 480, height: 728.6 }), { width: 480, height: 728 });
});

test('an unknown or absurd work area does not shrink the window to nothing', () => {
  assert.deepEqual(fit({ width: 540, height: 860 }, undefined), { width: 540, height: 860 });
  assert.deepEqual(fit({ width: 540, height: 860 }, { width: 0, height: NaN }), { width: 540, height: 860 });
  assert.deepEqual(fit({ width: 540, height: 860 }, { width: 100, height: 100 }), { width: MIN, height: MIN });
});
