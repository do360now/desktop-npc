const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../src/core/audiofx.js');
const S = require('../src/sprite.js');

test('robot character 0 is the plain voice; more adds more of every part', () => {
  const p0 = A.robotParams(0);
  assert.equal(p0.dry, 1);
  assert.equal(p0.wet, 0);
  const p3 = A.robotParams(0.3), p7 = A.robotParams(0.7), p1 = A.robotParams(1);
  assert.ok(p3.wet < p7.wet && p7.wet < p1.wet);
  assert.ok(p3.dry > p7.dry && p1.dry > 0, 'the dry voice never vanishes');
  assert.ok(p1.ring < 1, 'ring modulation stays a part of the mix');
  for (const p of [p0, p3, p7, p1]) {
    assert.ok(p.ringHz >= 30 && p.ringHz <= 60);
    assert.ok(p.delayMs >= 15 && p.delayMs <= 30);
    assert.ok(p.feedback < 0.4, 'low feedback: no ringing on');
    assert.equal(p.low, 300);
    assert.equal(p.high, 3400);
  }
});

test('robot amounts out of range or junk are clamped', () => {
  assert.deepEqual(A.robotParams(-2), A.robotParams(0));
  assert.deepEqual(A.robotParams(5), A.robotParams(1));
  assert.deepEqual(A.robotParams('lots'), A.robotParams(0));
});

test('rms of a block', () => {
  assert.equal(A.rms(new Float32Array(8)), 0);
  assert.equal(A.rms(Float32Array.from([0.5, -0.5, 0.5, -0.5])), 0.5);
  assert.equal(A.rms(null), 0);
});

test('the mouth opens above the threshold and closes only well below it (hysteresis)', () => {
  const m = A.createMouth();
  let t = 0;
  const step = (level) => m.update(level, (t += 0.1));
  assert.equal(step(0.01), false);
  assert.equal(step(A.MOUTH.open + 0.01), true);
  assert.equal(step((A.MOUTH.open + A.MOUTH.close) / 2), true, 'between the thresholds it stays open');
  assert.equal(step(A.MOUTH.close / 2), false);
  assert.equal(step((A.MOUTH.open + A.MOUTH.close) / 2), false, 'and stays closed until it is loud again');
});

test('the mouth stays open a moment, so short syllables show', () => {
  const m = A.createMouth();
  assert.equal(m.update(0.2, 1.0), true);
  assert.equal(m.update(0, 1.02), true);
  assert.equal(m.update(0, 1.0 + A.MOUTH.hold + 0.01), false);
  m.update(0.2, 2); m.reset();
  assert.equal(m.open, false);
});

test('the glow comes in a few steps from 0 to 1', () => {
  assert.equal(A.glowFor(0), 0);
  assert.equal(A.glowFor(1), 1);
  const seen = new Set();
  for (let l = 0; l <= 0.3; l += 0.002) seen.add(A.glowFor(l));
  assert.equal(seen.size, A.GLOW_STEPS);
  for (const g of seen) assert.ok(g >= 0 && g <= 1);
});

test('the level follower rises at once and falls smoothly', () => {
  assert.equal(A.follow(0.1, 0.3, 0.016), 0.3);
  const down = A.follow(0.3, 0, 0.016);
  assert.ok(down < 0.3 && down > 0);
  assert.equal(A.follow(0.3, 0, 1), 0);
});

test('every effect is short', () => {
  for (const name of ['arrive', 'wave', 'jump', 'blip', 'offline']) {
    const len = A.effectLength(name);
    assert.ok(len > 0 && len <= 0.4, `${name}: ${len}`);
  }
  assert.equal(A.effectLength('nope'), 0);
});

test('effects only when on, never while the microphone listens, not back to back', () => {
  const base = { enabled: true, listening: false, userSpeaking: false, now: 10, lastAt: -Infinity };
  assert.equal(A.effectAllowed(base), true);
  assert.equal(A.effectAllowed({ ...base, enabled: false }), false);
  assert.equal(A.effectAllowed({ ...base, listening: true }), false);
  assert.equal(A.effectAllowed({ ...base, userSpeaking: true }), false);
  assert.equal(A.effectAllowed({ ...base, lastAt: 9.9 }), false);
  assert.equal(A.effectAllowed({ ...base, lastAt: 9 }), true);
  // S15: the listening cue may play on an open microphone, but still not over the user
  assert.equal(A.effectAllowed({ ...base, listening: true, cue: true }), true);
  assert.equal(A.effectAllowed({ ...base, listening: true, cue: true, userSpeaking: true }), false);
  assert.equal(A.effectAllowed({ ...base, listening: true, cue: true, enabled: false }), false);
  assert.ok(A.EFFECTS.listen);
});

test('the lens glow brightens the current health colour', () => {
  const [lx, ly] = S.ANCHORS.LENS; // a lit lens pixel at full size
  const at = (buf) => Array.from(buf.slice((ly * S.W + lx) * 4, (ly * S.W + lx) * 4 + 4)).join(',');
  for (const health of ['ok', 'offline']) {
    const dim = at(S.draw({ status: { health }, lensGlow: 0 }));
    const mid = at(S.draw({ status: { health }, lensGlow: 0.5 }));
    const full = at(S.draw({ status: { health }, lensGlow: 1 }));
    assert.notEqual(dim, mid);
    assert.notEqual(mid, full);
    assert.equal(dim, at(S.draw({ status: { health } })), 'glow 0 looks like the lens at rest');
    assert.equal(full, at(S.draw({ status: { health }, mouth: true })), 'full glow is the talking flash');
  }
});
