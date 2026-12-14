const test = require('node:test');
const assert = require('node:assert/strict');
const Quiet = require('../src/core/quiet.js');
const Wake = require('../src/core/wake.js');

const MIN = 60 * 1000;
const clock = (t = Date.UTC(2026, 11, 14, 9, 0)) => { const c = { t, now: () => c.t }; return c; };
const at = (h, m) => new Date(2026, 11, 14, h, m).getTime(); // local time, as the tray shows it

test('start with each choice; anything else is refused and changes nothing', () => {
  const c = clock();
  const q = Quiet.create({ now: c.now });
  assert.deepEqual(q.state(), { on: false, until: null });
  assert.equal(q.start(30), true);
  assert.deepEqual(q.state(), { on: true, until: c.t + 30 * MIN });
  assert.equal(q.start(60), true);
  assert.deepEqual(q.state(), { on: true, until: c.t + 60 * MIN });
  assert.equal(q.start(null), true);
  assert.deepEqual(q.state(), { on: true, until: null });
  for (const bad of [45, 0, -30, 120, '30', undefined, NaN, Infinity]) {
    assert.equal(q.start(bad), false, String(bad));
    assert.deepEqual(q.state(), { on: true, until: null });
  }
  assert.deepEqual(Quiet.CHOICES, [30, 60, null]);
});

test('check ends it once, at the minute; until woken never ends by itself', () => {
  const c = clock();
  const q = Quiet.create({ now: c.now });
  q.start(30);
  assert.equal(q.nextAt(), c.t + 30 * MIN);
  c.t += 30 * MIN - 1;
  assert.equal(q.check(), false);
  c.t += 1;
  assert.equal(q.check(), true);
  assert.equal(q.check(), false, 'only once');
  assert.deepEqual(q.state(), { on: false, until: null });
  assert.equal(q.nextAt(), null);

  q.start(null);
  assert.equal(q.nextAt(), null);
  c.t += 30 * 24 * 60 * MIN;
  assert.equal(q.check(), false);
  assert.equal(q.state().on, true);
  assert.equal(q.stop(), true);
  assert.equal(q.stop(), false, 'stopping twice');
});

test('a machine that slept past the end: the first check after it ends quiet', () => {
  const c = clock();
  const q = Quiet.create({ now: c.now });
  q.start(60);
  c.t += 5 * 60 * MIN; // asleep for five hours; the timer did not fire
  assert.equal(q.check(), true);
});

test('data and load: across a restart, with the time passed, corrupt, or too far ahead', () => {
  const c = clock();
  const q = Quiet.create({ now: c.now });
  q.start(60);
  const saved = JSON.parse(JSON.stringify(q.data()));
  c.t += 20 * MIN;
  assert.deepEqual(Quiet.create({ now: c.now, saved }).state(), { on: true, until: saved.until }, 'time left: still quiet, same end');
  c.t += 40 * MIN;
  assert.deepEqual(Quiet.create({ now: c.now, saved }).state(), { on: false, until: null }, 'the end passed while it was off');

  q.start(null);
  assert.deepEqual(Quiet.create({ now: c.now, saved: q.data() }).state(), { on: true, until: null }, 'until woken survives');

  for (const bad of [null, undefined, 'x', 7, [], {}, { on: 'yes', until: null }, { on: true }, { on: true, until: 'soon' },
    { on: true, until: c.t + 7 * 24 * 60 * MIN }, { on: true, until: c.t - 1 }, { on: false, until: null }]) {
    assert.deepEqual(Quiet.create({ now: c.now, saved: bad }).state(), { on: false, until: null }, JSON.stringify(bad));
  }
  assert.equal(Quiet.create({ now: c.now, saved: { on: true, until: c.t + 24 * 60 * MIN } }).state().on, true, '24 hours is believed');
});

test('the sentences: label, started, ended', () => {
  assert.equal(Quiet.label({ on: false, until: null }), 'Quiet');
  assert.equal(Quiet.label(undefined), 'Quiet');
  assert.equal(Quiet.label({ on: true, until: at(15, 30) }), 'Quiet until 15:30');
  assert.equal(Quiet.label({ on: true, until: at(9, 5) }), 'Quiet until 09:05');
  assert.equal(Quiet.label({ on: true, until: null }), 'Quiet until you wake me');

  assert.equal(Quiet.started({ on: true, until: at(15, 30) }), "I'll be quiet until 15:30. Hub notices go to my tray list.");
  assert.equal(Quiet.started({ on: true, until: null }), "I'll be quiet until you wake me. Hub notices go to my tray list.");

  assert.equal(Quiet.ended('woken', 0), 'Quiet time is over.');
  assert.equal(Quiet.ended('woken', 1), 'Quiet time is over. 1 notice is in my tray list.');
  assert.equal(Quiet.ended('woken', 3), 'Quiet time is over. 3 notices are in my tray list.');
  assert.equal(Quiet.ended('woken', -2), 'Quiet time is over.');
  assert.equal(Quiet.ended('woken', NaN), 'Quiet time is over.');
  assert.equal(Quiet.ended('timer', 3), '', 'the timer ends it without a word');
});

test('listening while quiet: Always counts as Wake word, and no follow-up window', () => {
  const now = 1000;
  const heard = (text, mode, quiet, followUntil = 0) => Wake.filter(text, { now, ...Quiet.listenArgs(mode, quiet, followUntil) });
  // not quiet: as before
  assert.deepEqual(heard('so the budget is', 'always', false), { send: 'so the budget is' });
  assert.deepEqual(heard('what about tuesday', 'wake', false, now + 5000), { send: 'what about tuesday' });
  // quiet: the call's talk is not a turn; the name still is
  assert.deepEqual(heard('so the budget is', 'always', true), { drop: 'no-wake' });
  assert.deepEqual(heard('what about tuesday', 'wake', true, now + 5000), { drop: 'no-wake' });
  assert.deepEqual(heard('Ai-01 what time is it', 'always', true), { send: 'what time is it' });
  assert.deepEqual(heard('Ai-01', 'always', true), { wake: true });
  // push to talk and off are unchanged
  assert.deepEqual(heard('yes', 'ptt', true), { send: 'yes' });
  assert.deepEqual(heard('hello there', 'off', true), { drop: 'off' });
  assert.deepEqual(Quiet.listenArgs('always', false, 42), { mode: 'always', followUntil: 42 });
});

// #7685, finding 3: the count for the Wake up line is kept with quiet itself, so a restart
// in the middle of quiet still says how many notices went to the list.
test('the listed count: counted while on, kept across a restart, reset by the next start', () => {
  const c = clock();
  const q = Quiet.create({ now: c.now });
  q.list();
  assert.equal(q.listed(), 0, 'nothing is counted while quiet is off');
  q.start(60);
  q.list(); q.list();
  assert.equal(q.listed(), 2);
  const again = Quiet.create({ now: c.now, saved: JSON.parse(JSON.stringify(q.data())) });
  assert.equal(again.listed(), 2, 'after a restart in the middle of quiet');
  again.list();
  assert.equal(again.stop(), true);
  assert.equal(again.listed(), 3, 'still there for the Wake up line after it ends');
  again.start(30);
  assert.equal(again.listed(), 0, 'a new quiet starts from nothing');
  again.list();
  again.start(null);
  assert.equal(again.listed(), 1, 'changing the length keeps the count');
  for (const saved of [{ on: false, until: null, listed: 4 }, { on: true, until: null, listed: -1 }, { on: true, until: null, listed: 'x' }]) {
    assert.equal(Quiet.create({ now: c.now, saved }).listed(), 0, JSON.stringify(saved));
  }
  assert.equal(Quiet.create({ now: c.now, saved: { on: true, until: null } }).listed(), 0, 'a quiet.json from before');
});
