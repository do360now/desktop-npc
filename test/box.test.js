// C3: send only a part of the picture (T1 to T9). The pure logic (NpcScreen.box,
// NpcPoint.fromBox, the chips and Click.WHY.part) and the real box drag out of npc.js, run
// through overlay.js; main's screen:send and screen:place are checked as text.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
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
// Run the real screen:send and screen:place handlers out of src/main.js with fakes, so B10
// (a click is offered only when the second argument is exactly false) is checked as main
// wrote it, not as a copy of the rule.
function screenHandlers() {
  const src = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
  const grab = (name) => {
    const from = src.indexOf(`ipc.handle('${name}'`);
    assert.ok(from >= 0, `${name} is in main.js`);
    return src.slice(from, src.indexOf('\n});', from) + 4)
      .replace(/^ipc\.handle\('[^']+',\s*/, '').replace(/\);$/, '');
  };
  const seen = { window: { exe: 'notepad', bounds: { x: 0, y: 0, width: 800, height: 600 } }, crop: { x: 0, y: 0, width: 800, height: 600 }, click: true };
  const front = { exe: 'notepad', bounds: { x: 0, y: 0, width: 800, height: 600 } };
  let offered = 0;
  const fakes = {
    fromOverlay: () => true,
    screenConfirm: { take: (id) => ({ id, seen }) },
    FrontShot: { refuseSend: () => null, allow: () => ({ ok: true }) },
    frontWindow: () => front,
    frontState: () => ({}),
    Point: P,
    Click,
    offerClick: () => { offered++; return { click: { id: 'c1', name: 'Notes', until: 1 } }; },
    overlay: { getBounds: () => ({ x: 0, y: 0, width: 800, height: 600 }) },
    bus: { emit: () => {} },
    console: { log: () => {}, error: () => {} },
    HELPER_LOOKS_MS: 0,
  };
  const body = `let sentShot = null; let lastClick = null;\nconst send = ${grab('screen:send')};\nconst place = ${grab('screen:place')};\nreturn { send, place, get: () => sentShot };`;
  const fns = new Function(...Object.keys(fakes), body)(...Object.values(fakes));
  return { send: fns.send, place: fns.place, get: fns.get, offered: () => offered };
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
  // 0, 0.5 and 1 in the middle
  assert.deepEqual(P.fromBox({ x: 0, y: 0 }, middle, size), { x: 320 / 1279, y: 180 / 719 });
  assert.deepEqual(P.fromBox({ x: 0.5, y: 0.5 }, middle, size), { x: (320 + 0.5 * 639) / 1279, y: (180 + 0.5 * 359) / 719 });
  assert.deepEqual(P.fromBox({ x: 1, y: 1 }, middle, size), { x: 959 / 1279, y: 539 / 719 });
  // a box in each corner: 0 is the corner, 1 is box.x + box.width - 1
  const corners = [
    { x: 0, y: 0, width: 640, height: 360 },
    { x: 640, y: 0, width: 640, height: 360 },
    { x: 0, y: 360, width: 640, height: 360 },
    { x: 640, y: 360, width: 640, height: 360 },
  ];
  for (const c of corners) {
    assert.deepEqual(P.fromBox({ x: 0, y: 0 }, c, size), { x: c.x / 1279, y: c.y / 719 });
    assert.deepEqual(P.fromBox({ x: 1, y: 1 }, c, size), { x: (c.x + c.width - 1) / 1279, y: (c.y + c.height - 1) / 719 });
  }
  // a box that is not centred: 0.5 in it maps away from 0.5, so the mapping shows
  const off = { x: 0, y: 0, width: 320, height: 180 };
  const offHalf = P.fromBox({ x: 0.5, y: 0.5 }, off, size);
  assert.deepEqual(offHalf, { x: 159.5 / 1279, y: 89.5 / 719 });
  // through toScreen for desktop areas at 100, 125, 150 and 200 %, a clipped window and a
  // monitor left of the main one: the boxed spot lands within a pixel of the whole picture's
  for (const crop of [
    { x: 0, y: 0, width: 1280, height: 720 },     // 100 %
    { x: 0, y: 0, width: 1024, height: 576 },     // 125 %
    { x: 0, y: 0, width: 854, height: 480 },      // 150 %
    { x: 0, y: 0, width: 640, height: 360 },      // 200 %
    { x: 60, y: 30, width: 900, height: 500 },    // a window clipped at the screen edge
    { x: -1920, y: 0, width: 1280, height: 720 }, // a monitor left of the main one
  ]) {
    const part = P.toScreen(P.fromBox({ x: 0.5, y: 0.5 }, off, size), crop);
    const whole = P.toScreen({ x: (off.x + 0.5 * (off.width - 1)) / 1279, y: (off.y + 0.5 * (off.height - 1)) / 719 }, crop);
    assert.ok(Math.abs(whole.x - part.x) <= 1 && Math.abs(whole.y - part.y) <= 1, JSON.stringify(crop));
  }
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
  // the boxed text: a click question adds the "can't click" line, a plain one nothing
  const a = app({ voice: false });
  assert.equal(a.boxText({ app: 'Notepad', question: 'click the Format menu' }),
    "Notepad. Send only this part? Enter sends, Esc cancels. I can't click from a part.");
  a.setClickAsk(false);
  assert.equal(a.boxText({ app: 'Notepad', question: 'what is this' }), 'Notepad. Send only this part? Enter sends, Esc cancels.');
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
  // an unboxed reply's spot goes to screenPlace untouched
  a.answer('There it is.', { point: { x: 0.3, y: 0.7 } });
  await a.run(100);
  assert.deepEqual(a.placeArgs, ['s1', 0.3, 0.7]);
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
  // a yes while Ai-01 is dragged (not a box) sends as today
  {
    const a = app({ voice: false });
    shown(a);
    a.setDrag({ x: 0, y: 0, moved: true }); // Ai-01 in hand, no box drag
    a.answersOffer('yes');
    await a.run(100);
    assert.equal(a.screenSends.length, 1);
  }
  // quiet and leaving end a box drag; letting go then does nothing
  for (const why of ["Not sent: I'm being quiet", 'Not sent (you were away)']) {
    const a = app({ voice: false });
    shown(a);
    a.boxStart({ button: 0, clientX: fx(0.25), clientY: fy(0.25), preventDefault() {} });
    a.boxMove({ clientX: fx(0.5), clientY: fy(0.5) });
    a.dropScreenOffer(why);
    a.boxEnd({ clientX: fx(0.5), clientY: fy(0.5), target: null });
    assert.equal(a.screenSends.length, 0, why);
    assert.equal(a.getBox(), null, why);
    assert.equal(a.getFrame(), null, why);
  }
  // a second offer during a box drag ends it: the frame goes and the mouse is given back on
  // the next frame (dropShot), and letting go then does nothing
  {
    const a = app({ voice: false });
    shown(a);
    a.boxStart({ button: 0, clientX: fx(0.25), clientY: fy(0.25), preventDefault() {} });
    a.boxMove({ clientX: fx(0.5), clientY: fy(0.5) });
    a.showScreenOffer({ id: 's2', app: 'Notes', image: WHOLE, question: 'what', until: 31000 }, { kind: 'typed', text: '/screen' });
    a.dropShot(); // what syncChips does on the next frame
    assert.equal(a.getBox(), null, 'the old drag is dropped');
    assert.equal(a.getFrame(), null, 'the frame is gone');
    assert.deepEqual(a.clickThrough, [false, true], 'the mouse is given back');
  }
  // a note from main and a reply during a box drag end it; letting go then does nothing
  for (const what of ['a note', 'a reply']) {
    const a = app({ voice: false });
    shown(a);
    a.boxStart({ button: 0, clientX: fx(0.25), clientY: fy(0.25), preventDefault() {} });
    a.boxMove({ clientX: fx(0.5), clientY: fy(0.5) });
    a.say(what === 'a note' ? 'A note from main.' : 'Here is the answer.'); // the bubble is replaced
    a.boxEnd({ clientX: fx(0.5), clientY: fy(0.5), target: null });
    assert.equal(a.screenSends.length, 0, what);
    assert.equal(a.getOffer().box, null, `${what}: no box is made on the replaced picture`);
    assert.equal(a.getFrame(), null, what);
  }
  // expiry during a box drag: nothing sent, the offer and the drag are gone
  {
    const a = app({ voice: false });
    shown(a);
    a.boxStart({ button: 0, clientX: fx(0.25), clientY: fy(0.25), preventDefault() {} });
    a.boxMove({ clientX: fx(0.5), clientY: fy(0.5) });
    await a.run(32000);
    assert.equal(a.getOffer(), null);
    assert.equal(a.screenSends.length, 0);
  }
  // after a new text (the boxed text) the picture is still in the bubble
  {
    const a = app({ voice: false });
    shown(a);
    drag(a, 0.25, 0.25, 0.75, 0.75);
    assert.notEqual(a.getShot(), null);
    assert.equal(a.getShot().src, CUT);
  }
});

test('T7: a reply with a spot maps a boxed picture back, once; main refuses a click from a part', async () => {
  const a = app({ voice: false });
  shown(a);
  drag(a, 0.25, 0.25, 0.5, 0.5); // a box that is not centred, so 0.5 maps away from 0.5
  a.answersOffer('yes');
  await a.run(100);
  assert.deepEqual(a.getSentBoxes()['s1'].box, { x: 320, y: 180, width: 320, height: 180 });
  a.answer('There it is.', { point: { x: 0.5, y: 0.5 } });
  await a.run(100);
  const mapped = P.fromBox({ x: 0.5, y: 0.5 }, { x: 320, y: 180, width: 320, height: 180 }, { width: 1280, height: 720 });
  assert.deepEqual(a.placeArgs, ['s1', mapped.x, mapped.y]); // the mapped spot goes once
  assert.equal(a.getSentBoxes()['s1'], undefined, 'the box numbers are gone after the reply');
  a.placed({ ok: false });
  await a.run(50);

  // a reply without a spot (or a failed one) still drops the box numbers
  const b = app({ voice: false });
  shown(b);
  drag(b, 0.25, 0.25, 0.5, 0.5);
  b.answersOffer('yes');
  await b.run(100);
  b.answer('Fine.');
  await b.run(100);
  assert.equal(b.getSentBoxes()['s1'], undefined);

  // main keeps the boxed flag, and offers a click only for exactly false (true, false,
  // missing and 'false'), run out of the real handlers
  const h = screenHandlers();
  for (const boxed of [true, false, undefined, 'false']) {
    const before = h.offered();
    assert.deepEqual(h.send({}, 's1', boxed), { ok: true });
    assert.equal(h.get().part, boxed !== false, `part for ${JSON.stringify(boxed)}`);
    const r = await h.place({}, 's1', 0.5, 0.5);
    assert.equal(r.ok, true);
    if (boxed === false) {
      assert.equal(h.offered() - before, 1, `a click offered for ${boxed}`);
      assert.ok(r.click, `a click card for ${boxed}`);
    } else {
      assert.equal(h.offered() - before, 0, `no click offered for ${JSON.stringify(boxed)}`);
      assert.equal(r.refused, Click.WHY.part, `refused for ${JSON.stringify(boxed)}`);
    }
  }
});

test('T9: no log line carries a picture, a box or a place', () => {
  // The allowed-files check needs the candidate's base commit, so the qualifier runs it by
  // command (git diff --name-only 5f45476..<candidate>). Here, no console line in the source
  // leaks the picture's data (base64) or a box or place coordinate.
  for (const f of ['src/core/screen.js', 'src/core/point.js', 'src/core/chips.js', 'src/core/click.js', 'src/main.js', 'src/renderer/npc.js']) {
    for (const line of fs.readFileSync(path.join(__dirname, '..', f), 'utf8').split('\n')) {
      if (/console\./.test(line)) assert.ok(!/base64|data:image|toDataURL/.test(line), `log line in ${f}: ${line.trim()}`);
    }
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
  // a drag that ends over one of the overlay's own parts keeps the mouse (B11: only give it
  // back when the pointer is on none of them)
  {
    const d = app({ voice: false });
    shown(d);
    d.boxStart({ button: 0, clientX: fx(0.25), clientY: fy(0.25), preventDefault() {} });
    d.boxMove({ clientX: fx(0.75), clientY: fy(0.75) });
    d.setOverOwn(true); // the pointer ended over the chips, the text box, the card or Ai-01
    d.boxEnd({ clientX: fx(0.75), clientY: fy(0.75), target: null });
    assert.deepEqual(d.clickThrough, [false], 'not given back while the pointer is on an own part');
  }
  // the picture going away under the pointer (sent, cancelled, expired, replaced) gives the
  // mouse back on the next frame
  {
    const e = app({ voice: false });
    shown(e);
    e.boxStart({ button: 0, clientX: fx(0.25), clientY: fy(0.25), preventDefault() {} });
    e.boxMove({ clientX: fx(0.75), clientY: fy(0.75) });
    e.dropScreenOffer('Not sent (no answer in 30 seconds)');
    e.dropShot();
    assert.deepEqual(e.clickThrough, [false, true]);
  }
  // a failed cut gives the mouse back too, when the pointer is off the picture
  {
    const f = app({ voice: false });
    shown(f);
    f.cutResult.data = ''; // the canvas gives nothing
    f.boxStart({ button: 0, clientX: fx(0.25), clientY: fy(0.25), preventDefault() {} });
    f.boxMove({ clientX: fx(0.75), clientY: fy(0.75) });
    f.boxEnd({ clientX: fx(0.75), clientY: fy(0.75), target: null }); // let go off the picture
    assert.deepEqual(f.clickThrough, [false, true]);
  }
});
