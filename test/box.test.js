// C3: send only a part of the picture (T1 to T9). The pure logic (NpcScreen.box,
// NpcPoint.fromBox, the chips and Click.WHY.part) and the real box drag out of npc.js, run
// through overlay.js; main's screen:send and screen:place are checked as text.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const S = require('../src/core/screen.js');
const P = require('../src/core/point.js');
const Chips = require('../src/core/chips.js');
const Click = require('../src/core/click.js');
const { app } = require('./overlay.js');

const WHOLE = 'data:image/jpeg;base64,WHOLEDATA'; // the whole picture, never to be sent for a box
const CUT = 'data:image/jpeg;base64,AAAA'; // what the fake canvas cuts (overlay.js default)

// A screen offer on show, with a 1280x720 picture to drag on.
function shown(a, image = WHOLE) {
  a.showScreenOffer({ id: 's1', app: 'Notepad', image, question: 'what is this', until: 31000 }, { kind: 'typed', text: '/screen' });
  const img = a.getShot();
  img.naturalWidth = 1280;
  img.naturalHeight = 720;
  img.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 });
  return img;
}
// Client coordinates for a fraction of the picture's own area (inside its 2 px border).
const fx = (f) => 2 + f * (1280 - 4);
const fy = (f) => 2 + f * (720 - 4);
// A left press at one fraction dragged to another, then let go (on the picture).
function drag(a, x0, y0, x1, y1) {
  a.boxStart({ button: 0, clientX: fx(x0), clientY: fy(y0), preventDefault() {} });
  a.boxMove({ clientX: fx(x1), clientY: fy(y1) });
  a.boxEnd({ clientX: fx(x1), clientY: fy(y1), target: a.getShot() });
}

test('T1: box() turns two fractions into whole pixels inside the picture, or null', () => {
  const size = { width: 1280, height: 720 };
  assert.deepEqual(S.box({ x: 0, y: 0 }, { x: 1, y: 1 }, size), { x: 0, y: 0, width: 1280, height: 720 });
  // all four directions give the same box
  assert.deepEqual(S.box({ x: 1, y: 1 }, { x: 0, y: 0 }, size), { x: 0, y: 0, width: 1280, height: 720 });
  assert.deepEqual(S.box({ x: 0, y: 1 }, { x: 1, y: 0 }, size), { x: 0, y: 0, width: 1280, height: 720 });
  assert.deepEqual(S.box({ x: 1, y: 0 }, { x: 0, y: 1 }, size), { x: 0, y: 0, width: 1280, height: 720 });
  // fractions that fall between pixels round inward
  assert.deepEqual(S.box({ x: 0.25, y: 0.25 }, { x: 0.75, y: 0.5 }, size), { x: 320, y: 180, width: 640, height: 180 });
  // outside 0..1 is limited
  assert.deepEqual(S.box({ x: -1, y: -1 }, { x: 2, y: 2 }, size), { x: 0, y: 0, width: 1280, height: 720 });
  assert.deepEqual(S.box({ x: 0.5, y: 0.5 }, { x: 3, y: 0.9 }, size), { x: 640, y: 360, width: 640, height: 288 });
  // an odd size
  assert.deepEqual(S.box({ x: 0, y: 0 }, { x: 1, y: 1 }, { width: 1279, height: 717 }), { x: 0, y: 0, width: 1279, height: 717 });
  // the invalid ones, and 31 vs 32 pixels
  for (const bad of [
    [{ x: NaN, y: 0 }, { x: 1, y: 1 }, size],
    [{ x: 0, y: Infinity }, { x: 1, y: 1 }, size],
    [{ x: 0, y: 0 }, { x: 1 }, size],
    [{ x: 0, y: 0 }, { x: 1, y: 1 }, null],
    [{ x: 0, y: 0 }, { x: 1, y: 1 }, { width: 0, height: 720 }],
    [{ x: 0, y: 0 }, { x: 1, y: 1 }, { width: 10.5, height: 720 }],
  ]) assert.equal(S.box(...bad), null, JSON.stringify(bad));
  // 31 pixels is too small, 32 is a box
  assert.equal(S.box({ x: 0, y: 0 }, { x: 31 / 1280, y: 0.5 }, size), null);
  assert.equal(S.box({ x: 0, y: 0 }, { x: 0.5, y: 31 / 720 }, size), null);
  const at32 = S.box({ x: 0, y: 0 }, { x: 32 / 1280, y: 32 / 720 }, size);
  assert.deepEqual(at32, { x: 0, y: 0, width: 32, height: 32 });
});

test('T2: fromBox() turns a spot in the box back into fractions of the whole picture', () => {
  const size = { width: 1280, height: 720 };
  const middle = { x: 320, y: 180, width: 640, height: 360 };
  const corner = { x: 0, y: 0, width: 640, height: 360 };
  // 0, 0.5 and 1 in the middle
  assert.deepEqual(P.fromBox({ x: 0, y: 0 }, middle, size), { x: 320 / 1279, y: 180 / 719 });
  assert.deepEqual(P.fromBox({ x: 0.5, y: 0.5 }, middle, size), { x: (320 + 0.5 * 639) / 1279, y: (180 + 0.5 * 359) / 719 });
  assert.deepEqual(P.fromBox({ x: 1, y: 1 }, middle, size), { x: 959 / 1279, y: 539 / 719 });
  // a corner box: 0 is the corner, 1 is box.width - 1
  assert.deepEqual(P.fromBox({ x: 0, y: 0 }, corner, size), { x: 0, y: 0 });
  assert.deepEqual(P.fromBox({ x: 1, y: 1 }, corner, size), { x: 639 / 1279, y: 359 / 719 });
  // through toScreen: the same spot as marked on the whole picture, within one pixel
  const crop = { x: 100, y: 50, width: 1280, height: 720 };
  const whole = P.toScreen({ x: 0.5, y: 0.5 }, crop);
  const part = P.toScreen(P.fromBox({ x: 0.5, y: 0.5 }, middle, size), crop);
  assert.ok(Math.abs(whole.x - part.x) <= 1 && Math.abs(whole.y - part.y) <= 1);
  // invalid input gives null
  for (const bad of [
    [{ x: 1.5, y: 0.5 }, middle, size],
    [{ x: 0.5, y: -0.1 }, middle, size],
    [{ x: 0.5, y: 0.5 }, { x: 0, y: 0, width: 0, height: 10 }, size],
    [{ x: 0.5, y: 0.5 }, { x: -1, y: 0, width: 640, height: 360 }, size],
    [{ x: 0.5, y: 0.5 }, middle, { width: 1, height: 720 }],
    [{ x: 0.5, y: 0.5 }, middle, { width: 1280, height: 1 }],
    [null, middle, size],
    [{ x: NaN, y: 0.5 }, middle, size],
  ]) assert.equal(P.fromBox(...bad), null, JSON.stringify(bad));
});

test('T3: the words and buttons of B5 and B10, the unboxed ones exactly as before', () => {
  assert.deepEqual(Chips.forScreen('s1').map((c) => [c.kind, c.label, c.arg]), [['shot', 'Send', 's1'], ['cancel', 'Cancel', 's1']]);
  assert.deepEqual(Chips.forScreenBox('s1').map((c) => [c.kind, c.label, c.arg]), [['shot', 'Send', 's1'], ['whole', 'Whole picture', 's1'], ['cancel', 'Cancel', 's1']]);
  assert.equal(S.offerText('Notepad'), 'Notepad. Send this picture? Enter sends, Esc cancels.');
  assert.equal(Click.WHY.part, "I don't click from a part of the picture. Ask again and send the whole one.");
});

test('T4: a box, then yes: one request, the boxed picture only, screenSend got true', async () => {
  const a = app({ voice: false });
  shown(a);
  drag(a, 0.25, 0.25, 0.75, 0.75);
  assert.deepEqual(a.getOffer().box, { x: 320, y: 180, width: 640, height: 360 });
  a.answersOffer('yes');
  await a.run(100);
  assert.equal(a.chats.length, 1);
  assert.deepEqual(a.screenSends, [['s1', true]]);
  const event = a.chats[0][0];
  assert.equal(event.shot, 's1');
  assert.equal(event.image, CUT.slice(CUT.indexOf(',') + 1)); // the shown string, no prefix
  assert.ok(!JSON.stringify(a.chats[0]).includes('WHOLEDATA'), 'the whole picture is nowhere in the event');
});

test('T5: no box, then yes: the event and screenSend are as before, with false', async () => {
  const a = app({ voice: false });
  shown(a);
  a.answersOffer('yes');
  await a.run(100);
  assert.equal(a.chats.length, 1);
  assert.deepEqual(a.screenSends, [['s1', false]]);
  assert.equal(a.chats[0][0].image, WHOLE.slice(WHOLE.indexOf(',') + 1));
});

test('T6: a plain press, too small, a failed cut, Whole picture, and every ending', async () => {
  // a plain press does nothing
  {
    const a = app({ voice: false });
    shown(a);
    a.boxStart({ button: 0, clientX: fx(0.5), clientY: fy(0.5), preventDefault() {} });
    a.boxEnd({ clientX: fx(0.5), clientY: fy(0.5), target: a.getShot() });
    assert.equal(a.getOffer().box, null);
    assert.equal(a.getBox(), null);
    assert.equal(a.screenSends.length, 0);
  }
  // a real drag that is too small keeps the whole picture, with a note
  {
    const a = app({ voice: false });
    shown(a);
    drag(a, 0.25, 0.25, 0.25 + 20 / 1280, 0.25 + 20 / 720);
    assert.equal(a.getOffer().box, null);
    assert.notEqual(a.at('note', 'That box is too small. The whole picture is still selected.'), null);
    assert.equal(a.screenSends.length, 0);
  }
  // a cut that fails (empty result) keeps the whole picture, with the other note
  {
    const a = app({ voice: false });
    shown(a);
    a.cutResult.data = ''; // the canvas gives nothing
    drag(a, 0.25, 0.25, 0.75, 0.75);
    assert.equal(a.getOffer().box, null);
    assert.notEqual(a.at('note', "That box didn't work. The whole picture is still selected."), null);
    assert.equal(a.getOffer().image, WHOLE);
  }
  // Whole picture brings back the first picture, and a new box can be drawn
  {
    const a = app({ voice: false });
    shown(a);
    drag(a, 0.25, 0.25, 0.75, 0.75);
    assert.notEqual(a.getOffer().box, null);
    a.boxToWhole();
    assert.equal(a.getOffer().box, null);
    assert.equal(a.getOffer().image, WHOLE);
    assert.equal(a.getShot().src, WHOLE);
    drag(a, 0.25, 0.25, 0.5, 0.5); // a new box on the whole picture
    assert.notEqual(a.getOffer().box, null);
  }
  // a yes during a box drag sends nothing and does not use up the offer
  for (const say of ['yes', 'send it', '']) {
    const a = app({ voice: false });
    shown(a);
    a.boxStart({ button: 0, clientX: fx(0.25), clientY: fy(0.25), preventDefault() {} });
    a.boxMove({ clientX: fx(0.5), clientY: fy(0.5) });
    if (say) a.answersOffer(say);
    else a.answerOffer(true); // by button
    assert.equal(a.screenSends.length, 0, say);
    assert.notEqual(a.getOffer(), null, 'the offer is still there');
    assert.notEqual(a.at('note', 'Let go of the mouse first.'), null);
  }
  // a no ends the offer; letting go then does nothing, and the whole picture is gone
  {
    const a = app({ voice: false });
    shown(a);
    drag(a, 0.25, 0.25, 0.75, 0.75);
    a.answersOffer('no');
    await a.run(100);
    assert.equal(a.screenSends.length, 0);
    assert.equal(a.getOffer(), null);
    a.dropShot(); // what syncChips does on the next frame
    assert.equal(a.getShot(), null);
    assert.equal(a.getFrame(), null);
  }
  // expiry through the real timer: nothing sent, the offer and picture gone
  {
    const a = app({ voice: false });
    shown(a);
    await a.run(32000);
    assert.equal(a.getOffer(), null);
    assert.equal(a.screenSends.length, 0);
  }
});

test('T7: a reply with a spot maps a boxed picture back, once; main refuses a click from a part', async () => {
  const a = app({ voice: false });
  shown(a);
  drag(a, 0.25, 0.25, 0.75, 0.75);
  a.answersOffer('yes');
  await a.run(100);
  assert.deepEqual(a.getSentBoxes()['s1'].box, { x: 320, y: 180, width: 640, height: 360 });
  a.answer('There it is.', { point: { x: 0.5, y: 0.5 } });
  await a.run(100);
  assert.deepEqual(a.placeArgs, ['s1', 0.5, 0.5]); // the mapped spot goes once
  assert.equal(a.getSentBoxes()['s1'], undefined, 'the box numbers are gone after the reply');
  a.placed({ ok: false });
  await a.run(50);

  // a reply without a spot (or a failed one) still drops the box numbers
  const b = app({ voice: false });
  shown(b);
  drag(b, 0.25, 0.25, 0.75, 0.75);
  b.answersOffer('yes');
  await b.run(100);
  b.answer('Fine.');
  await b.run(100);
  assert.equal(b.getSentBoxes()['s1'], undefined);

  // main keeps the flag and refuses a click only for a box, exactly
  const main = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
  assert.ok(/part: boxed === true/.test(main), 'screen:send keeps the boxed flag');
  assert.ok(/part \? \{ refused: Click\.WHY\.part \} : offerClick\(seen, spot\)/.test(main), 'a boxed picture is refused a click');
  const part = (boxed) => boxed === true;
  assert.equal(part(true), true);
  assert.equal(part(false), false);
  assert.equal(part(undefined), false);
  assert.equal(part('false'), false);
});

test('T9: only the allowed files changed, and no log line carries a picture, box or place', () => {
  const files = cp.execFileSync('git', ['diff', '--name-only', '5f45476'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean);
  const allowed = (f) => /^docs\/roadmap\//.test(f)
    || /^src\/(core\/(screen|point|chips|click)\.js|main\.js|preload\.js|renderer\/(npc\.js|style\.css))$/.test(f)
    || /^(README\.md|test\/(box\.test\.js|overlay\.js)|scripts\/smoke-box(-app|-preload)?\.cjs)$/.test(f);
  for (const f of files) assert.ok(allowed(f), `unexpected file changed: ${f}`);
  // no new console line in src logs a picture, a box or a place
  const diff = cp.execFileSync('git', ['diff', '5f45476', '--', 'src'], { encoding: 'utf8' });
  for (const line of diff.split('\n')) {
    if (/^\+/.test(line) && /console\./.test(line)) assert.ok(!/picture|box|place|base64/.test(line), `log line: ${line.trim()}`);
  }
});

test('T8: the picture takes the mouse only while unboxed, and gives it back at the end', () => {
  // a drag that makes a box: never true during it, true once it is made
  const a = app({ voice: false });
  shown(a);
  a.boxStart({ button: 0, clientX: fx(0.25), clientY: fy(0.25), preventDefault() {} });
  assert.deepEqual(a.clickThrough, [false]);
  a.boxMove({ clientX: fx(0.75), clientY: fy(0.75) });
  assert.deepEqual(a.clickThrough, [false], 'never true during a box drag');
  a.boxEnd({ clientX: fx(0.75), clientY: fy(0.75), target: a.getShot() });
  assert.deepEqual(a.clickThrough, [false, true], 'given back once the box is made');
  // a boxed picture never takes the mouse again
  a.boxStart({ button: 0, clientX: fx(0.5), clientY: fy(0.5), preventDefault() {} });
  assert.deepEqual(a.clickThrough, [false, true]);

  // letting go outside the picture (on nothing) gives it back even when the box is too small
  const b = app({ voice: false });
  shown(b);
  b.boxStart({ button: 0, clientX: fx(0.25), clientY: fy(0.25), preventDefault() {} });
  b.boxMove({ clientX: fx(0.25) + 20, clientY: fy(0.25) });
  b.boxEnd({ clientX: fx(0.25) + 20, clientY: fy(0.25), target: null });
  assert.deepEqual(b.clickThrough, [false, true]);

  // a click card's picture (a div, not an img) never takes the mouse
  const c = app({ voice: false });
  c.showClickOffer({ id: 'k1', name: 'Notes', until: 31000 }, { say: '', image: 'AAAA' }, { x: 0.5, y: 0.5 });
  c.boxStart({ button: 0, clientX: 10, clientY: 10, preventDefault() {} });
  assert.deepEqual(c.clickThrough, []);
});
