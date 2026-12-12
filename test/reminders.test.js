const { test, mock, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createReminders, clean, MAX_PENDING } = require('../src/reminders.js');
const { jsonStore } = require('../src/store.js');

const T0 = Date.UTC(2026, 11, 12, 9, 0, 0);
let dir;
beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: T0 });
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai01-reminders-'));
});
afterEach(() => {
  mock.timers.reset();
  fs.rmSync(dir, { recursive: true, force: true });
});

const storeAt = () => jsonStore(path.join(dir, 'reminders.json'), { reminders: [] });
function make(opts = {}) {
  const fired = [];
  const r = createReminders({ store: storeAt(), onFire: (x) => fired.push(x), ...opts });
  return { r, fired };
}

test('fires when due, once, and leaves the saved list', () => {
  const { r, fired } = make();
  r.load();
  const one = r.add(1200, 'call Sam');
  assert.equal(one.at, T0 + 1200 * 1000);
  assert.equal(storeAt().load().reminders.length, 1);
  mock.timers.tick(1199 * 1000);
  assert.equal(fired.length, 0);
  mock.timers.tick(1000);
  assert.deepEqual(fired.map((x) => [x.text, x.missed]), [['call Sam', false]]);
  assert.deepEqual(storeAt().load().reminders, []);
  mock.timers.tick(10 * 60 * 1000);
  assert.equal(fired.length, 1);
});

test('survives a restart: pending ones are re-armed, overdue ones fire at once marked missed', () => {
  const first = make();
  first.r.load();
  first.r.add(5 * 60, 'stretch');
  first.r.add(60 * 60, 'stand up');
  first.r.stop(); // quit

  mock.timers.tick(6 * 60 * 1000); // switched off for six minutes
  const { r, fired } = make();
  r.load();
  assert.deepEqual(fired.map((x) => [x.text, x.missed]), [['stretch', true]]);
  assert.deepEqual(r.list().map((x) => x.text), ['stand up']);
  mock.timers.tick(54 * 60 * 1000);
  assert.deepEqual(fired.map((x) => [x.text, x.missed]), [['stretch', true], ['stand up', false]]);
});

test('cancel stops it firing and removes it from the file', () => {
  const { r, fired } = make();
  r.load();
  const a = r.add(60, 'a');
  r.add(120, 'b');
  assert.equal(r.cancel(a.id), true);
  assert.equal(r.cancel(a.id), false);
  assert.deepEqual(storeAt().load().reminders.map((x) => x.text), ['b']);
  mock.timers.tick(10 * 60 * 1000);
  assert.deepEqual(fired.map((x) => x.text), ['b']);
});

test('snooze sets the same text again ten minutes on', () => {
  const { r, fired } = make();
  r.load();
  r.add(60, 'tea');
  mock.timers.tick(60 * 1000);
  const again = r.snooze(fired[0]);
  assert.equal(again.text, 'tea');
  assert.notEqual(again.id, fired[0].id);
  assert.equal(again.at, Date.now() + 600 * 1000);
  mock.timers.tick(600 * 1000);
  assert.deepEqual(fired.map((x) => x.text), ['tea', 'tea']);
  assert.equal(r.snooze(null), null);
});

test('long waits are armed in chunks under the setTimeout limit', () => {
  const { r, fired } = make({ maxDelay: 60 * 1000 }); // a one-minute "limit" stands in for ~24.8 days
  r.load();
  r.add(5 * 60 + 30, 'later');
  mock.timers.tick(5 * 60 * 1000);
  assert.equal(fired.length, 0);
  mock.timers.tick(30 * 1000);
  assert.equal(fired.length, 1);
});

test('soonest first, a capped list, and junk in the file ignored', () => {
  const { r } = make();
  r.load();
  r.add(300, 'second');
  r.add(60, 'first');
  assert.deepEqual(r.list().map((x) => x.text), ['first', 'second']);
  assert.equal(r.add(0, 'x'), null);
  assert.equal(r.add(60, '   '), null);
  for (let i = r.list().length; i < MAX_PENDING; i++) assert.ok(r.add(60 + i, `n${i}`));
  assert.equal(r.add(60, 'one too many'), null);

  fs.writeFileSync(path.join(dir, 'reminders.json'), '{ not json');
  assert.deepEqual(storeAt().load().reminders, []);
  assert.deepEqual(clean([null, { id: 'a', at: 'soon', text: 'x' }, { id: 'b', at: T0, text: '  ' }, { id: 'c', at: T0, text: ' ok ' }, { id: 'c', at: T0, text: 'dup' }]),
    [{ id: 'c', at: T0, text: 'ok', created: T0 }]);
});
