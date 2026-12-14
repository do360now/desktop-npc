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

// FND-013: the Wake up line says what is unread in the tray now, the same number the tray
// shows (its "While I was away (n)" line), not how many arrived during quiet.
test('FND-013: the Wake up count is what the tray shows at that moment', () => {
  const AwayList = require('../src/core/awaylist.js');
  const c = clock();
  const note = (room, seq) => ({ room, from: 'fable@ws', at: '2026-12-14T12:00:00Z', seq, reason: 'mention' });
  // the line and the tray, read at the same instant
  const line = (list) => Quiet.ended('woken', list.total(), list.more());
  const tray = (list) => (list.total() ? `Quiet time is over. ${list.totalText() === '1' ? '1 notice is' : `${list.totalText()} notices are`} in my tray list.` : 'Quiet time is over.');

  let list = AwayList.create();
  list.add(note('older', 4)); // unread from before quiet: in the tray, so in the line
  const q = Quiet.create({ now: c.now });
  q.start(60);
  list.add(note('a', 10));
  list.add(note('b', 20));
  assert.equal(line(list), 'Quiet time is over. 3 notices are in my tray list.');
  assert.equal(line(list), tray(list));

  list.opened('a', list.seen('a')); // opened while quiet
  assert.equal(line(list), 'Quiet time is over. 2 notices are in my tray list.');
  list.prune(['older', 'a']); // b muted while quiet
  assert.equal(line(list), 'Quiet time is over. 1 notice is in my tray list.', 'the review case: listed, then muted');
  assert.equal(line(list), tray(list));

  assert.equal(list.add(note('older', 4)), false, 'a replay adds nothing');
  assert.equal(line(list), tray(list));

  // a restart in the middle of quiet: both come back from their files
  const saved = JSON.parse(JSON.stringify(q.data()));
  assert.deepEqual(Object.keys(saved).sort(), ['on', 'until'], 'quiet.json keeps no count of its own');
  const again = Quiet.create({ now: c.now, saved });
  list = AwayList.create(JSON.parse(JSON.stringify(list.data())));
  assert.equal(again.state().on, true);
  assert.equal(line(list), 'Quiet time is over. 1 notice is in my tray list.');

  again.start(null); // extended: still quiet, the count is still the tray's
  list.add(note('a', 11));
  assert.equal(line(list), 'Quiet time is over. 2 notices are in my tray list.');
  assert.equal(line(list), tray(list));

  list.opened('older'); list.opened('a');
  assert.equal(line(list), 'Quiet time is over.', 'everything seen: no count');
  assert.equal(Quiet.ended('timer', list.total(), list.more()), '', 'the timer still ends it without a word');

  // more than a room remembers: the tray says "n+", so does the line
  const many = AwayList.create();
  for (let s = 1; s <= 101; s++) many.add(note('busy', s));
  assert.equal(many.totalText(), '100+');
  assert.equal(line(many), 'Quiet time is over. 100+ notices are in my tray list.');
  assert.equal(line(many), tray(many));

  // a quiet.json from f809e44, with its arrival count: still read, the count ignored
  assert.equal(Quiet.create({ now: c.now, saved: { on: true, until: null, listed: 4 } }).state().on, true);
});
