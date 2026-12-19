// N2: the turn timeline (turn-timing.js) wired into display and speech. The real functions
// out of npc.js, on a fake clock with a fake voice: overlay.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { app, source } = require('./overlay.js');

const REPLY = 'First reply.';
const last = (a) => a.timing.samples().at(-1);
const one = (a) => { assert.equal(a.timing.samples().length, 1); assert.equal(a.timing.open(), 0); return last(a); };
const pick = (s, ...keys) => Object.fromEntries(keys.map((k) => [k, s[k]]));
const closed = (s) => pick(s, 'kind', 'outcome', 'finished', 'words');
const REPLIED = { kind: 'typed', outcome: 'replied', finished: true, words: true };

// Ask at 100, answered at 600.
async function asked(options, answer = REPLY, more = {}, event = {}) {
  const a = app(options);
  await a.run(100);
  a.type('one', event);
  await a.run(500);
  a.answer(answer, more);
  return a;
}

test('a spoken reply: its first character and the voice starting, from the moment it was accepted', async () => {
  const a = await asked();
  await a.run(5000);
  assert.deepEqual(one(a), { ...REPLIED, waitedMs: 0, queueMs: 0, roundTripMs: 500, displayMs: 525, speechMs: 525 });
  assert.equal(a.at('bubble', 'F') - 100, 525);
  assert.equal(a.at('voice', REPLY) - 100, 525);
});

test('voice off, and quiet mode: shown, and no speech, not zero', async () => {
  for (const quiet of [false, true]) {
    const a = app({ voice: quiet });
    a.st.quiet = quiet;
    a.type('one');
    await a.run(500);
    a.answer(REPLY);
    await a.run(0);
    assert.deepEqual(pick(one(a), 'outcome', 'finished', 'displayMs', 'speechMs'), { outcome: 'replied', finished: true, displayMs: 500, speechMs: null });
  }
});

test('a voice that starts late: shown after 800 ms, and the speech is the real start', async () => {
  const a = await asked({ lag: 3000 });
  await a.run(2000);
  assert.equal(a.timing.samples().length, 0, 'still waiting for the voice');
  await a.run(3000);
  assert.deepEqual(pick(one(a), 'displayMs', 'speechMs'), { displayMs: 1300, speechMs: 3505 });
});

test('a voice that never says it started, or that fails: shown, no speech, and closed', async () => {
  const a = await asked({ starts: 0 });
  await a.run(5000);
  assert.deepEqual(pick(one(a), 'outcome', 'finished', 'displayMs', 'speechMs'), { outcome: 'replied', finished: true, displayMs: 1300, speechMs: null });
});

test('a voice that says it started more than once: the first counts, one sample', async () => {
  const a = await asked({ starts: 3 });
  await a.run(5000);
  assert.equal(one(a).speechMs, 525);
});

test('a neural voice: its first sentence; when it fails, the apology is not the reply', async () => {
  const good = await asked({ engine: 'kokoro' }, 'One. Two.');
  await good.run(5000);
  assert.deepEqual(pick(one(good), 'displayMs', 'speechMs'), { displayMs: 525, speechMs: 525 });

  const bad = await asked({ engine: 'kokoro', synth: async () => { throw new Error('offline'); } });
  await bad.run(5000);
  const apology = bad.at('voice', 'My new voice is not working.');
  assert.ok(apology !== null && bad.at('voice', REPLY) > apology);
  assert.deepEqual(pick(one(bad), 'displayMs', 'speechMs'), { displayMs: apology - 100, speechMs: bad.at('voice', REPLY) - 100 });
});

test('a queued turn: its wait for the reply before it, and for an offer to be answered, is queue time', async () => {
  for (const offer of [false, true]) {
    const a = app();
    a.type('one');
    await a.run(100);
    a.type('two'); // accepted at 100
    a.answer(REPLY, offer ? { postOffer: { id: 'p1', room: 'lab', text: 'Build is up', until: 31000 } } : {});
    await a.run(5000);
    if (offer) { assert.equal(a.at('sent', 'two'), null); a.answersOffer('no'); await a.run(500); }
    const sent = a.at('sent', 'two');
    a.answer('Second reply.');
    await a.run(5000);
    const [, two] = a.timing.samples();
    assert.deepEqual(pick(two, 'waitedMs', 'queueMs'), { waitedMs: 0, queueMs: sent - 100 });
    assert.ok(two.queueMs > (offer ? 5000 : 1000));
    assert.ok(two.displayMs >= two.queueMs + two.roundTripMs);
  }
});

test('a silent reply is replied and closed, with nothing shown or heard', async () => {
  const a = await asked({}, '', { actions: [{ type: 'jumpless' }] });
  await a.run(10);
  assert.deepEqual(pick(one(a), 'outcome', 'finished', 'words', 'displayMs', 'speechMs'),
    { outcome: 'replied', finished: true, words: false, displayMs: null, speechMs: null });
});

test('a reply that is never shown: hidden before it starts, or Ai-01 has left', async () => {
  const a = app();
  a.type('one');
  await a.run(10);
  a.speaker.say('An older sentence.');
  await a.run(100);
  a.answer(REPLY);
  await a.run(50); // the beat after cancelling the older sentence
  a.hideBubble();
  await a.run(3000);
  assert.deepEqual(pick(one(a), 'outcome', 'finished', 'displayMs', 'speechMs'), { outcome: 'suppressed', finished: true, displayMs: null, speechMs: null });

  for (const [say, outcome] of [[REPLY, 'suppressed'], ['', 'replied']]) {
    const b = app();
    b.type('one');
    b.st.mode = 'leaving';
    b.answer(say);
    await b.run(10);
    assert.equal(one(b).outcome, outcome, 'nothing to show is not something hidden');
  }
});

test('hidden after its first words: it was shown, and the late voice does not count', async () => {
  const a = await asked({ lag: 3000 });
  await a.run(1000);
  a.hideBubble();
  await a.run(5000);
  assert.deepEqual(pick(one(a), 'outcome', 'displayMs', 'speechMs'), { outcome: 'replied', displayMs: 1300, speechMs: null });
});

test('cleared just after the reply came in: what really showed decides', async () => {
  // a reset hides the bubble before the voice has woken: nothing was shown or heard
  const a = await asked({ wake: 400 });
  await a.run(100);
  a.clear();
  a.hideBubble();
  await a.run(5000);
  assert.deepEqual(pick(one(a), 'outcome', 'displayMs', 'speechMs'), { outcome: 'suppressed', displayMs: null, speechMs: null });
  // sent away: the voice stops, but the words still type along while it walks off
  const b = await asked({ wake: 400 });
  await b.run(100);
  b.leave();
  await b.run(5000);
  assert.equal(b.at('voice', REPLY), null);
  assert.equal(b.at('bubble', REPLY) !== null, true);
  assert.deepEqual(pick(one(b), 'outcome', 'displayMs', 'speechMs'), { outcome: 'replied', displayMs: 1300, speechMs: null });
});

test('a reminder that takes the bubble between two turns is never timed as a reply', async () => {
  const a = app();
  a.type('one');
  await a.run(10);
  a.speaker.say('An older sentence.');
  await a.run(100);
  a.answer(REPLY);
  await a.run(50);
  a.say('Reminder: tea'); // before the reply starts
  await a.run(5000);
  assert.equal(one(a).outcome, 'suppressed');
  a.type('two');
  await a.run(100);
  a.say('Reminder: cake'); // while the second is out
  await a.run(5000);
  assert.equal(a.timing.samples().length, 1);
  a.answer('Second reply.');
  await a.run(5000);
  const two = last(a);
  assert.equal(two.roundTripMs, 5100);
  assert.equal(two.speechMs, a.at('voice', 'Second reply.') - a.at('sent', 'two'));
});

test('thinking dots are not the reply', async () => {
  const a = app();
  a.type('one');
  await a.run(900);
  assert.ok(a.at('bubble', '...') !== null);
  a.answer(REPLY);
  await a.run(5000);
  assert.ok(one(a).displayMs > 900);
});

test('offers: the card counts as shown at once, its question as the speech', async () => {
  const until = 31000;
  for (const more of [
    { postOffer: { id: 'p1', room: 'lab', text: 'Build is up', until } },
    { privateOffer: { id: 'q1', what: 'note', label: 'a password', text: 'x', until } },
  ]) {
    for (const voice of [true, false]) {
      const a = await asked({ voice }, REPLY, more);
      await a.run(3000);
      assert.deepEqual(one(a), { ...REPLIED, waitedMs: 0, queueMs: 0, roundTripMs: 500, displayMs: 500, speechMs: voice ? 525 : null });
    }
  }
  const a = await asked({}, '', { postOffer: { id: 'p1', room: 'lab', text: 'Build is up', until } });
  await a.run(3000);
  assert.deepEqual(pick(one(a), 'words', 'displayMs'), { words: false, displayMs: 500 }, 'a card without words of its own');
  const b = await asked({}, '', { postOffer: { error: 'Which room?' } });
  await b.run(3000);
  assert.equal(one(b).displayMs, 525);
});

test('a click reply: the card, the refusal or the words, once main has answered', async () => {
  const until = 31000;
  for (const [placed, display] of [
    [{ click: { id: 'c1', name: 'Notes', until } }, 700], [{ ok: false, refused: 'Not there.' }, 725], [{ ok: false }, 725], [null, 725],
  ]) {
    const a = await asked({}, REPLY, { point: { x: 0, y: 0 } }, { shot: 1 });
    await a.run(200);
    assert.equal(a.timing.samples().length, 0, 'waiting for main');
    a.placed(placed);
    await a.run(5000);
    assert.deepEqual(closed(one(a)), REPLIED);
    assert.deepEqual(pick(one(a), 'displayMs', 'speechMs'), { displayMs: display, speechMs: 725 });
  }
});

test('a click reply overtaken, or with nothing to say, is closed too', async () => {
  for (const [say, overtake, outcome] of [[REPLY, true, 'suppressed'], ['', false, 'replied']]) {
    const a = await asked({}, say, { point: { x: 0, y: 0 } }, { shot: 1 });
    await a.run(200);
    if (overtake) a.say('Reminder: tea');
    a.placed({ ok: false });
    await a.run(5000);
    assert.deepEqual(pick(one(a), 'outcome', 'finished', 'displayMs', 'speechMs'), { outcome, finished: true, displayMs: null, speechMs: null });
  }
});

test('a hub notice: the words of the brain are timed, the plain line is not, and none after a Hub switch', async () => {
  const notice = { id: 'h1', room: 'lab', fallback: 'Something in lab.' };
  for (const [say, moved, want] of [
    ['Lab needs you.', false, { outcome: 'replied', words: true, displayMs: 525 }],
    ['', false, { outcome: 'replied', words: false, displayMs: null }],
    ['Lab needs you.', true, { outcome: 'suppressed', words: true, displayMs: null }],
  ]) {
    const a = app();
    await a.run(100);
    a.hub(notice);
    await a.run(500);
    if (moved) a.moveHub();
    a.answer(say);
    await a.run(5000);
    const s = one(a);
    assert.deepEqual(pick(s, 'kind', 'finished', 'outcome', 'words', 'displayMs'), { kind: 'hub', finished: true, ...want });
    assert.equal(s.speechMs, want.displayMs);
    assert.equal(a.at('voice', notice.fallback) !== null, !say);
  }
});

test('a hub notice with the voice off, and one when Ai-01 has just left', async () => {
  for (const [say, mode, outcome, displayMs] of [['Lab needs you.', 'active', 'replied', 500], ['', 'active', 'replied', null], ['Lab needs you.', 'leaving', 'suppressed', null]]) {
    const a = app({ voice: false });
    a.hub({ id: 'h1', room: 'lab', fallback: 'Something in lab.' });
    await a.run(500);
    a.st.mode = mode;
    a.answer(say);
    await a.run(5000);
    assert.deepEqual(pick(one(a), 'outcome', 'finished', 'displayMs', 'speechMs'), { outcome, finished: true, displayMs, speechMs: null });
  }
});

test('the turn number is never written onto the event or the result', async () => {
  const a = app();
  const event = { kind: 'typed', text: 'one', shot: 1 };
  const result = { ok: true, say: REPLY, actions: [], point: { x: 0, y: 0 } };
  const copies = structuredClone([event, result]);
  a.userTurn(event);
  await a.run(500);
  a.answers.shift()(result);
  await a.run(100);
  a.placed({ ok: false });
  await a.run(5000);
  assert.deepEqual([event, result], copies);
  assert.equal(one(a).words, true);
});

test('a failure line is a failed turn: not timed as a reply', async () => {
  const a = await asked({}, 'My brain is away.', { ok: false });
  await a.run(5000);
  assert.notEqual(a.at('voice', 'My brain is away.'), null);
  assert.deepEqual(pick(one(a), 'outcome', 'displayMs', 'speechMs'), { outcome: 'failed', displayMs: null, speechMs: null });
});

test('a welcome back gives way to the user, or to quiet; a reset cancels what is out and waiting', async () => {
  const welcome = async () => {
    const a = app();
    Object.assign(a.st, { alive: true, presence: 'away' });
    a.onPresence({ state: 'here', back: true, awaySeconds: 600 });
    await a.run(10);
    assert.equal(a.chats.length, 1);
    return a;
  };
  const b = await welcome();
  b.onQuiet({ on: true });
  assert.deepEqual(pick(one(b), 'kind', 'outcome'), { kind: 'back', outcome: 'interrupted' });
  const c = await welcome();
  c.type('two');
  c.onPresence({ state: 'away' });
  await c.run(10);
  assert.deepEqual(c.timing.samples().map((s) => s.outcome), ['interrupted']);
  assert.equal(c.timing.open(), 1, 'the question that waited is out');
  c.answer('Welcome back!', { ok: false, aborted: true });
  c.answer(REPLY);
  await c.run(5000);
  assert.deepEqual(closed(last(c)), REPLIED);

  const d = app();
  d.type('one');
  await d.run(10);
  d.type('two');
  d.clear();
  d.answer(REPLY);
  await d.run(5000);
  assert.deepEqual(d.timing.samples().map((s) => s.outcome), ['cancelled', 'cancelled']);
  assert.equal(d.timing.open(), 0);
});

test('every step of the turn manager is followed by the timeline hearing of it', () => {
  const lines = source.split('\n');
  const want = { tick: 'timing.tick(', user: 'timing.user(', settle: 'timing.settled(', cancelTick: 'timing.interrupted(', clear: 'timing.cleared(' };
  const found = {};
  lines.forEach((l, i) => {
    const m = l.match(/\bturns\.(tick|user|settle|cancelTick|clear)\(/);
    if (!m) return;
    found[m[1]] = (found[m[1]] || 0) + 1;
    assert.ok(lines[i + 1].includes(want[m[1]]), `after line ${i + 1}: ${l.trim()}`);
  });
  assert.deepEqual(found, { tick: 3, user: 1, settle: 1, cancelTick: 2, clear: 1 });
});

// A bit of everything, for comparing runs.
async function day(timing) {
  const a = app({ timing });
  a.type('one', { shot: 1 });
  await a.run(10);
  a.type('two');
  a.userTurn({ kind: 'heard', text: 'refused' });
  a.speaker.say('An older sentence.');
  await a.run(100);
  a.answer(REPLY, { point: { x: 0, y: 0 } });
  await a.run(100);
  a.placed({ ok: false });
  await a.run(4000);
  a.answer('', { postOffer: { id: 'p1', room: 'lab', text: 'Build is up', until: 60000 } });
  await a.run(1000);
  a.answersOffer('no');
  a.type('three');
  await a.run(300);
  a.answer('Third.');
  await a.run(50);
  a.hideBubble();
  a.hub({ id: 'h1', room: 'lab', fallback: 'Something in lab.' });
  await a.run(1000);
  a.answer('Lab needs you.');
  await a.run(30000);
  a.type('four');
  await a.run(10);
  a.answer('Bye!', { actions: [{ type: 'leave' }] });
  await a.run(9000);
  return a;
}

test('the same decisions, speech and events with the timeline on, off or broken', async () => {
  const on = await day({});
  assert.ok(on.timing.samples().length >= 5);
  assert.equal(on.st.mode, 'leaving');
  for (const timing of [
    { enabled: false },
    { clock: () => { throw new Error('clock'); } },
    { clock: () => NaN },
    { onSample: () => { throw new Error('observer'); } },
    { onSample: async () => { throw new Error('observer'); } },
  ]) assert.deepEqual((await day(timing)).log, on.log);
});

test('nothing of the timeline goes to the brain or on the speech events', async () => {
  const on = await day({});
  const off = await day({ enabled: false });
  assert.deepEqual(on.chats, off.chats);
  for (const [event, place, id, ...rest] of on.chats) {
    assert.deepEqual(rest, []);
    assert.equal(typeof id, 'number');
    assert.deepEqual(Object.keys(place), ['x', 'depth']);
    for (const key of Object.keys(event)) assert.ok(['kind', 'text', 'shot', 'hub', 'room', 'fallback'].includes(key), key);
  }
  for (const [, , info] of on.log.filter((l) => l[1] === 'speech')) {
    assert.deepEqual(Object.keys(JSON.parse(info)).filter((k) => !['id', 'started', 'ended', 'engine'].includes(k)), []);
  }
});

test('the overlay loads the timeline before npc.js', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/renderer/index.html'), 'utf8');
  const at = html.indexOf('core/turn-timing.js');
  assert.ok(at > 0 && at < html.indexOf('src="npc.js"'));
  assert.match(source, /^const timing = NpcTurnTiming\.create\(/m);
});

// ---- N3 ----
test('the overlay starts with the timeline off, and only main switches it', () => {
  assert.match(source, /^const timing = NpcTurnTiming\.create\(\{ enabled: false, onSample: \(sample\) => api\.turnTimed\(sample\) \}\);/m);
  assert.deepEqual(source.match(/timing\.enable\(.*\)/g), ['timing.enable(prefs.timing)']);
});

test('main: a meter only while it is on, counted once per call, and the overlay told by prefs', () => {
  const main = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/main.js'), 'utf8');
  assert.match(main, /const meter = timings\.meter\(\);/);
  assert.match(main, /brain\.think\(event, body, rt, true, controller\.signal, meter\)/);
  assert.match(main, /finally \{\s+timings\.call\(event\.kind, meter\);/);
  assert.equal(main.match(/timings\.call\(/g).length, 1);
  assert.match(main, /send\('prefs', \{.*\btiming: timings\.on \}\)/);
  assert.match(main, /timings\.enable\(on === true\);\s+pushPrefs\(\);/);
});

test('what would cross to main is the sample alone: no turn number, no words', async () => {
  const sent = [];
  const a = await day({ onSample: (s) => sent.push(s) });
  assert.deepEqual(sent, a.timing.samples());
  for (const s of sent) {
    assert.deepEqual(Object.keys(s), ['kind', 'outcome', 'finished', 'words', 'waitedMs', 'queueMs', 'roundTripMs', 'displayMs', 'speechMs']);
    for (const v of Object.values(s)) assert.ok(v === null || ['string', 'boolean', 'number'].includes(typeof v));
  }
});

test('switched on and off in the middle of things: the same decisions, speech and events', async () => {
  const run = async (flip) => {
    const a = app({ timing: { enabled: false } });
    const step = async (ms) => { if (flip) a.timing.enable(!on); on = !on; await a.run(ms); };
    let on = false;
    a.type('one'); await step(50);
    a.type('two'); await step(50);
    a.answer(REPLY); await step(700);
    await step(4000);
    a.answer('Second.'); await step(300);
    a.hideBubble(); await step(50);
    a.type('three'); await step(50);
    a.clear(); await step(3000);
    return a;
  };
  const [plain, flipped] = [await run(false), await run(true)];
  assert.deepEqual(flipped.log, plain.log);
  assert.deepEqual(flipped.chats, plain.chats);
});
