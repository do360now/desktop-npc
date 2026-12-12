const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/core/pixels.js');
const { CHAR_H } = require('../src/sprite.js');

const whole = (v) => Math.abs(v - Math.round(v)) < 1e-9;

test('basePx is a whole number of at least 2 for common monitors and scales', () => {
  // screen.height is in CSS pixels: the device height is screen.height * dpr
  for (const h of [900, 1080, 1440, 2160]) {
    for (const dpr of [1, 1.25, 1.5, 1.75, 2]) {
      const px = P.basePx(Math.round(h / dpr) * dpr, CHAR_H);
      assert.ok(Number.isInteger(px) && px >= 2, `${h}p @${dpr}: ${px}`);
    }
  }
  assert.equal(P.basePx(1080, CHAR_H), 2); // S20b: 64x80 art, same size on screen as the old 32x40 at 4
  assert.equal(P.basePx(2160, CHAR_H), 4);
  assert.equal(P.basePx(600, CHAR_H), 2);
});

test('snapScale gives whole device pixels per art pixel at every depth', () => {
  for (const base of [2, 3, 4, 5, 8]) {
    for (let s = 0.12; s <= 1; s += 0.01) {
      const d = P.snapScale(s, base);
      assert.ok(whole(d * base), `scale ${s} base ${base}: ${d * base}`);
      assert.ok(d * base >= 1);
      assert.ok(Math.abs(d - s) <= 0.5 / base + 1e-9 || d * base === 1);
    }
    assert.equal(P.snapScale(1, base), 1);
  }
});

test('drawPx (S20b): whole, never smaller than shown, exact at full size', () => {
  for (const base of [2, 3, 4, 5, 8]) {
    assert.equal(P.drawPx(1, base), base);
    assert.equal(P.drawPx(1 - 1e-12, base), base);
    for (let s = 0.12; s <= 1; s += 0.01) {
      const k = P.drawPx(s, base);
      assert.ok(Number.isInteger(k) && k >= 1);
      assert.ok(k >= s * base - 1e-6, `scale ${s} base ${base}`);
      assert.ok(k < s * base + 1 || k === 1);
    }
  }
});

test('snap lands on the device-pixel grid', () => {
  for (const dpr of [1, 1.25, 1.5, 2]) {
    for (let v = -3; v < 500; v += 0.37) {
      const s = P.snap(v, dpr);
      assert.ok(whole(s * dpr), `v ${v} dpr ${dpr}`);
      assert.ok(Math.abs(s - v) <= 0.5 / dpr + 1e-9);
    }
  }
});
