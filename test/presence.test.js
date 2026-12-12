// The presence reducer (src/core/presence.js): S08's thresholds as unit tests.
const test = require('node:test');
const assert = require('node:assert/strict');
const { create, SLOW_AFTER, AWAY_AFTER, BACK_AFTER } = require('../src/core/presence.js');

// A presence tracker on a fake clock: p.advance(seconds) moves time on.
function tracker() {
  let t = 1_000_000;
  const p = create({ now: () => t });
  p.advance = (seconds) => { t += seconds * 1000; };
  return p;
}
const MIN = 60;

test('starts here; short idle changes nothing', () => {
  const p = tracker();
  assert.equal(p.state.state, 'here');
  assert.equal(p.idle(30), null);
  assert.equal(p.idle(9 * MIN), null);
});

test('idle 10 minutes: slow; idle 20 minutes: away, counted from the last input', () => {
  const p = tracker();
  assert.deepEqual(p.idle(SLOW_AFTER), { state: 'slow', reason: 'idle', awaySeconds: 0, back: false });
  assert.equal(p.idle(15 * MIN), null, 'still slow');
  p.advance(10 * MIN);
  const away = p.idle(AWAY_AFTER);
  assert.equal(away.state, 'away');
  assert.equal(away.reason, 'idle');
  assert.equal(away.awaySeconds, AWAY_AFTER, 'gone since the last input');
});

test('slow, then a key press: here again, no [back]', () => {
  const p = tracker();
  p.idle(SLOW_AFTER);
  assert.equal(p.idle(5 * MIN), null, 'between 1 and 10 minutes: stay slow');
  const change = p.idle(2);
  assert.equal(change.state, 'here');
  assert.equal(change.back, false);
});

test('idle straight past 20 minutes (a long poll gap) goes away directly', () => {
  const p = tracker();
  const change = p.idle(25 * MIN);
  assert.equal(change.state, 'away');
  p.advance(MIN);
  const back = p.idle(3);
  assert.equal(back.state, 'here');
  assert.equal(back.reason, 'idle');
  assert.equal(back.awaySeconds, 26 * MIN);
  assert.equal(back.back, true);
});

test('lock: away now; unlock after 6 minutes sends [back]', () => {
  const p = tracker();
  assert.deepEqual(p.lock(), { state: 'away', reason: 'locked', awaySeconds: 0, back: false });
  assert.equal(p.idle(6 * MIN), null, 'idle polls change nothing while locked');
  p.advance(6 * MIN);
  assert.deepEqual(p.unlock(), { state: 'here', reason: 'locked', awaySeconds: 6 * MIN, back: true });
});

test('back after 3 minutes does not send [back]', () => {
  const p = tracker();
  p.lock();
  p.advance(3 * MIN);
  const change = p.unlock();
  assert.equal(change.state, 'here');
  assert.equal(change.back, false);
});

test('exactly 5 minutes is not more than 5 minutes', () => {
  const p = tracker();
  p.lock();
  p.advance(BACK_AFTER);
  assert.equal(p.unlock().back, false);
});

test('suspend and resume: away while asleep, back after', () => {
  const p = tracker();
  assert.equal(p.suspend().reason, 'asleep');
  p.advance(8 * 60 * MIN);
  const change = p.resume();
  assert.equal(change.state, 'here');
  assert.equal(change.reason, 'asleep');
  assert.equal(change.back, true);
});

test('asleep while locked: resuming stays away until the unlock', () => {
  const p = tracker();
  p.lock();
  assert.equal(p.suspend(), null, 'already away');
  p.advance(30 * MIN);
  assert.equal(p.resume(), null);
  assert.equal(p.state.state, 'away');
  assert.equal(p.unlock().back, true);
});

test('unlock or resume without a lock or sleep does nothing', () => {
  const p = tracker();
  assert.equal(p.unlock(), null);
  assert.equal(p.resume(), null);
});

test('the idle poll catches a missed lock and a missed unlock', () => {
  const p = tracker();
  assert.equal(p.idle(5, true).reason, 'locked');
  p.advance(10 * MIN);
  const change = p.idle(1, false);
  assert.equal(change.state, 'here');
  assert.equal(change.back, true);
});

test('locking while slow keeps the time since the last input', () => {
  const p = tracker();
  p.idle(SLOW_AFTER);
  p.advance(2 * MIN);
  const away = p.lock();
  assert.equal(away.state, 'away');
  assert.equal(away.awaySeconds, SLOW_AFTER + 2 * MIN);
});
