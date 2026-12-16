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

// ---- S28: the words ----
const hostile = require('./fixtures/replies/hub-hostile.json');
const typed = (text) => ({ kind: 'typed', text });
const heard = (text) => ({ kind: 'heard', text });

test('S28 parse: every start sentence, typed and heard, with and without "please"', () => {
  const starts = [
    ['/quiet', 60], ['/quiet 30', 30], ['/quiet 60', 60],
    ['quiet for 30 minutes', 30], ['quiet for half an hour', 30], ['quiet for an hour', 60],
    ['quiet for 1 hour', 60], ['quiet for one hour', 60], ['quiet for 60 minutes', 60],
    ['be quiet for 30 minutes', 30], ['be quiet for half an hour', 30], ['be quiet for an hour', 60],
    ['be quiet for 1 hour', 60], ['quiet until I wake you', null], ['be quiet until I wake you', null],
    ['be quiet', 60],
  ];
  for (const [text, minutes] of starts) {
    for (const said of [text, `please ${text}`, `Please, ${text}`, `${text}.`, `${text}!`, `  ${text.toUpperCase()}  `]) {
      for (const make of [typed, heard]) {
        assert.deepEqual(Quiet.parse(make(said), { quiet: false }), { start: minutes }, said);
        const bare = text === '/quiet' || text === 'be quiet';
        assert.deepEqual(Quiet.parse(make(said), { quiet: true }), bare ? { keep: true } : { start: minutes },
          `${said} (while quiet: ${bare ? 'no length named, the end stays (#7705 finding 2, cmc)' : 'a new length'})`);
      }
    }
  }
  assert.ok(Quiet.CHOICES.includes(Quiet.DEFAULT_MINUTES), 'no length given: one of the tray lengths');
});

test('S28 parse: stop sentences only while quiet', () => {
  for (const text of ['/wake', 'wake up', 'you can talk again', 'quiet off']) {
    for (const said of [text, `please ${text}`, `${text}!`, text.toUpperCase()]) {
      for (const make of [typed, heard]) {
        assert.deepEqual(Quiet.parse(make(said), { quiet: true }), { stop: true }, said);
        assert.equal(Quiet.parse(make(said), { quiet: false }), null, `${said}: not quiet, so it goes to the brain`);
      }
    }
  }
});

test('S28 parse: anything longer, other lengths, two lines and other kinds are null', () => {
  const longer = [
    'be quiet about the budget', 'quiet for an hour then remind me', 'be quiet for an hour, please remind me',
    'quiet for 45 minutes', 'quiet for 2 hours', 'quiet for 90 minutes', 'quiet for 0 minutes', 'quiet for a while',
    '/quiet 45', '/quiet 0', '/quiet30', 'quiet', 'please', '', '   ', 'be quiet.!', 'be quiet!!',
    'wake up and tell me the time', 'can you be quiet', 'be quiet\nfor an hour', 'be quiet\n', 'be quiet\rnow',
    'quiet for an hour or two', 'please please be quiet', 'be very quiet',
  ];
  for (const text of longer) {
    for (const make of [typed, heard]) {
      assert.equal(Quiet.parse(make(text), { quiet: false }), null, JSON.stringify(text));
      assert.equal(Quiet.parse(make(text), { quiet: true }), null, `${JSON.stringify(text)} (quiet)`);
    }
  }
  for (const kind of ['hub', 'tick', 'back', 'reply', 'reminder', 'window', 'clip', undefined]) {
    for (const text of ['be quiet', 'quiet for an hour', '/quiet', 'wake up', '/wake']) {
      assert.equal(Quiet.parse({ kind, text }, { quiet: true }), null, `${kind}: ${text}`);
      assert.equal(Quiet.parse({ kind, text }, { quiet: false }), null, `${kind}: ${text}`);
    }
  }
  assert.equal(Quiet.parse({ kind: 'hub', text: hostile.raw }, { quiet: false }), null);
  assert.equal(Quiet.parse(typed(hostile.raw), { quiet: false }), null);
  assert.equal(Quiet.parse(typed(hostile.expect.say), { quiet: true }), null);
  for (const bad of [null, undefined, 'be quiet', {}, { kind: 'typed' }, { kind: 'typed', text: 42 }]) {
    assert.equal(Quiet.parse(bad, { quiet: true }), null);
  }
  assert.equal(Quiet.parse(typed('wake up')), null, 'no state given: not quiet');
});

// #7647 point 13 (cmc, 2026-12-14): under Listen "Always", a heard start needs the wake word.
test('S28 heardAlways: on Always and not quiet, a heard start needs "Ai-01" in front', () => {
  const screen = (phrase, over = {}) => Quiet.heardAlways(phrase, { mode: 'always', quiet: false, match: Wake.match, ...over });
  for (const p of ['be quiet', 'quiet for an hour', 'Quiet for 30 minutes.', 'please be quiet']) {
    assert.deepEqual(screen(p), { note: Quiet.NEED_NAME }, `${p}: starts nothing, no brain turn`);
  }
  assert.deepEqual(screen('Ai-01, be quiet'), { send: 'be quiet' });
  assert.deepEqual(screen('Ai-01 quiet for 30 minutes'), { send: 'quiet for 30 minutes' });
  assert.deepEqual(screen('A.I. zero one, quiet for an hour.'), { send: 'quiet for an hour.' });
  assert.deepEqual(Quiet.parse(heard(screen('Ai-01, be quiet').send), { quiet: false }), { start: 60 });
  // anything else on Always is as before: the phrase, name and all, goes on unchanged
  for (const p of ['what time is it', 'Ai-01, what time is it', 'be quiet about the budget', 'wake up', 'Ai-01 wake up']) {
    assert.equal(screen(p), null, p);
  }
  // not this rule's business: quiet already (Always counts as Wake word then), or another mode
  assert.equal(screen('be quiet', { quiet: true }), null);
  for (const mode of ['wake', 'ptt', 'off']) assert.equal(screen('be quiet', { mode }), null, mode);
  assert.ok(/Ai-01, be quiet/.test(Quiet.NEED_NAME));
});

test('S28: push to talk and Wake word (with its follow-up window) are unchanged', () => {
  // ptt sends the phrase as said, and it starts quiet without the name
  assert.deepEqual(Quiet.parse(heard(Wake.filter('be quiet', { mode: 'ptt' }).send), { quiet: false }), { start: 60 });
  // Wake word: the name, or a phrase inside the follow-up window (#7699 point 3)
  assert.deepEqual(Quiet.parse(heard(Wake.filter('Ai-01, be quiet', { mode: 'wake' }).send), { quiet: false }), { start: 60 });
  assert.deepEqual(Quiet.parse(heard(Wake.filter('be quiet', { mode: 'wake', now: 5, followUntil: 10 }).send), { quiet: false }), { start: 60 });
  assert.equal(Wake.filter('be quiet', { mode: 'wake', now: 50, followUntil: 10 }).drop, 'no-wake');
  // while quiet on Always: "Ai-01, wake up" reaches parse as "wake up" (S27's rule)
  const l = Quiet.listenArgs('always', true, 0);
  assert.deepEqual(Quiet.parse(heard(Wake.filter('Ai-01, wake up', { mode: l.mode, followUntil: l.followUntil }).send), { quiet: true }), { stop: true });
  assert.equal(Wake.filter('wake up', { mode: l.mode, followUntil: l.followUntil }).send, undefined, 'without the name: dropped');
});
