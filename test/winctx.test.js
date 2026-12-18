const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const W = require('../src/core/winctx.js');
const { lineReader, createWindowWatch, helperCommand, raiseWindow, RAISE_SCRIPT } = require('../src/windows.js');

// A real line from the helper on a 1600x900 monitor: Brave maximised.
const BRAVE = '{"pid":900,"exe":"brave","app":"Brave Browser","title":"Home / X - Brave","cls":"Chrome_WidgetWin_1","min":false,"bounds":[-8,-8,1616,868],"monitor":[0,0,1600,900]}';

test('parses a helper line', () => {
  const info = W.parseLine(BRAVE);
  assert.equal(info.app, 'Brave Browser');
  assert.equal(info.exe, 'brave');
  assert.equal(info.title, 'Home / X - Brave');
  assert.deepEqual(info.bounds, { x: -8, y: -8, width: 1616, height: 868 });
  assert.deepEqual(info.monitorBounds, { x: 0, y: 0, width: 1600, height: 900 });
  assert.equal(info.fullscreen, false); // maximised is not full screen
  assert.equal(info.shell, false);
});

test('ignores what is not a helper line', () => {
  for (const line of ['', 'hello', '[1,2]', 'null', '{"pid":1}', '{"bounds":[0,0,1],"monitor":[0,0,1,1]}']) {
    assert.equal(W.parseLine(line), null, line);
  }
  assert.deepEqual(W.parseLine('{"none":true}'), { none: true });
});

test('app falls back to the program name; control characters go', () => {
  const info = W.parseLine('{"exe":"Code","app":"","title":"a\\nb\\u0007c","cls":"X","bounds":[0,0,10,10],"monitor":[0,0,100,100]}');
  assert.equal(info.app, 'Code');
  assert.equal(info.title, 'a b c');
});

test('full screen: covers the whole monitor, within two pixels', () => {
  const m = { x: 1920, y: 0, width: 2560, height: 1440 };
  assert.ok(W.isFullscreen({ x: 1920, y: 0, width: 2560, height: 1440 }, m));
  assert.ok(W.isFullscreen({ x: 1919, y: -1, width: 2562, height: 1442 }, m));
  assert.ok(!W.isFullscreen({ x: 1912, y: -8, width: 2576, height: 1416 }, m)); // maximised over the taskbar's work area
  assert.ok(!W.isFullscreen({ x: 1912, y: -8, width: 2576, height: 1456 }, m)); // maximised with an auto-hide taskbar
  assert.ok(!W.isFullscreen({ x: 0, y: 0, width: 2560, height: 1440 }, m)); // same size, other monitor
  assert.ok(!W.isFullscreen({ x: 1920, y: 0, width: 2560, height: 1440 }, { x: 0, y: 0, width: 0, height: 0 }));
});

test('the desktop and minimised windows are never full screen', () => {
  const desk = W.parseLine('{"exe":"explorer","cls":"WorkerW","bounds":[0,0,1600,900],"monitor":[0,0,1600,900]}');
  assert.equal(desk.shell, true);
  assert.equal(desk.fullscreen, false);
  const video = W.parseLine('{"exe":"vlc","app":"VLC media player","cls":"Qt5QWindowIcon","bounds":[0,0,1600,900],"monitor":[0,0,1600,900]}');
  assert.equal(video.fullscreen, true);
  const min = W.parseLine('{"exe":"vlc","min":true,"cls":"Q","bounds":[0,0,1600,900],"monitor":[0,0,1600,900]}');
  assert.equal(min.fullscreen, false);
});

test('display selection: most overlap, else the nearest', () => {
  const displays = [
    { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 } },
    { id: 2, bounds: { x: 1920, y: 0, width: 2560, height: 1440 } },
  ];
  assert.equal(W.displayFor(displays, { x: 100, y: 100, width: 800, height: 600 }).id, 1);
  assert.equal(W.displayFor(displays, { x: 1800, y: 100, width: 800, height: 600 }).id, 2); // straddles, mostly on 2
  assert.equal(W.displayFor(displays, [1920, 0, 2560, 1440]).id, 2);
  assert.equal(W.displayFor(displays, { x: 9000, y: 0, width: 10, height: 10 }).id, 2); // off every screen
  assert.equal(W.displayFor([], { x: 0, y: 0, width: 1, height: 1 }), null);
});

test('the cursor dwell: another display for three seconds, once', () => {
  const d = W.createDwell(3000);
  d.set(1);
  assert.equal(d.update(1, 0), null);
  assert.equal(d.update(2, 1000), null);
  assert.equal(d.update(2, 3500), null); // 2.5 s
  assert.equal(d.update(1, 3600), null); // back: starts over
  assert.equal(d.update(2, 4000), null);
  assert.equal(d.update(2, 7000), 2);
  assert.equal(d.update(2, 9000), null); // already there
});

test('exclusions: app or program name, or a marker in the title', () => {
  const info = (app, title, exe = '') => ({ app, exe, title });
  assert.ok(W.isExcluded(info('1Password', 'Vault')));
  assert.ok(W.isExcluded(info('KeePassXC Password Manager', 'db', 'KeePassXC')));
  assert.ok(W.isExcluded(info('Microsoft Edge', 'Bank - [InPrivate] - Microsoft Edge')));
  assert.ok(W.isExcluded(info('Firefox', 'Mozilla Firefox Private Browsing')));
  assert.ok(!W.isExcluded(info('Visual Studio Code', 'brain.js - desktop-npc')));
  assert.ok(W.isExcluded(info('My Bank', 'Accounts'), ['my bank']));
  assert.ok(W.isExcluded(info('Chrome', 'Chase - Online Banking'), ['Online Banking']));
  assert.ok(W.isExcluded(info('', '', 'bankapp.exe'), ['BankApp']));
});

test('the user list is trimmed, deduplicated and capped', () => {
  assert.deepEqual(W.normalizeExclusions('  1Password \n\nmy bank\nMY BANK\n'), ['1Password', 'my bank']);
  assert.equal(W.normalizeExclusions(Array.from({ length: 150 }, (_, i) => `a${i}`)).length, 100);
  assert.deepEqual(W.normalizeExclusions(null), []);
});

test('the note: app and title, cut and quoted', () => {
  const code = { app: 'Visual Studio Code', exe: 'Code', title: 'brain.js - desktop-npc' };
  assert.equal(W.contextNote(code), 'app: Visual Studio Code, window: "brain.js - desktop-npc"');
  assert.equal(W.contextNote(code, { withTitle: false }), 'app: Visual Studio Code');
  const long = W.contextNote({ app: 'Word', title: `Re: "budget" ${'x'.repeat(200)}` });
  assert.match(long, /^app: Word, window: "Re: 'budget' x+…"$/);
  assert.equal(long.length, 'app: Word, window: ""'.length + W.TITLE_MAX);
  assert.equal(W.contextNote({ app: 'Bitwarden', title: 'My vault' }), 'app: (private)');
  assert.equal(W.contextNote({ app: 'Code', title: 'x' }, { exclusions: ['code'] }), 'app: (private)');
  assert.equal(W.contextNote({ none: true }), '');
  assert.equal(W.contextNote({ app: 'Windows Explorer', title: '', shell: true }), '');
  assert.equal(W.contextNote(null), '');
  assert.equal(W.contextNote({ app: 'Microsoft Teams', title: 'Meeting with Sam | Microsoft Teams' }), 'app: Microsoft Teams, window: "Meeting with Sam | Microsoft Teams" (video call app)');
  assert.ok(W.inCall({ app: 'Zoom Workplace', title: 'Zoom Meeting' }));
  assert.ok(!W.inCall({ app: 'Code', title: 'meeting-notes.md' }));
});

test('the line reader splits chunks into parsed lines', () => {
  const got = [];
  const read = lineReader((info) => got.push(info));
  read(BRAVE.slice(0, 40));
  assert.equal(got.length, 0);
  read(`${BRAVE.slice(40)}\r\nnoise\n{"none":true}\n{"pid"`);
  assert.equal(got.length, 2);
  assert.equal(got[0].app, 'Brave Browser');
  assert.deepEqual(got[1], { none: true });
});

test('the watch starts one child, stops it, and reports an exit it did not ask for', () => {
  const kids = [];
  const spawn = () => {
    const c = new EventEmitter();
    c.stdout = new EventEmitter(); c.stdout.setEncoding = () => {};
    c.stderr = new EventEmitter();
    c.kill = () => { c.killed = true; c.emit('exit', null); };
    kids.push(c);
    return c;
  };
  const seen = [], exits = [];
  const watch = createWindowWatch({ spawn, command: { cmd: 'x', args: [] }, onWindow: (i) => seen.push(i), onExit: (c) => exits.push(c) });
  assert.ok(watch.start());
  assert.ok(watch.start());
  assert.equal(kids.length, 1);
  kids[0].stdout.emit('data', `${BRAVE}\n`);
  assert.equal(seen.length, 1);
  watch.stop();
  assert.ok(kids[0].killed);
  assert.equal(exits.length, 0); // asked for
  kids[0].stdout.emit('data', `${BRAVE}\n`); // late output from the old child
  assert.equal(seen.length, 1);
  watch.start();
  kids[1].emit('exit', 1);
  assert.deepEqual(exits, [1]);
  assert.equal(watch.running(), false);
});

test('there is a helper on Windows, and on the Mac only when built', () => {
  assert.equal(helperCommand('win32').cmd, 'powershell.exe');
  assert.equal(helperCommand('darwin', null), null);
  assert.equal(helperCommand('darwin', '/x/ai01-window').cmd, '/x/ai01-window');
  assert.equal(helperCommand('linux'), null);
});

// ---- S37: bring a window forward ----
const fakeChild = () => {
  const c = new EventEmitter();
  c.stdout = new EventEmitter();
  c.kill = () => { c.killed = true; };
  return c;
};

test('raiseWindow: one fixed word comes back, and the paths are never in the command', async () => {
  const PAD = "C:\\x'; calc; '\\pad.exe";
  for (const [out, word] of [['#raised\r\n', 'raised'], ['#blocked\r\n', 'blocked'], ['#none\r\n', 'none'], ['#else\r\n', 'error'], ['', 'error']]) {
    const c = fakeChild();
    let call;
    const p = raiseWindow({ spawn: (...a) => { call = a; return c; }, paths: [PAD, 'D:\\pad.exe'], env: { A: '1' } });
    c.stdout.emit('data', out);
    c.emit('close', 0);
    assert.equal(await p, word);
    assert.deepEqual(call[2].env, { A: '1', AI01_RAISE: `${PAD}\nD:\\pad.exe` });
    assert.equal(Buffer.from(call[1].at(-1), 'base64').toString('utf16le'), RAISE_SCRIPT);
    assert.ok(call[1].join(' ').length < 30000); // Windows allows 32767
  }
});

test('raiseWindow: a helper that fails or hangs is an error', async () => {
  const c = fakeChild();
  const p = raiseWindow({ spawn: () => c, paths: ['C:\\a.exe'] });
  c.emit('error', new Error('no powershell'));
  assert.equal(await p, 'error');
  assert.equal(await raiseWindow({ spawn: () => { throw new Error('x'); }, paths: ['C:\\a.exe'] }), 'error');
  const slow = fakeChild();
  assert.equal(await raiseWindow({ spawn: () => slow, paths: ['C:\\a.exe'], timeout: 5 }), 'error');
  assert.ok(slow.killed);
});

test('raiseWindow: the real script runs, and finds nothing for a program that is not running', { skip: process.platform !== 'win32' }, async () => {
  assert.equal(await raiseWindow({ spawn: require('node:child_process').spawn, paths: ['C:\\nowhere\\ai01-no-such-program.exe'], timeout: 60000 }), 'none');
});
