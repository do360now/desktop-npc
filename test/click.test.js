const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { spawn } = require('node:child_process');
const C = require('../src/core/click.js');
const P = require('../src/core/point.js');
const Desk = require('../src/core/desk.js');
const Courier = require('../src/core/courier.js');
const Chips = require('../src/core/chips.js');
const FrontShot = require('../src/core/screen.js');
const WinCtx = require('../src/core/winctx.js');
const { parseReply } = require('../src/reply.js');
const { CLICK_SCRIPT, WORDS, clickOnce } = require('../src/click.js');

const win = (over = {}) => WinCtx.parseLine(JSON.stringify({
  hwnd: 1234, pid: 42, exe: 'Notepad', app: 'Notepad', title: 'notes', cls: 'Notepad', min: false,
  bounds: [100, 100, 800, 600], monitor: [0, 0, 1920, 1080], ...over,
}));
const notes = { id: 'd1', name: 'Notes', kind: 'app', on: true, path: 'C:\\Links\\Notes.lnk', exe: 'C:\\Windows\\notepad.exe' };
const frame = { x: 100, y: 100, width: 800, height: 600 };
const ask = (over = {}) => C.allowClick({ on: true, ownPid: 7, info: win(), entry: notes, point: { x: 0.5, y: 0.5 }, crop: frame, frame, ...over });

test('allowClick(): a ticked app and an inside spot pass', () => {
  assert.deepEqual(ask(), { ok: true, at: { x: 500, y: 400 } });
});

test('allowClick(): every floor refuses with its own sentence', () => {
  const why = (over) => { const r = ask(over); assert.equal(r.ok, false, JSON.stringify(over)); assert.equal(r.at, undefined); return r.why; };
  assert.equal(C.allowClick().ok, false);
  assert.equal(why({ on: false }), C.WHY.off);
  assert.equal(why({ on: 'yes' }), C.WHY.off);
  assert.equal(why({ supported: false }), C.WHY.platform);
  assert.equal(why({ quiet: true }), C.WHY.quiet);
  assert.equal(why({ locked: true }), FrontShot.WHY.locked);
  assert.equal(why({ info: null }), FrontShot.WHY.none);
  assert.equal(why({ info: win({ pid: 7 }) }), FrontShot.WHY.own);
  assert.equal(why({ info: win({ cls: 'Shell_TrayWnd' }) }), FrontShot.WHY.shell);
  assert.equal(why({ info: win({ exe: 'consent' }) }), FrontShot.WHY.shell);
  assert.equal(why({ info: win({ min: true }) }), FrontShot.WHY.minimized);
  assert.equal(why({ info: win({ title: 'Bitwarden' }) }), FrontShot.WHY.excluded);
  assert.equal(why({ exclusions: ['notes'] }), FrontShot.WHY.excluded);
  assert.equal(why({ info: win({ title: 'Zoom Meeting' }) }), FrontShot.WHY.call);
  assert.equal(why({ entry: null }), C.WHY.desk);
  assert.equal(why({ entry: { ...notes, on: false } }), C.WHY.desk);
  assert.equal(why({ entry: { ...notes, kind: 'file' } }), C.WHY.desk);
  assert.equal(why({ entry: { ...notes, exe: '' } }), C.WHY.desk);
  assert.equal(why({ info: win({ exe: 'Code' }) }), C.WHY.desk);
  for (const point of [null, { x: 1.2, y: 0.5 }, { x: '0.5', y: 0.5 }]) assert.equal(why({ point }), C.WHY.outside);
  assert.equal(why({ crop: null }), C.WHY.outside);
  assert.equal(why({ frame: null }), C.WHY.outside);
  assert.equal(why({ frame: { x: 600, y: 100, width: 300, height: 600 } }), C.WHY.outside); // the picture is of elsewhere
});

test('allowClick(): the close corner is 48 by 32, and no more', () => {
  const at = (x, y) => ask({ point: { x: (x - 100) / 799, y: (y - 100) / 599 } });
  assert.deepEqual([at(899, 100), at(852, 131)].map((r) => r.why), [C.WHY.corner, C.WHY.corner]);
  assert.deepEqual(at(851, 110).at, { x: 851, y: 110 });
  assert.deepEqual(at(890, 132).at, { x: 890, y: 132 });
});

test('entryFor(): the ticked app whose program it is, through a shortcut too', () => {
  const list = [{ ...notes, id: 'd0', on: false }, { ...notes, id: 'f', kind: 'file' }, notes];
  assert.equal(C.entryFor(win(), list), notes);
  assert.equal(C.entryFor(win({ exe: 'Code' }), list), null);
  assert.equal(C.entryFor(null, list), null);
});

test('sameWindow(): the window itself, not only its program and place', () => {
  assert.equal(C.sameWindow(win(), win()), true);
  assert.equal(C.sameWindow(win(), win({ title: '*notes' })), true);
  assert.equal(C.sameWindow(win(), win({ hwnd: 99 })), false); // another window, exactly on top
  assert.equal(C.sameWindow(win(), win({ bounds: [150, 100, 800, 600] })), false);
  assert.equal(C.sameWindow(win({ hwnd: undefined }), win({ hwnd: undefined })), false);
  assert.equal(C.sameWindow(win(), null), false);
});

test('words: only "click it" clicks, and it answers nothing else', () => {
  for (const t of ['click it', 'Click it.', 'click it please', 'CLICK IT!']) assert.equal(C.answer(t), 'yes', t);
  for (const t of ['no', 'cancel', "don't click it", "Don't click.", 'don\u2019t click it']) assert.equal(C.answer(t), 'no', t);
  for (const t of ['yes', 'ok', 'do it', 'go ahead', 'send it', 'open it', 'bring it', 'post it']) assert.equal(C.answer(t), 'hint', t);
  for (const t of ['', 'click it twice', 'click', 'click the Save button', 'what is it?', null]) assert.equal(C.answer(t), null, String(t));
  for (const which of ['post', 'open', 'front', 'contact', 'private', 'screen']) assert.equal(Desk.answer('click it', which), null, which);
  assert.equal(Courier.isSendWord('click it'), false);
  assert.equal(Courier.isYes('click it'), false);
});

test('wantsClick(): asked for a click, one', () => {
  for (const t of ['click the Format menu', 'Click Save', 'please click it', 'can you click OK?', 'ok, click that']) assert.equal(P.wantsClick(t), true, t);
  for (const t of ['where do I click?', "don't click Save", 'double-click the icon', 'right click it', 'click twice on it', 'clicks', 'what happens if I click it', '', undefined]) assert.equal(P.wantsClick(t), false, String(t));
});

test('the offer: ids of its own, once, 30 seconds, and the chips carry the id only', () => {
  let now = 0;
  const confirm = C.createConfirm({ now: () => now });
  const offer = confirm.propose({ entry: notes, seen: { window: win() }, point: { x: 0.1, y: 0.2 } });
  assert.match(offer.id, /^k\d+$/);
  assert.equal(Desk.stillTicked(offer, notes), true);
  assert.deepEqual(Chips.forClick(offer.id).map((c) => [c.label, c.arg]), [['Click', offer.id], ['Cancel', offer.id]]);
  assert.ok(confirm.take(offer.id));
  assert.equal(confirm.take(offer.id), null);
  const late = confirm.propose({ entry: notes, seen: {}, point: { x: 0, y: 0 } });
  now = Courier.CONFIRM_MS + 1;
  assert.equal(confirm.take(late.id), null);
});

test('sentences: no path, no title; the record holds for two minutes', () => {
  for (const t of [C.offerText('Notes'), C.offerSpoken('Notes'), C.done('Notes')]) assert.doesNotMatch(t, /[\\/]|\.exe/);
  assert.equal(C.refused('clicked'), null);
  for (const w of ['busy', 'desk', 'admin', 'moved', 'outside', 'secret', 'unsure', 'failed', 'nonsense']) assert.equal(typeof C.refused(w), 'string', w);
  assert.equal(C.said(null, 0), false);
  assert.equal(C.said({ id: 'k1', at: 1000 }, 2000), true);
  assert.equal(C.said({ id: 'k1', at: 1000 }, 1000 + C.SAY_MS), false);
});

// ---- what a reply may say about a click ----
const say = (text, opts = {}) => parseReply(JSON.stringify({ say: text, actions: [], next_check_seconds: 60, ...(opts.point ? { point: opts.point } : {}) }),
  { kind: 'typed', ...opts }).say;

test('"I clicked it" goes unless the harness clicked', () => {
  assert.equal(say('I clicked it.', { said: 'did you click it?', clicked: true }), 'I clicked it.');
  for (const opts of [
    { said: 'did you click it?' }, // S31's gap: the turn after the picture
    { said: 'click it for me' },
    { said: 'go ahead', afterShot: true }, // no such word, but a window was just shown
    { said: 'did you click it?', clicked: 'true' }, // the flag is main's, and nothing but true
  ]) assert.doesNotMatch(say('I clicked it.', opts), /I clicked/, JSON.stringify(opts));
  // a delivered click covers that click: not a promise of another one, not typing
  assert.doesNotMatch(say("I'll click it again now.", { said: 'again', clicked: true, afterShot: true }), /click it again/);
  assert.doesNotMatch(say('I typed your name.', { said: 'did you type it?', clicked: true }), /I typed/);
  // the picture's own turn: never, whatever came before
  assert.doesNotMatch(say('I clicked Save.', { screen: true, said: 'click Save', clicked: true }), /I clicked/);
});

test('ordinary talk keeps its words', () => {
  for (const [said, text] of [['how was your day?', 'I hit a snag, but I closed the day well.'], ['tell me a story', 'So I pressed on through the rain.'],
    ['what did you pick?', 'I selected the blue one.'], ['what type of music?', 'I typed up a list once.']]) assert.equal(say(text, { said }), text);
});

test('a click asked for and pointed at: the fallback does not contradict the card', () => {
  const opts = { screen: true, said: 'click Save', point: { x: 0.5, y: 0.5 } };
  assert.equal(say('I clicked Save.', opts), 'I marked the spot.');
  assert.equal(say('It is in the corner. Clicking it now.', opts), 'It is in the corner.');
});

// ---- the system call ----
function fakeChild() {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stdin = new EventEmitter();
  child.stdin.sent = null;
  child.stdin.end = (s = '') => { child.stdin.sent = s; };
  child.kill = () => { child.killed = true; };
  return child;
}
const go = { hwnd: 5, bounds: frame, at: { x: 500, y: 400 }, pid: 7 };

test('clickOnce(): nothing is sent before ready, then one line of numbers', async () => {
  const child = fakeChild();
  let asked = 0, call;
  const result = clickOnce({ spawn: (...a) => { call = a; return child; }, paths: ['C:\\x\\a b.exe'], env: {}, last: () => { asked++; return go; } });
  assert.equal(asked, 0);
  child.stdout.emit('data', '#rea');
  assert.equal(child.stdin.sent, null);
  child.stdout.emit('data', 'dy\r\n');
  child.stdout.emit('data', '\r\n');
  assert.equal(asked, 1);
  assert.equal(child.stdin.sent, '5 100 100 800 600 500 400 7\n');
  child.stdout.emit('data', '#clicked back\r\n');
  child.emit('close', 0);
  assert.deepEqual(await result, { word: 'clicked', back: true });
  assert.doesNotMatch(call[1].join(' '), /a b\.exe/);
  assert.equal(call[2].env.AI01_CLICK, 'C:\\x\\a b.exe');
});

test('clickOnce(): a last check that fails, a bad number, a crash and a hang click nothing', async () => {
  const run = async (last, after = () => {}, timeout = 10000) => {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last, timeout });
    if (last) child.stdout.emit('data', '#ready\r\n');
    after(child);
    return [await result, child];
  };
  let [r, child] = await run(() => ({ why: 'no' }));
  assert.deepEqual([r.word, r.why, child.stdin.sent], ['failed', 'no', '']);
  [r, child] = await run(() => ({ ...go, at: { x: 1.5, y: 2 } }));
  assert.deepEqual([r.word, child.stdin.sent], ['failed', '']);
  [r, child] = await run(() => { throw new Error('x'); });
  assert.deepEqual([r.word, child.stdin.sent], ['failed', '']);
  [r] = await run(() => go, (c) => c.emit('close', 1));
  assert.equal(r.word, 'unknown');
  [r] = await run(() => go, (c) => { c.stdout.emit('data', '#constructor\r\n'); c.emit('close', 0); });
  assert.equal(r.word, 'unknown');
  [r, child] = await run(null, () => {}, 5);
  assert.deepEqual([r.word, child.killed, child.stdin.sent], ['failed', true, null]);
  assert.equal((await clickOnce({ spawn: () => { throw new Error('x'); }, paths: ['x'], last: () => go })).word, 'failed');
});

test('the script: one SendInput for move, down, up and move back; no keys', () => {
  assert.match(CLICK_SCRIPT, /Move\(at\.X, at\.Y\), Mouse\(down, 0, 0\), Mouse\(up, 0, 0\), Move\(was\.X, was\.Y\)/);
  assert.doesNotMatch(CLICK_SCRIPT, /KEYBDINPUT|keybd_event|mouse_event|SendKeys/);
});

test('the script: a password box, or no clear answer, is refused before the click', () => {
  const refuse = CLICK_SCRIPT.indexOf('if (under != "plain") return under;');
  assert.ok(refuse > 0 && refuse < CLICK_SCRIPT.indexOf('SendInput(4, batch'));
  assert.ok(WORDS.includes('secret') && WORDS.includes('unsure'));
  assert.match(C.refused('secret'), /password box/);
  assert.match(C.refused('unsure'), /password box/);
  assert.notEqual(C.refused('secret'), C.refused('unsure'));
});

test('the real script compiles, and refuses a window that is not there', { skip: process.platform !== 'win32' }, async () => {
  const r = await clickOnce({ spawn, paths: ['C:\\nowhere\\ai01-test.exe'], timeout: 60000, last: () => ({ ...go, hwnd: 2147483646 }) });
  assert.ok(['moved', 'busy'].includes(r.word), r.word); // busy: somebody is holding a key
});
