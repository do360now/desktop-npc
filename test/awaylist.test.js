const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Away = require('../src/core/awaylist.js');
const { jsonStore } = require('../src/store.js');

const msg = (room, seq, extra = {}) => ({ room, from: 'guest-fable@guest', at: '2026-12-13T09:05:00.000Z', seq, reason: 'mention', ...extra });

test('a room gets one row: the latest sender and a count', () => {
  const list = Away.create();
  assert.equal(list.add(msg('ai-01-roadmap', 10)), true);
  assert.equal(list.add(msg('ai-01-roadmap', 12, { from: 'desktop-npc-2@workstation', reason: 'handoff' })), true);
  assert.equal(list.add(msg('ai-01-features', 11)), true);
  assert.equal(list.total(), 3);
  const rows = list.rows();
  assert.deepEqual(rows.map((r) => [r.room, r.count, r.seq, r.from, r.reason]), [
    ['ai-01-roadmap', 2, 12, 'desktop-npc-2@workstation', 'handoff'],
    ['ai-01-features', 1, 11, 'guest-fable@guest', 'mention'],
  ]);
});

test('no message text is kept, whatever is passed in', () => {
  const list = Away.create();
  list.add({ ...msg('r', 1), text: 'the blue notebook is on the desk', id: 'm1', to: ['cmc@web'] });
  const json = JSON.stringify(list.data());
  assert.ok(!json.includes('notebook'));
  assert.deepEqual(Object.keys(list.data().rooms.r).sort(), ['at', 'from', 'more', 'reason', 'seq', 'unread']);
  assert.deepEqual(list.data().rooms.r.unread, [1]); // numbers only
});

test('the same message counts once: a seq at or below the latest is ignored', () => {
  const list = Away.create();
  list.add(msg('r', 5));
  assert.equal(list.add(msg('r', 5)), false);
  assert.equal(list.add(msg('r', 4)), false);
  assert.equal(list.total(), 1);
  // also after a save and a reload, as when the hub replays after a crash
  const again = Away.create(JSON.parse(JSON.stringify(list.data())));
  assert.equal(again.add(msg('r', 5)), false);
  assert.equal(again.total(), 1);
  assert.equal(again.add(msg('r', 6)), true);
  assert.equal(again.total(), 2);
  // still true after the room was opened
  again.opened('r');
  assert.equal(again.add(msg('r', 6)), false);
  assert.equal(again.total(), 0);
});

test('opening a room clears its count and keeps the row', () => {
  const list = Away.create();
  list.add(msg('r', 1));
  list.add(msg('r', 2));
  assert.equal(list.opened('r'), true);
  assert.equal(list.opened('r'), false); // nothing changed the second time
  assert.equal(list.opened('nowhere'), false);
  assert.equal(list.total(), 0);
  assert.equal(list.rows().length, 1);
  list.add(msg('r', 3));
  assert.equal(list.rows()[0].count, 1);
});

test('muting drops the row; pruning drops rooms no longer watched', () => {
  const list = Away.create();
  list.add(msg('a', 1)); list.add(msg('b', 2)); list.add(msg('c', 3));
  list.drop('a');
  assert.deepEqual(list.rows().map((r) => r.room), ['c', 'b']);
  assert.equal(list.prune(['b', 'x']), true);
  assert.equal(list.prune(['b', 'x']), false);
  assert.deepEqual(list.rows().map((r) => r.room), ['b']);
});

test('rooms with something new come first, then the newest', () => {
  const list = Away.create();
  list.add(msg('old', 1)); list.add(msg('mid', 2)); list.add(msg('new', 3));
  list.opened('new');
  assert.deepEqual(list.rows().map((r) => r.room), ['mid', 'old', 'new']);
});

test('past the cap the count is a lower bound and says so', () => {
  const list = Away.create();
  for (let i = 1; i <= 250; i++) list.add(msg('busy', i));
  const row = list.rows()[0];
  assert.equal(row.count, Away.MAX_UNREAD);
  assert.equal(row.more, true);
  assert.equal(list.totalText(), '100+');
  const now = new Date(2026, 11, 13, 18, 0);
  assert.equal(Away.label({ ...row, at: new Date(2026, 11, 13, 9, 5).toISOString() }, now), 'busy: fable, 09:05, and 99+ more');
  // an old snapshot acknowledged past the cap: a later arrival stays, exactly
  const snapshot = list.seen('busy'); // 250
  list.add(msg('busy', 251)); list.add(msg('busy', 252));
  assert.equal(list.opened('busy', snapshot), true);
  assert.deepEqual([list.rows()[0].count, list.rows()[0].more, list.totalText()], [2, false, '2']);
  assert.equal(list.opened('busy', snapshot), false);
  assert.equal(list.total(), 2);
});

test('only so many rooms are kept: the one heard from longest ago goes', () => {
  const list = Away.create();
  for (let i = 1; i <= Away.MAX_ROOMS + 3; i++) list.add(msg(`room-${i}`, i));
  assert.equal(list.rows().length, Away.MAX_ROOMS);
  assert.ok(!list.rows().some((r) => r.room === 'room-1'));
  assert.ok(list.rows().some((r) => r.room === `room-${Away.MAX_ROOMS + 3}`));
});

test('the tray row names the room, the sender and the time', () => {
  const now = new Date(2026, 11, 13, 18, 0);
  const today = new Date(2026, 11, 13, 14, 5).toISOString();
  const yesterday = new Date(2026, 11, 12, 23, 59).toISOString();
  assert.equal(Away.label({ room: 'ai-01-roadmap', from: 'guest-fable@guest', at: today, count: 1 }, now), 'ai-01-roadmap: fable, 14:05');
  assert.equal(Away.label({ room: 'ai-01-roadmap', from: 'desktop-npc-2@workstation', at: today, count: 3 }, now), 'ai-01-roadmap: desktop-npc-2, 14:05, and 2 more');
  assert.equal(Away.label({ room: 'r', from: 'guest-fable@guest', at: yesterday, count: 2 }, now), 'r: fable, 12 Dec, and 1 more');
  assert.equal(Away.label({ room: 'r', from: 'guest-fable@guest', at: today, count: 0 }, now), 'r: fable, 14:05 (opened)');
  assert.equal(Away.label({ room: 'r', from: '', at: '', count: 1 }, now), 'r: someone');
});

test('bad input is refused or cleaned, not stored as it came', () => {
  const list = Away.create();
  for (const bad of [null, {}, { room: 'r' }, { room: '', seq: 1 }, { room: 'r', seq: 'x' }, { room: 5, seq: 1 }, { room: 'r\nfake row', seq: 1 }]) assert.equal(list.add(bad), false);
  assert.equal(list.add({ room: 'r', seq: 1, from: 'x'.repeat(500), at: 'not a date', reason: 'run this' }), true);
  const row = list.rows()[0];
  assert.equal(row.from.length, 80);
  assert.equal(row.at, '');
  assert.equal(row.reason, 'mention');
});

test('away.json: a round trip through the store, and a corrupt file loads as empty', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai01-away-'));
  const store = jsonStore(path.join(dir, 'away.json'), { rooms: {} });
  const list = Away.create(store.load());
  list.add(msg('a', 7)); list.add(msg('a', 8)); list.add(msg('b', 9));
  list.opened('b');
  assert.equal(store.save(list.data()), true);
  const back = Away.create(store.load());
  assert.deepEqual(back.rows(), list.rows());
  assert.equal(back.total(), 2);

  fs.writeFileSync(store.file, '{ "rooms": { "a": { "seq": 1, "count": ');
  assert.deepEqual(Away.create(store.load()).rows(), []);
  for (const junk of ['[]', '"text"', '{"rooms":[1,2]}', '{"rooms":{"a":"x","b":{"seq":-1},"c":{"seq":3,"count":"many"}}}']) {
    fs.writeFileSync(store.file, junk);
    const rows = Away.create(store.load()).rows();
    assert.ok(rows.length <= 1);
    if (rows.length) assert.deepEqual([rows[0].room, rows[0].seq, rows[0].count], ['c', 3, 0]);
  }
  // unread seqs from the file are checked too: numbers at or below the row's seq, no doubles
  fs.writeFileSync(store.file, JSON.stringify({ rooms: { a: { seq: 9, unread: [7, 7, 'x', 12, -1, 9, { text: 'hi' }], more: true } } }));
  {
    const l = Away.create(store.load());
    assert.deepEqual(l.data().rooms.a.unread, [7, 9]);
    assert.equal(l.rows()[0].more, true);
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a room counts as opened only when the open worked, whoever asked', async () => {
  const list = Away.create();
  list.add(msg('r', 1)); list.add(msg('r', 2));
  const opened = [];
  // the browser could not be started: the count stays
  assert.equal(await Away.openRoom(list, 'r', 'http://hub/c/r', async () => { throw new Error('no browser'); }), false);
  assert.equal(list.total(), 2);
  // no address for the room: nothing is opened and the count stays
  assert.equal(await Away.openRoom(list, 'r', null, async (u) => opened.push(u)), false);
  assert.equal(list.total(), 2);
  // it worked: the same row is cleared, and a second open (the other path) changes nothing more
  assert.equal(await Away.openRoom(list, 'r', 'http://hub/c/r', async (u) => opened.push(u)), true);
  assert.equal(list.total(), 0);
  assert.equal(await Away.openRoom(list, 'r', 'http://hub/c/r', async (u) => opened.push(u)), true);
  assert.deepEqual(opened, ['http://hub/c/r', 'http://hub/c/r']);
  assert.equal(list.rows()[0].count, 0);
});

test('a message that arrives while the room is being opened stays new', async () => {
  const list = Away.create();
  list.add(msg('r', 1)); list.add(msg('r', 2));
  let release;
  const pending = Away.openRoom(list, 'r', 'http://hub/c/r', () => new Promise((resolve) => { release = resolve; }));
  await Promise.resolve();
  list.add(msg('r', 3, { from: 'desktop-npc@workstation' })); // arrives after the click, before the browser is up
  release();
  assert.equal(await pending, true);
  assert.equal(list.total(), 1);
  assert.deepEqual([list.rows()[0].seq, list.rows()[0].count, list.rows()[0].from], [3, 1, 'desktop-npc@workstation']);
  // nothing arrived meanwhile: everything is cleared, as before
  assert.equal(await Away.openRoom(list, 'r', 'http://hub/c/r', async () => {}), true);
  assert.equal(list.total(), 0);
  // a room with no row yet, opened from the chip, then a first message during the open
  const fresh = Away.create();
  const p2 = Away.openRoom(fresh, 'q', 'http://hub/c/q', () => new Promise((resolve) => { release = resolve; }));
  await Promise.resolve();
  fresh.add(msg('q', 9));
  release();
  await p2;
  assert.equal(fresh.total(), 1);
});

test('acknowledging is up to a seq: twice, late or out of order never clears a later arrival', () => {
  // the plain case: offered for A, confirmed: nothing is left
  const plain = Away.create();
  plain.add(msg('r', 1));
  assert.equal(plain.opened('r', plain.seen('r')), true);
  assert.equal(plain.total(), 0);

  // the delayed yes: offered for A, B arrives during the 30 seconds, A is confirmed: B still waits
  const late = Away.create();
  late.add(msg('r', 1)); late.add(msg('r', 2));
  const atOffer = late.seen('r');
  late.add(msg('r', 3, { from: 'desktop-npc@workstation' }));
  assert.equal(late.opened('r', atOffer), true);
  assert.deepEqual([late.total(), late.rows()[0].seq, late.rows()[0].from], [1, 3, 'desktop-npc@workstation']);

  // two snapshots of the same state: reply offered, then Open room clicked, B arrives, the older reply succeeds
  const twice = Away.create();
  twice.add(msg('r', 10));
  const offer = twice.seen('r');
  const click = twice.seen('r');
  assert.equal(twice.opened('r', click), true); // the click clears A
  twice.add(msg('r', 11)); // B
  assert.equal(twice.opened('r', offer), false); // the reply lands: B must stay
  assert.equal(twice.total(), 1);
  // the other order: the reply first, then the click's snapshot
  const other = Away.create();
  other.add(msg('r', 10));
  const o2 = other.seen('r'), c2 = other.seen('r');
  assert.equal(other.opened('r', o2), true);
  other.add(msg('r', 11));
  assert.equal(other.opened('r', c2), false);
  assert.equal(other.total(), 1);
  // the same snapshot acknowledged twice
  assert.equal(other.opened('r', 11), true);
  assert.equal(other.opened('r', 11), false);
  assert.equal(other.total(), 0);

  // no row when the reply was offered (cmc wrote first), a message arrives, the reply is confirmed
  const none = Away.create();
  const before = none.seen('r');
  assert.equal(before, null);
  none.add(msg('r', 5));
  assert.equal(none.opened('r', before), false);
  assert.equal(none.total(), 1);
});

test('S25: where a hub message goes', () => {
  const r = Away.route;
  assert.equal(r({ reason: null, catchUp: true, old: false }), 'drop'); // not for the user
  assert.equal(r({ reason: null, catchUp: false, old: false }), 'drop');
  assert.equal(r({ reason: 'mention', catchUp: true, old: false }), 'list'); // missed a minute ago: silent
  assert.equal(r({ reason: 'mention', catchUp: true, old: true }), 'list'); // missed last week: still listed
  assert.equal(r({ reason: 'handoff', catchUp: false, old: false }), 'tell'); // live, as before
  assert.equal(r({ reason: 'mention', catchUp: false, old: true }), 'drop'); // live with a skewed clock
});

test('S27: quiet lists what would be told; nothing else changes', () => {
  const r = Away.route;
  assert.equal(r({ reason: 'mention', catchUp: false, old: false, quiet: true }), 'list');
  assert.equal(r({ reason: 'handoff', catchUp: false, old: false, quiet: true }), 'list');
  assert.equal(r({ reason: null, catchUp: false, old: false, quiet: true }), 'drop');
  assert.equal(r({ reason: 'mention', catchUp: false, old: true, quiet: true }), 'drop');
  assert.equal(r({ reason: 'mention', catchUp: true, old: true, quiet: true }), 'list');
  assert.equal(r({ reason: 'mention', catchUp: false, old: false, quiet: false }), 'tell');
});

test('S25: the return line is said once, for catch-up only, within the window after a return', () => {
  const say = Away.returnLine;
  const W = Away.RETURN_WINDOW_MS;
  assert.equal(W, 90000);
  const back = { sinceReturn: 0, caught: 3, told: 0, blocked: false, liveDue: false };
  assert.equal(say(back), true); // just back, three caught up
  assert.equal(say({ ...back, sinceReturn: 12000 }), true); // woke, the hub reconnected 12 s later
  assert.equal(say({ ...back, sinceReturn: W }), true);
  assert.equal(say({ ...back, sinceReturn: W + 1 }), false); // after the window: the tray count is the signal
  assert.equal(say({ ...back, sinceReturn: null }), false); // never away (a network blip at the desk), or already said
  assert.equal(say({ ...back, told: 3 }), false); // nothing new since the last line: a second return says nothing
  assert.equal(say({ ...back, caught: 0 }), false); // back, nothing caught up
  assert.equal(say({ ...back, liveDue: true }), false); // a live notice is being told: not twice
  assert.equal(say({ ...back, blocked: true }), false); // still away, or a full-screen app is up
  assert.equal(say({ ...back, caught: 43, told: 3 }), true); // a batch of 40 on top: one line
  assert.equal(say({ ...back, sinceReturn: 30000, windowMs: 10000 }), false);
});

test('S25: the return line is a count and a room, nothing else', () => {
  assert.equal(Away.returnText(1, 'ai-01-roadmap'), '1 notice while you were away, in ai-01-roadmap.');
  assert.equal(Away.returnText(3, 'ai-01-roadmap'), '3 notices while you were away, the latest in ai-01-roadmap.');
  assert.equal(Away.returnText(40, 'r'), '40 notices while you were away, the latest in r.');
});

test('S25: the return line through a day, step by step', () => {
  const step = Away.returnStep;
  const at = (s, over) => step(s, { now: 0, away: false, blocked: false, liveDue: false, ...over });
  let s = { returnedAt: null, caught: 0, told: 0 };
  const keep = (r) => { s = { ...s, returnedAt: r.returnedAt, told: r.told }; return r.say; };

  // a network blip at the desk: two caught up, the replay ends, nothing is said, now or at a later return
  s.caught = 2;
  assert.equal(keep(at(s, { now: 1000 })), 0);
  s.returnedAt = 500000; // away and back much later
  assert.equal(keep(at(s, { now: 500000 })), 0);

  // sleep and wake: back at t, the hub reconnects and replays 40, the replay ends 12 s later
  s = { returnedAt: 1000000, caught: 2, told: 2 };
  assert.equal(keep(at(s, { now: 1000000 })), 0); // the return itself: nothing caught up yet
  assert.equal(s.returnedAt, 1000000);
  s.caught = 42;
  assert.equal(keep(at(s, { now: 1012000 })), 40); // one line, for the batch
  assert.equal(s.returnedAt, null);
  assert.equal(keep(at(s, { now: 1013000 })), 0); // a second replay end: nothing more

  // the PC stayed up while the user was away: the replay ends while away, the return says it
  s.caught = 45;
  assert.equal(keep(at(s, { now: 2000000, away: true })), 0);
  assert.equal(s.told, 42, 'kept for the return');
  s.returnedAt = 2600000;
  assert.equal(keep(at(s, { now: 2600000 })), 3);

  // a full-screen app is up when the replay ends: no line, and none later
  s = { returnedAt: 3000000, caught: 50, told: 45 };
  assert.equal(keep(at(s, { now: 3005000, blocked: true })), 0);
  assert.equal(keep(at(s, { now: 3010000 })), 0);

  // a live notice is being told as the user returns: no line, and the replay ending a moment later adds none
  s = { returnedAt: 4000000, caught: 53, told: 50 };
  assert.equal(keep(at(s, { now: 4000000, liveDue: true })), 0);
  assert.equal(s.returnedAt, null);
  s.caught = 55;
  assert.equal(keep(at(s, { now: 4005000 })), 0);

  // the replay ends after the window: the tray count is the signal
  s = { returnedAt: 5000000, caught: 60, told: 55 };
  assert.equal(keep(at(s, { now: 5000000 + Away.RETURN_WINDOW_MS + 1 })), 0);
  assert.equal(s.told, 60);
});
