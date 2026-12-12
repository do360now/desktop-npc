const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../src/core/frames.js');

// A synthetic RGBA frame: fill(x, y) -> gray value 0-255.
function image(width, height, fill) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const v = fill(x, y), i = (y * width + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = v;
    data[i + 3] = 255;
  }
  return { data, width, height };
}

// Deterministic noise in [-amp, amp].
function noisy(fill, amp, seed = 1) {
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  return (x, y) => Math.max(0, Math.min(255, fill(x, y) + Math.round((rnd() * 2 - 1) * amp)));
}

const desk = (x, y) => (x < 80 && y > 40 ? 60 : 180); // a dark shape on a light wall

test('thumb() is 16x16 grayscale block averages', () => {
  const t = F.thumb(image(160, 120, (x) => (x < 80 ? 0 : 200)));
  assert.equal(t.length, 256);
  assert.equal(t[0], 0);
  assert.equal(t[15], 200);
  assert.equal(t[16 * 15 + 7], 0);
  assert.equal(t[16 * 15 + 8], 200);
});

test('thumb() weighs colour like luminance', () => {
  const data = new Uint8ClampedArray([255, 0, 0, 255]);
  assert.equal(F.thumb({ data, width: 1, height: 1 })[0], 76);
});

test('webcam noise and slight flicker do not count as a change', () => {
  const a = F.thumb(image(160, 120, noisy(desk, 20, 1)));
  const b = F.thumb(image(160, 120, noisy((x, y) => desk(x, y) + 4, 20, 2)));
  assert.ok(F.difference(a, b) < F.THRESHOLD, `diff ${F.difference(a, b)}`);
  assert.equal(F.changed(a, b), false);
});

test('someone leaving the desk is a change', () => {
  const here = F.thumb(image(160, 120, desk));
  const gone = F.thumb(image(160, 120, () => 180));
  assert.ok(F.changed(here, gone));
});

test('the lights going off is a change', () => {
  assert.ok(F.changed(F.thumb(image(160, 120, desk)), F.thumb(image(64, 48, () => 10))));
});

test('missing thumbnails always differ', () => {
  assert.equal(F.difference(null, [1]), Infinity);
  assert.ok(F.changed(undefined, [1]));
});

test('decide(): user turns always send; ticks only on change or after 5 minutes', () => {
  let t = 0;
  const frames = F.create({ now: () => t });
  const still = F.thumb(image(160, 120, desk));
  const moved = F.thumb(image(160, 120, () => 180));

  assert.deepEqual([frames.decide('tick', still).send, frames.decide('tick', still).why], [true, 'first']);
  frames.sent(still);
  t = 60_000;
  assert.equal(frames.decide('tick', still).send, false);
  assert.equal(frames.decide('back', still).send, false);
  assert.equal(frames.decide('typed', still).why, 'user');
  assert.equal(frames.decide('heard', still).send, true);
  assert.equal(frames.decide('tick', moved).why, 'changed');
  t = F.RESEND_AFTER;
  assert.equal(frames.decide('tick', still).why, 'stale');
  frames.sent(still);
  t += 1000;
  assert.equal(frames.decide('tick', still).send, false);
  frames.reset();
  assert.equal(frames.decide('tick', still).why, 'first');
});
