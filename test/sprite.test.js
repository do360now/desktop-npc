const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/sprite.js');

const at = (buf, x, y) => Array.from(buf.slice((y * S.W + x) * 4, (y * S.W + x) * 4 + 4)).join(',');
const differs = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) !== 0;
// standing still, no bob, at 64x80 (PS1 2.5D): head top body row at y = 8 (outline at y = 7)
const LENS = [32, 14]; // a front lens pixel (lit centre of the lens, not the glint)
const SCOPE = [42, 12]; // the front scope light (not its glint)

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

// ---- S16: moods and postures ----
const LENS_BOX = { x: 26, y: 10, w: 12, h: 9 }; // the front lens housing, standing still
const lensPixels = (buf) => {
  const out = [];
  for (let y = LENS_BOX.y; y < LENS_BOX.y + LENS_BOX.h; y++) for (let x = LENS_BOX.x; x < LENS_BOX.x + LENS_BOX.w; x++) out.push(at(buf, x, y));
  return out.join('|');
};

test('every mood renders in every facing, and every mood changes the front lens', () => {
  for (const mood of S.MOODS) {
    for (const dir of ['front', 'back', 'left', 'right']) assert.equal(S.draw({ dir, mood, status: {} }).length, S.W * S.H * 4);
  }
  const neutral = lensPixels(S.draw({ status: {} }));
  const seen = new Set([neutral]);
  for (const mood of S.MOODS.filter((m) => m !== 'neutral')) {
    const lens = lensPixels(S.draw({ mood, status: {} }));
    assert.notEqual(lens, neutral, mood);
    seen.add(lens);
  }
  assert.equal(seen.size, S.MOODS.length, 'each mood looks different');
  for (const dir of ['left', 'right']) {
    for (const mood of ['happy', 'sleepy', 'surprised', 'concerned']) assert.ok(differs(S.draw({ dir }), S.draw({ dir, mood })), `${dir} ${mood}`);
  }
});

test('mood shapes the lens, health still colours it', () => {
  assert.ok(differs(S.draw({ mood: 'happy', status: { health: 'ok' } }), S.draw({ mood: 'happy', status: { health: 'offline' } })));
  assert.ok(differs(S.draw({ mood: 'happy' }), S.draw({ mood: 'happy', lensGlow: 1 })));
});

test('neutral, no look, no pose flags: Ai-01 looks as before', () => {
  assert.ok(!differs(S.draw({}), S.draw({ mood: 'neutral', look: 0, held: false, seated: false, dim: false })));
});

test('the lens glances left and right, mirrored correctly in the side views', () => {
  const front = [-1, 0, 1].map((look) => lensPixels(S.draw({ look, status: {} })));
  assert.equal(new Set(front).size, 3);
  // from the side, looking where it faces moves the highlight; left and right agree
  assert.ok(differs(S.draw({ dir: 'right', look: 0 }), S.draw({ dir: 'right', look: 1 })));
  assert.ok(differs(S.draw({ dir: 'left', look: 0 }), S.draw({ dir: 'left', look: -1 })));
});

test('held and seated poses render and differ from standing', () => {
  for (const dir of ['front', 'back', 'left', 'right']) {
    const stand = S.draw({ dir });
    for (const pose of [{ held: true }, { held: true, sway: 1 }, { seated: true }, { seated: true, dim: true }]) {
      const buf = S.draw({ dir, ...pose });
      assert.equal(buf.length, S.W * S.H * 4);
      assert.ok(differs(stand, buf), `${dir} ${JSON.stringify(pose)}`);
    }
  }
  // dangling swings its feet; sitting lowers the head by SEAT pixels
  assert.ok(differs(S.draw({ held: true, sway: -1 }), S.draw({ held: true, sway: 1 })));
  const headTop = (buf) => { for (let y = 0; y < S.H; y++) if (at(buf, 32, y).endsWith(',255')) return y; return -1; };
  assert.equal(headTop(S.draw({ seated: true })) - headTop(S.draw({})), S.SEAT);
  // dimmed lens while resting
  assert.notEqual(at(S.draw({ seated: true, status: {} }), LENS[0], LENS[1] + S.SEAT), at(S.draw({ seated: true, dim: true, status: {} }), LENS[0], LENS[1] + S.SEAT));
});

test('props (S18): the clock and the envelope show in the claw from the front and sides', () => {
  assert.deepEqual(S.PROPS, ['clock', 'envelope']);
  const RED = '226,58,64,255';
  const count = (buf, rgba) => { let n = 0; for (let i = 0; i < buf.length; i += 4) if (`${buf[i]},${buf[i + 1]},${buf[i + 2]},${buf[i + 3]}` === rgba) n++; return n; };
  for (const prop of S.PROPS) {
    for (const dir of ['front', 'left', 'right']) {
      for (const pose of [{}, { walking: true, frame: 1 }, { jumping: true }, { held: true }, { seated: true }]) {
        const plain = S.draw({ dir, ...pose });
        const holding = S.draw({ dir, ...pose, prop });
        assert.equal(holding.length, S.W * S.H * 4);
        assert.ok(differs(plain, holding), `${prop} ${dir} ${JSON.stringify(pose)}`);
        assert.ok(count(holding, RED) > count(plain, RED), `${prop} ${dir}: its red bells or seal show`);
      }
    }
    // from behind the body hides it; the arm still bends forward to hold it
    S.draw({ dir: 'back', prop });
  }
  // the side views mirror each other
  const right = S.draw({ dir: 'right', prop: 'clock' }), left = S.draw({ dir: 'left', prop: 'clock' });
  for (let y = 0; y < S.H; y++) for (let x = 0; x < S.W; x++) assert.equal(at(left, x, y), at(right, S.W - 1 - x, y));
  // an unknown prop draws nothing extra
  assert.ok(!differs(S.draw({ prop: 'sword' }), S.draw({})));
});

// ---- S20b: 64x80 ----
test('the art is 64x80, stands on the bottom row, and CHAR_H runs from the head top to it', () => {
  assert.equal(S.W, 64); assert.equal(S.H, 80); assert.equal(S.RES, 2);
  const buf = S.draw({});
  const solidRow = (y) => { for (let x = 0; x < S.W; x++) if (buf[(y * S.W + x) * 4 + 3]) return true; return false; };
  assert.ok(solidRow(S.FOOT_Y), 'the outline under the soles is the bottom row');
  assert.equal(S.FOOT_Y, S.H - 1);
  // the head's first body row (under its 1-px outline)
  let top = 0; while (!at(buf, 32, top).endsWith(',255')) top++;
  assert.equal(S.H - (top + 1), S.CHAR_H);
});

test('hard pixels only: every pixel is fully on or fully off, in every pose', () => {
  for (const dir of ['front', 'back', 'left', 'right']) {
    for (const pose of [{}, { walking: true, frame: 1 }, { jumping: true }, { waving: true, frame: 1 }, { held: true, sway: -1 }, { seated: true }, { prop: 'clock' }, { prop: 'envelope', breathe: true }, { mood: 'surprised', status: { sensing: true, thinking: true, t: 3 } }]) {
      const buf = S.draw({ dir, ...pose });
      for (let i = 3; i < buf.length; i += 4) assert.ok(buf[i] === 0 || buf[i] === 255, `${dir} ${JSON.stringify(pose)}`);
    }
  }
});

test('draw(pose, 1) still gives the old 32x40 art (16-px icons)', () => {
  const small = S.draw({ status: {} }, 1);
  assert.equal(small.length, (S.W / 2) * (S.H / 2) * 4);
  const at1 = (x, y) => Array.from(small.slice((y * 32 + x) * 4, (y * 32 + x) * 4 + 4)).join(',');
  assert.equal(at1(21, 9), at(S.draw({ status: {} }), ...SCOPE)); // same scope colour
  assert.equal(at1(21, 9 - 1).endsWith(',255'), true);
});

test('the tray icon crop shows brain health: amber lens when offline', () => {
  // main.js trayIcon(): the 32x40 art (res 1), a 20x20 crop from (6, 5)
  const artW = S.W / S.RES;
  const amber = (pose) => {
    const px = S.draw(pose, 1);
    let n = 0;
    for (let y = 5; y < 25; y++) for (let x = 6; x < 26; x++) {
      const i = (y * artW + x) * 4;
      if (px[i] === 0xff && px[i + 1] === 0xad && px[i + 2] === 0x33 && px[i + 3] === 255) n++;
    }
    return n;
  };
  assert.equal(amber({ dir: 'front', status: { sensing: false, health: 'ok', t: S.STEPS / 2 } }), 0);
  assert.equal(amber({ dir: 'front', status: { sensing: false, health: 'limited', t: S.STEPS / 2 } }), 0);
  assert.ok(amber({ dir: 'front', status: { sensing: false, health: 'offline', t: S.STEPS / 2 } }) > 0);
  assert.ok(amber({ dir: 'front', status: { sensing: true, health: 'offline', t: S.STEPS / 2 } }) > 0);
});
