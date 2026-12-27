// C1: the truth about a click. The system call (clickOnce) reports three outcomes --
// confirmed, definitely not clicked, and unknown -- and stops the helper before the
// result goes out. These tests drive the fake child, not a real helper (Windows only).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { CLICK_SCRIPT, WORDS, clickOnce } = require('../src/click.js');
const C = require('../src/core/click.js');

const go = { hwnd: 5, bounds: { x: 100, y: 100, width: 800, height: 600 }, at: { x: 500, y: 400 }, pid: 7 };

// A fake helper child, like test/click.test.js's. end() records the order and may throw;
// kill() flags the child and may throw.
function fakeChild(over = {}) {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stdin = new EventEmitter();
  child.stdin.writes = 0;
  child.stdin.sent = null;
  child.stdin.end = (s = '') => {
    child.stdin.writes += 1;
    child.stdin.sent = s;
    if (over.endThrows) throw new Error('write failed');
  };
  child.kill = () => {
    if (over.killThrows) throw new Error('kill failed');
    child.killed = true;
  };
  return child;
}

test('T1: a confirmed click settles at once, killed before the await resumes', async () => {
  const child = fakeChild();
  let asked = 0;
  const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => { asked++; return go; } });
  assert.equal(asked, 0); // nothing asked before the helper is ready
  child.stdout.emit('data', '#ready\r\n');
  assert.equal(asked, 1);
  child.stdout.emit('data', '#clicked back\r\n'); // helper never closes
  assert.deepEqual(await result, { word: 'clicked', back: true });
  assert.equal(child.killed, true); // stopped before the result, before any timeout
});

test('T2: after the order, close/error/write-throw/timeout all settle unknown', async () => {
  // close with no answer: the helper already closed, so no kill
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n');
    child.emit('close', 0);
    assert.deepEqual(await result, { word: 'unknown' });
    assert.equal(child.killed, undefined);
    assert.equal(child.stdin.writes, 1);
  }
  // child error
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n');
    child.emit('error', new Error('x'));
    assert.deepEqual(await result, { word: 'unknown' });
    assert.equal(child.killed, true);
    assert.equal(child.stdin.writes, 1);
  }
  // the order write throws
  {
    const child = fakeChild({ endThrows: true });
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n');
    assert.deepEqual(await result, { word: 'unknown' });
    assert.equal(child.killed, true);
    assert.equal(child.stdin.writes, 1);
  }
  // timeout
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go, timeout: 5 });
    child.stdout.emit('data', '#ready\r\n');
    assert.deepEqual(await result, { word: 'unknown' });
    assert.equal(child.killed, true);
    assert.equal(child.stdin.writes, 1);
  }
});

test('T3: before the order, every problem is failed (or its own reason)', async () => {
  // spawn throws: no child, no kill
  assert.deepEqual(await clickOnce({ spawn: () => { throw new Error('x'); }, paths: ['x'], env: {}, last: () => go }), { word: 'failed' });
  // child error before ready
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.emit('error', new Error('x'));
    assert.deepEqual(await result, { word: 'failed' });
    assert.equal(child.killed, true);
    assert.equal(child.stdin.sent, null);
  }
  // close before ready: already closed, no kill
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.emit('close', 0);
    assert.deepEqual(await result, { word: 'failed' });
    assert.equal(child.killed, undefined);
    assert.equal(child.stdin.sent, null);
  }
  // timeout before ready
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go, timeout: 5 });
    assert.deepEqual(await result, { word: 'failed' });
    assert.equal(child.killed, true);
    assert.equal(child.stdin.sent, null);
  }
  // last() refuses
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => ({ why: 'no' }) });
    child.stdout.emit('data', '#ready\r\n');
    assert.deepEqual(await result, { word: 'failed', why: 'no' });
    assert.equal(child.killed, true);
    assert.doesNotMatch(child.stdin.sent || '', /^\d/); // no order numbers
  }
  // last() throws
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => { throw new Error('x'); } });
    child.stdout.emit('data', '#ready\r\n');
    assert.deepEqual((await result).word, 'failed');
    assert.equal(child.killed, true);
  }
  // last() gives a bad number
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => ({ ...go, at: { x: 1.5, y: 2 } }) });
    child.stdout.emit('data', '#ready\r\n');
    assert.deepEqual((await result).word, 'failed');
    assert.equal(child.killed, true);
    assert.equal(child.stdin.sent, ''); // the empty end() may stay
  }
});

test('T4: each refusal word, split chunks, CRLF, and blank/ready lines first', async () => {
  for (const word of WORDS) {
    if (word === 'clicked') continue;
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n');
    child.stdout.emit('data', `#${word}\r\n`);
    assert.deepEqual(await result, { word }, word);
  }
  // an answer split across chunks
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n');
    child.stdout.emit('data', '#clicked ');
    child.stdout.emit('data', 'back\r\n');
    assert.deepEqual(await result, { word: 'clicked', back: true });
  }
  // two lines in one chunk: the first valid one wins
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n');
    child.stdout.emit('data', '#clicked away\r\n#busy\r\n');
    assert.deepEqual(await result, { word: 'clicked', back: false });
  }
  // a blank line, then a repeated #ready, then the answer
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n');
    child.stdout.emit('data', '\r\n#ready\r\n#clicked back\r\n');
    assert.deepEqual(await result, { word: 'clicked', back: true });
  }
});

test('T5a: the first valid answer sticks through a later error, answer or close', async () => {
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n');
    child.stdout.emit('data', '#busy\r\n');
    child.emit('error', new Error('x'));
    assert.deepEqual(await result, { word: 'busy' });
  }
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n');
    child.stdout.emit('data', '#clicked back\r\n#desk\r\n');
    assert.deepEqual(await result, { word: 'clicked', back: true });
  }
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n');
    child.stdout.emit('data', '#outside\r\n');
    child.emit('close', 0);
    assert.deepEqual(await result, { word: 'outside' });
  }
});

test('T5b: a bad line after the order settles unknown at once', async () => {
  for (const bad of ['#clicked', '#clicked maybe', '#constructor', '#busy back', '#failed away']) {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n');
    child.stdout.emit('data', `${bad}\r\n#clicked back\r\n`);
    assert.deepEqual(await result, { word: 'unknown' }, bad);
  }
  // 4097 characters with no line end: holds at most 4096
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n');
    child.stdout.emit('data', 'x'.repeat(4097));
    child.stdout.emit('data', '#clicked back\r\n');
    assert.deepEqual(await result, { word: 'unknown' });
  }
  // an unfinished line, then close: it counts for nothing
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n');
    child.stdout.emit('data', '#clicked');
    child.emit('close', 0);
    assert.deepEqual(await result, { word: 'unknown' });
  }
});

test('T5c: an answer from before the order never counts', async () => {
  // before #ready
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#clicked back\r\n#ready\r\n');
    child.emit('close', 0);
    assert.deepEqual(await result, { word: 'unknown' }); // the order went out, no answer after
  }
  // in the same chunk as #ready
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n#clicked back\r\n');
    child.emit('close', 0);
    assert.deepEqual(await result, { word: 'unknown' });
  }
  // emitted inside last()
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => { child.stdout.emit('data', '#clicked back\r\n'); return go; } });
    child.stdout.emit('data', '#ready\r\n');
    child.emit('close', 0);
    assert.deepEqual(await result, { word: 'unknown' });
  }
  // 4097 characters before the order: failed, no order written
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', 'x'.repeat(4097));
    assert.deepEqual(await result, { word: 'failed' });
    assert.equal(child.stdin.sent, null);
  }
});

test('T6: one write; late events and a throwing kill change nothing', async () => {
  // #ready twice: still one order write
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n');
    child.stdout.emit('data', '#ready\r\n');
    assert.equal(child.stdin.writes, 1);
    child.stdout.emit('data', '#clicked back\r\n');
    assert.deepEqual(await result, { word: 'clicked', back: true });
  }
  // events after the result never change it, and nothing throws
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n');
    child.stdout.emit('data', '#busy\r\n');
    assert.deepEqual(await result, { word: 'busy' });
    child.stdout.emit('data', '#clicked back\r\n');
    child.emit('close', 0);
    child.emit('error', new Error('x'));
  }
  // a kill that throws: the chosen word still resolves
  for (const [drive, want] of [
    [(c) => { c.stdout.emit('data', '#ready\r\n'); c.stdout.emit('data', '#clicked back\r\n'); }, { word: 'clicked', back: true }],
    [(c) => { c.stdout.emit('data', '#ready\r\n'); c.stdout.emit('data', '#busy\r\n'); }, { word: 'busy' }],
    [(c) => { c.stdout.emit('data', '#ready\r\n'); }, { word: 'unknown' }],
  ]) {
    const child = fakeChild({ killThrows: true });
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go, timeout: 5 });
    drive(child);
    assert.deepEqual(await result, want);
  }
});

test('T7: the script maps SendInput 0/1 failed, 2 unknown, 3/4 clicked', () => {
  assert.match(CLICK_SCRIPT, /if \(sent < 2\) return "failed";/);
  assert.match(CLICK_SCRIPT, /if \(sent == 2\) return "unknown";/);
  assert.match(CLICK_SCRIPT, /return back \? "clicked back" : "clicked away";/);
  // the extra button-up for 2 is kept, and every earlier check stays before the click
  const extraUp = CLICK_SCRIPT.indexOf('if (sent == 2) SendInput(1');
  const refuse = CLICK_SCRIPT.indexOf('if (under != "plain") return under;');
  const send = CLICK_SCRIPT.indexOf('SendInput(4, batch');
  assert.ok(extraUp > 0);
  assert.ok(refuse > 0 && refuse < send);
});

test('T8: the unknown sentence, every refusal unchanged, and the overlay path', () => {
  assert.equal(C.WHY.unknown, "I couldn't confirm the click. Check the app before trying again.");
  assert.equal(C.refused('clicked'), null);
  assert.equal(C.refused('unknown'), C.WHY.unknown);
  for (const w of ['busy', 'desk', 'admin', 'moved', 'outside', 'secret', 'unsure', 'failed', 'nonsense'])
    assert.equal(typeof C.refused(w), 'string', w);
  assert.equal(C.WHY.failed, "I couldn't click there."); // the base sentence is untouched
});

test('T8: the overlay says unknown when the answer to click:go is lost', async () => {
  const settle = loadSettleOffer();
  for (const [go, want] of [
    [() => Promise.reject(new Error('ipc')), C.WHY.unknown],
    [() => undefined, C.WHY.unknown],
    [() => ({ ok: false, say: 'The window moved, so I clicked nothing.' }), 'The window moved, so I clicked nothing.'],
  ]) {
    settle.said.length = 0;
    settle.setOffer({ kind: 'click', id: 'k1', name: 'Notes' });
    settle.setGo(go);
    assert.equal(await settle.settleOffer(true), true);
    assert.equal(settle.said.filter((e) => e[0] === 'clickGo').length, 1); // called once
    assert.deepEqual(settle.said.find((e) => e[0] === 'say'), ['say', want]);
  }
});

test('T9: the pure outcome function, and click:go uses it', () => {
  assert.deepEqual(C.outcome('clicked'), { ok: true, say: null, log: 'clicked once' });
  for (const w of ['busy', 'desk', 'admin', 'moved', 'outside', 'secret', 'unsure', 'failed'])
    assert.deepEqual(C.outcome(w), { ok: false, say: C.WHY[w], log: 'not clicked' }, w);
  assert.deepEqual(C.outcome('unknown'), { ok: false, say: C.WHY.unknown, log: 'unconfirmed' });

  const main = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
  const clickGo = main.slice(main.indexOf("ipc.handle('click:go'"), main.indexOf("ipc.handle('click:cancel'"));
  assert.match(clickGo, /Click\.outcome\(/);
  assert.match(clickGo, /lastClick = null/); // a new attempt clears the old one first
  assert.match(clickGo, /console\.error\('\[click\] failed'\)/); // fixed text in catch
  assert.match(clickGo, /bus\.emit\('click', \{ ok/);
  assert.doesNotMatch(clickGo, /error\.message/);
});

// ---- the real settleOffer out of npc.js, with the click branch's dependencies stubbed ----
function loadSettleOffer() {
  const src = fs.readFileSync(path.join(__dirname, '../src/renderer/npc.js'), 'utf8');
  const m = src.match(/^async function settleOffer\(yes\) \{[\s\S]*?^}/m);
  assert.ok(m, 'settleOffer is in npc.js');
  const said = [];
  let go;
  const api = {
    clickCancel() { said.push(['cancel']); },
    clickGo() { said.push(['clickGo']); return go(); },
    privateDrop() {}, privateKeep: () => ({}),
    contactsAnswer: () => ({}), contactsCancel() {},
    deskCancel() {}, hubCancel() {}, deskOpen: () => ({}), hubPost: () => ({}),
  };
  const say = (t) => said.push(['say', t]);
  const showNote = (t) => said.push(['note', t]);
  const showChip = (t) => said.push(['chip', t]);
  const hideBubble = () => said.push(['hide']);
  const dropOffer = () => said.push(['drop']);
  const offerShowing = () => true;
  const body = `let chips = []; let offer = null;\n${m[0]}\nreturn { settleOffer, setOffer: (o) => { offer = o; } };`;
  const factory = new Function('offerShowing', 'dropOffer', 'api', 'hideBubble', 'showNote', 'showChip', 'say', 'NpcClick', body);
  const f = factory(offerShowing, dropOffer, api, hideBubble, showNote, showChip, say, C);
  f.setGo = (fn) => { go = fn; }; // shares the `go` that api.clickGo reads
  return Object.assign(f, { said });
}

test('T13: close/error inside last() fixes the result; the order is never written', async () => {
  for (const kind of ['close', 'error']) {
    const child = fakeChild();
    const result = clickOnce({
      spawn: () => child, paths: ['x'], env: {},
      last: () => { child.emit(kind, kind === 'close' ? 0 : new Error('x')); return go; },
    });
    child.stdout.emit('data', '#ready\r\n');
    child.stdout.emit('data', '#clicked back\r\n');
    assert.deepEqual(await result, { word: 'failed' }, kind);
    assert.doesNotMatch(child.stdin.sent || '', /^\d/, `${kind}: no order numbers`); // no order written
  }
});

test('T14: more than 4096 characters before the order is failed, no order written', async () => {
  // inside last()
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => { child.stdout.emit('data', 'x'.repeat(4097)); return go; } });
    child.stdout.emit('data', '#ready\r\n');
    child.stdout.emit('data', '#clicked back\r\n');
    assert.deepEqual(await result, { word: 'failed' });
    assert.doesNotMatch(child.stdin.sent || '', /^\d/);
  }
  // in one chunk before #ready
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', 'x'.repeat(4097));
    child.stdout.emit('data', '#ready\r\n');
    child.stdout.emit('data', '#clicked back\r\n');
    assert.deepEqual(await result, { word: 'failed' });
    assert.doesNotMatch(child.stdin.sent || '', /^\d/);
  }
  // in one chunk after #ready
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n' + 'x'.repeat(4097));
    child.stdout.emit('data', '#clicked back\r\n');
    assert.deepEqual(await result, { word: 'failed' });
    assert.doesNotMatch(child.stdin.sent || '', /^\d/);
  }
  // built up over several chunks, #ready arriving last
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', 'x'.repeat(2000));
    child.stdout.emit('data', 'x'.repeat(2000));
    child.stdout.emit('data', '#ready\r\n' + 'x'.repeat(100));
    child.stdout.emit('data', '#clicked back\r\n');
    assert.deepEqual(await result, { word: 'failed' });
    assert.doesNotMatch(child.stdin.sent || '', /^\d/);
  }
  // exactly 4096 characters in all: at the limit, a normal order and answer
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
    child.stdout.emit('data', '#ready\r\n' + 'x'.repeat(4096 - 8));
    child.stdout.emit('data', '#clicked back\r\n');
    assert.deepEqual(await result, { word: 'clicked', back: true });
  }
});

test('T15: the answer in the same chunk as #ready never counts, even through the order write', async () => {
  const child = fakeChild();
  const origEnd = child.stdin.end.bind(child.stdin);
  child.stdin.end = (s = '') => {
    origEnd(s);
    child.stdout.emit('data', '\n'); // one more line end on stdout as the order goes out
  };
  const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go });
  child.stdout.emit('data', '#ready\r\n#clicked back\r\n');
  child.emit('close', 0);
  assert.deepEqual(await result, { word: 'unknown' }); // never clicked
});

test('T16: last() throwing, and a timeout before ready with a throwing kill, both resolve failed', async () => {
  // last() throws
  {
    const child = fakeChild();
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => { throw new Error('x'); } });
    child.stdout.emit('data', '#ready\r\n');
    assert.equal((await result).word, 'failed');
    assert.doesNotMatch(child.stdin.sent || '', /^\d/);
  }
  // timeout before ready, kill throws
  {
    const child = fakeChild({ killThrows: true });
    const result = clickOnce({ spawn: () => child, paths: ['x'], env: {}, last: () => go, timeout: 5 });
    assert.deepEqual(await result, { word: 'failed' });
    assert.doesNotMatch(child.stdin.sent || '', /^\d/);
  }
});
