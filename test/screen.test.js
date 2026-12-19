const { test } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/core/screen.js');
const Quiet = require('../src/core/quiet.js');
const WinCtx = require('../src/core/winctx.js');
const Desk = require('../src/core/desk.js');
const Courier = require('../src/core/courier.js');
const Drafts = require('../src/core/drafts.js');

const typed = (text) => ({ kind: 'typed', text });
const TITLE = 'SECRET-TITLE.txt - Notepad';
const win = (over = {}) => WinCtx.parseLine(JSON.stringify({
  pid: 42, exe: 'notepad', app: 'Notepad', title: TITLE, cls: 'Notepad', min: false,
  bounds: [100, 100, 800, 600], monitor: [0, 0, 1920, 1080], ...over,
}));

test('asks(): /screen and "look at this", with an optional question', () => {
  assert.deepEqual(S.asks(typed('/screen')), { command: true, question: '' });
  assert.deepEqual(S.asks(typed(' /Screen  what is this ')), { command: true, question: 'what is this' });
  assert.deepEqual(S.asks(typed('look at this')), { command: false, question: '' });
  assert.deepEqual(S.asks({ kind: 'heard', text: 'Look at this.' }), { command: false, question: '' });
  assert.deepEqual(S.asks(typed('look at this, the red button')), { command: false, question: 'the red button' });
  assert.deepEqual(S.asks(typed('look at this: what is wrong?')), { command: false, question: 'what is wrong?' });
});

test('asks(): anything longer, or two lines, is an ordinary message', () => {
  for (const t of ['look at this please', 'look at this thing I made', 'can you look at this', 'look at this,', '/screenshot',
    'and /screen', '/screen\nwhat is this', 'look at this\n', '', 'look', '/look at this']) assert.equal(S.asks(typed(t)), null, JSON.stringify(t));
});

test('asks(): only what the user typed or said can ask', () => {
  for (const kind of ['hub', 'tick', 'back', 'reminder', 'reply', 'clipboard', undefined]) {
    assert.equal(S.asks({ kind, text: '/screen' }), null, String(kind));
    assert.equal(S.asks({ kind, text: 'look at this' }), null, String(kind));
  }
  assert.equal(S.asks(null), null);
  assert.equal(S.asks({ kind: 'typed' }), null);
});

test('allow(): a normal window, by its app name', () => {
  assert.deepEqual(S.allow(win(), { ownPid: 7 }), { ok: true, app: 'Notepad' });
});

test('allow(): the refusals, each a fixed sentence without the title', () => {
  const cases = [
    ['quiet', win(), { quiet: true }], ['locked', win(), { locked: true }],
    ['none', null], ['none', { none: true }], ['minimized', win({ min: true })],
    ['own', win({ pid: 7 })],
    ...[...WinCtx.SHELL_CLASSES].map((cls) => ['shell', win({ cls })]),
    ['shell', win({ exe: 'consent', app: 'Consent UI for administrative applications' })],
    ['shell', win({ exe: 'CredentialUIBroker' })],
    ...WinCtx.DEFAULT_EXCLUSIONS.flatMap((e) => [['excluded', win({ app: e, exe: 'x' })], ['excluded', win({ title: `${TITLE} ${e}` })]]),
    ['call', win({ title: `${TITLE} - Zoom Meeting` })], ['call', win({ app: 'Microsoft Teams' })],
    ['browser', win({ app: 'Google Chrome', exe: 'chrome', title: '' })], ['browser', win({ app: 'Safari', title: '' })],
  ];
  for (const [why, info, opts] of cases) {
    const v = S.allow(info, { ownPid: 7, ...opts });
    assert.deepEqual(v, { ok: false, why: S.WHY[why] }, `${why}: ${JSON.stringify(info)}`);
    assert.ok(!v.why.includes('SECRET-TITLE'));
  }
  assert.equal(S.allow(win({ app: 'Google Chrome', exe: 'chrome' }), {}).ok, true);
  assert.equal(S.allow(win(), { exclusions: ['notepad'] }).why, S.WHY.excluded); // the user's own list
});

const inside = (r, t) => r.x >= 0 && r.y >= 0 && r.width > 0 && r.height > 0 && r.x + r.width <= t.width && r.y + r.height <= t.height;

test('crop(): the window, inside the picture, long edge at most 1280', () => {
  const thumb = { width: 1920, height: 1080 }, bounds = { x: 0, y: 0, width: 1920, height: 1080 };
  assert.deepEqual(S.crop({ bounds, thumb }, { x: 100, y: 50, width: 800, height: 600 }),
    { x: 100, y: 50, width: 800, height: 600, out: { width: 800, height: 600 } }); // never blown up
  assert.deepEqual(S.crop({ bounds, thumb }, bounds).out, { width: 1280, height: 720 });
  // a smaller picture than the monitor
  const half = { width: 960, height: 540 };
  assert.deepEqual(S.crop({ bounds, thumb: half }, { x: 100, y: 50, width: 800, height: 600 }),
    { x: 50, y: 25, width: 400, height: 300, out: { width: 400, height: 300 } });
  // hanging off two edges (a maximized window overhangs by a few pixels too)
  const off = S.crop({ bounds, thumb: half }, { x: -33, y: 900, width: 500, height: 700 });
  assert.ok(inside(off, half));
  assert.equal(off.x, 0);
  assert.equal(off.y + off.height, 540);
  // a monitor on the left, at another origin
  const left = { x: -2560, y: -200, width: 2560, height: 1440 };
  assert.deepEqual(S.crop({ bounds: left, thumb: { width: 2560, height: 1440 } }, { x: -2460, y: -100, width: 640, height: 480 }, { maxEdge: 320 }),
    { x: 100, y: 100, width: 640, height: 480, out: { width: 320, height: 240 } });
  const odd = { width: 1707, height: 961 };
  for (let x = -900; x < 1920; x += 137) {
    const r = S.crop({ bounds, thumb: odd }, { x, y: x / 3, width: 901, height: 333 });
    if (r) assert.ok(inside(r, odd) && Math.max(r.out.width, r.out.height) <= 1280, JSON.stringify(r));
  }
});

test('the visible frame is kept apart from the bounds, when the helper reports one', () => {
  const info = win({ frame: [107, 100, 786, 593] });
  assert.deepEqual(info.frame, { x: 107, y: 100, width: 786, height: 593 });
  assert.deepEqual(info.bounds, { x: 100, y: 100, width: 800, height: 600 });
  assert.equal(win().frame, undefined);
  assert.equal(win({ frame: [0, 0, 0, 0] }).frame, undefined);
});

test('crop(): null when the window is not on that screen, or there is no picture', () => {
  const bounds = { x: 0, y: 0, width: 1920, height: 1080 };
  const w = { x: 10, y: 10, width: 100, height: 100 };
  assert.equal(S.crop({ bounds, thumb: { width: 1920, height: 1080 } }, { ...w, x: 1920 }), null);
  assert.equal(S.crop({ bounds, thumb: { width: 0, height: 0 } }, w), null);
  assert.equal(S.crop({ bounds, thumb: { width: 1920, height: 1080 } }, { ...w, width: 0 }), null);
  assert.equal(S.crop(null, w), null);
});

// preview() with everything allowed; over changes one part. shots counts captures.
function rig(over = {}) {
  const r = { shots: 0 };
  r.deps = {
    front: () => win(), state: () => ({ ownPid: 7 }), canSee: async () => true, permitted: () => true,
    capture: async () => { r.shots++; return 'PIXELS'; }, settle: async () => {}, ...over,
  };
  return r;
}

test('preview(): one capture when every check passes', async () => {
  const r = rig();
  assert.deepEqual(await S.preview(r.deps), { ok: true, app: 'Notepad', pid: 42, image: 'PIXELS' });
  assert.equal(r.shots, 1);
});

test('preview(): the Quiet refusal gives a typed command that wakes Ai-01', async () => {
  const r = rig({ state: () => ({ quiet: true }) });
  const result = await S.preview(r.deps);
  assert.equal(result.ok, false);
  assert.equal(r.shots, 0);
  const command = result.why.match(/type "([^"]+)"/i)?.[1];
  assert.equal(command, 'wake up');
  assert.deepEqual(Quiet.parse(typed(command), { quiet: true }), { stop: true });
});

test('preview(): a refusal captures nothing', async () => {
  for (const [why, over] of [
    ['quiet', { state: () => ({ quiet: true }) }], ['locked', { state: () => ({ locked: true }) }],
    ['none', { front: () => null }], ['own', { front: () => win({ pid: 7 }) }],
    ['minimized', { front: () => win({ min: true }) }], ['shell', { front: () => win({ cls: 'Progman' }) }],
    ['excluded', { front: () => win({ app: 'Bitwarden' }) }], ['call', { front: () => win({ title: 'Zoom Meeting' }) }],
    ['blind', { canSee: async () => false }], ['permission', { permitted: () => false }],
  ]) {
    const r = rig(over);
    assert.deepEqual(await S.preview(r.deps), { ok: false, why: S.WHY[why] }, why);
    assert.equal(r.shots, 0, why);
  }
  // it became quiet, or a password manager came up, while the brain was asked
  let asked = false;
  const r = rig({ canSee: async () => (asked = true), front: () => (asked ? win({ app: '1Password' }) : win()) });
  assert.equal((await S.preview(r.deps)).why, S.WHY.excluded);
  assert.equal(r.shots, 0);
});

test('preview(): what changed during the shot drops the picture', async () => {
  const run = async (later) => {
    let settled = false;
    const r = rig({ settle: async () => { settled = true; }, front: () => (settled ? later : win()) });
    const v = await S.preview(r.deps);
    assert.equal(v.image, undefined);
    return v.why;
  };
  assert.equal(await run(win({ app: 'KeePass', pid: 9 })), S.WHY.excluded);
  assert.equal(await run(win({ app: 'Paint', pid: 9 })), S.WHY.moved);
  assert.equal(await run(win({ bounds: [0, 0, 800, 600] })), S.WHY.moved);
  assert.equal((await S.preview(rig({ capture: async () => null }).deps)).why, S.WHY.failed);
  assert.equal((await S.preview(rig({ capture: async () => { throw new Error(TITLE); } }).deps)).why, S.WHY.failed);
});

test('the confirm: taken once, gone after 30 seconds, and it keeps no picture', () => {
  let t = 0;
  const c = S.createConfirm({ now: () => t });
  const a = c.propose({ app: 'Notepad', pid: 42, image: 'PIXELS', title: TITLE });
  assert.deepEqual(a, { app: 'Notepad', pid: 42, id: 's1', at: 0, until: 30000 });
  assert.equal(c.take('p1'), null);
  assert.equal(c.take('s1').app, 'Notepad');
  assert.equal(c.take('s1'), null);
  const b = c.propose({ app: 'Notepad', pid: 42 });
  t = 30001;
  assert.equal(c.take(b.id), null);
});

test('refuseSend(): the checks run again at the yes, for the same app', () => {
  const offer = { app: 'Notepad', pid: 42 };
  assert.equal(S.refuseSend(offer, win({ bounds: [5, 5, 300, 300] }), {}), null); // moved: still the same app
  assert.equal(S.refuseSend(null, win(), {}), S.WHY.gone);
  assert.equal(S.refuseSend(offer, win(), { quiet: true }), S.WHY.quiet);
  assert.equal(S.refuseSend(offer, win({ pid: 43 }), {}), S.WHY.changed);
  assert.equal(S.refuseSend(offer, win({ min: true }), {}), S.WHY.minimized);
});

test('"send it" answers a screen offer; "open it", "post it" and an email\'s words do not', () => {
  for (const t of ['send it', 'Send', 'send it please', 'yes', 'ok']) assert.equal(Desk.answer(t, 'screen'), 'yes', t);
  for (const t of ["don't send it", "don't send", 'no', 'cancel']) assert.equal(Desk.answer(t, 'screen'), 'no', t);
  for (const t of ['open it', "don't open it", 'post it', "don't post it", 'send the email', 'send the mail', 'look at this']) assert.equal(Desk.answer(t, 'screen'), null, t);
  for (const which of ['post', 'open', 'contact', 'private']) assert.equal(Desk.answer('send it', which), null, which); // as before
  // "send it" is the email card's word too: the overlay asks the showing screen offer first
  assert.equal(Drafts.cardWord('send it'), 'send');
  assert.equal(Courier.isYes('send it'), false);
});

test('the words shown have the app; the words spoken do not', () => {
  assert.match(S.offerText('Notepad'), /^Notepad\. Send this picture\?/);
  assert.ok(!/Notepad/.test(S.OFFER_SPOKEN));
});
