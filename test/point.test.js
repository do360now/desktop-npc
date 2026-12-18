const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const P = require('../src/core/point.js');
const S = require('../src/core/screen.js');
const G = require('../src/core/sayguard.js');
const WinCtx = require('../src/core/winctx.js');
const { parseReply } = require('../src/reply.js');
const brain = require('../src/brain.js');

const win = (over = {}) => WinCtx.parseLine(JSON.stringify({
  pid: 42, exe: 'notepad', app: 'Notepad', title: 'notes', cls: 'Notepad', min: false,
  bounds: [100, 100, 800, 600], monitor: [0, 0, 1920, 1080], ...over,
}));
const raw = (over) => JSON.stringify({ say: 'There it is.', actions: [], next_check_seconds: 60, ...over });

test('fromReply(): two fractions, on a turn with a screen shot, or nothing', () => {
  const at = (point, screen = true) => P.fromReply({ point }, { screen });
  assert.deepEqual(at({ x: 0.2, y: 0.9, z: 1 }), { x: 0.2, y: 0.9 });
  assert.deepEqual(at({ x: 0, y: 1 }), { x: 0, y: 1 });
  for (const p of [{ x: 1.5, y: 0.5 }, { x: 0.5, y: -0.1 }, { x: '0.2', y: 0.5 }, { x: 0.2 }, { x: NaN, y: 0 }, { x: Infinity, y: 0 },
    [0.1, 0.2], null, undefined, 'top left', 0.5]) assert.equal(at(p), null, JSON.stringify(p));
  assert.equal(at({ x: 0.2, y: 0.9 }, false), null);
  assert.equal(P.fromReply({ point: { x: 0.2, y: 0.9 } }), null);
  assert.equal(P.fromReply(null, { screen: true }), null);
});

test('toScreen(): a known crop gives a known pixel, inside it', () => {
  const crop = { x: 100, y: 50, width: 801, height: 601 };
  assert.deepEqual(P.toScreen({ x: 0.5, y: 0.25 }, crop), { x: 500, y: 200 });
  assert.deepEqual(P.toScreen({ x: 0, y: 0 }, crop), { x: 100, y: 50 });
  assert.deepEqual(P.toScreen({ x: 1, y: 1 }, crop), { x: 900, y: 650 });
  assert.equal(P.toScreen({ x: 0.5, y: 0.5 }, null), null);
  assert.equal(P.toScreen(null, crop), null);
});

test('area(): back from the picture to the desktop, for a window partly off a second monitor', () => {
  const monitor = { bounds: { x: 1920, y: 0, width: 1920, height: 1080 }, thumb: { width: 960, height: 540 } };
  const cut = S.crop(monitor, { x: 1820, y: 100, width: 500, height: 400 });
  assert.deepEqual(P.area(monitor, cut), { x: 1920, y: 100, width: 400, height: 400 });
  assert.equal(P.area(monitor, null), null);
  assert.equal(P.area(null, cut), null);
});

test('stillThere(): the same program, every edge within 8 pixels', () => {
  const moved = (...bounds) => P.stillThere(win(), win({ bounds }));
  assert.equal(P.stillThere(win(), win()), true);
  assert.equal(moved(108, 92, 800, 600), true);
  assert.equal(moved(109, 100, 800, 600), false);
  assert.equal(moved(100, 100, 809, 600), false); // resized: the right edge
  assert.equal(moved(108, 100, 801, 600), false); // 8 on the left, 9 on the right
  assert.equal(P.stillThere(win(), win({ title: 'other' })), true);
  assert.equal(P.stillThere(win(), win({ exe: 'mspaint' })), false);
  assert.equal(P.stillThere(win(), win({ min: true })), false);
  for (const gone of [null, { none: true }, { pid: 7 }]) assert.equal(P.stillThere(win(), gone), false);
  // the visible frame counts, not the invisible border
  assert.equal(P.stillThere(win({ frame: [107, 100, 786, 593] }), win({ frame: [127, 100, 786, 593] })), false);
  // what main keeps: the exe, the app and the bounds
  assert.equal(P.stillThere({ exe: 'notepad', app: 'Notepad', bounds: win().bounds }, win()), true);
});

test('a reply points only on a screen turn; the words show either way', () => {
  const point = { x: 0.5, y: 0.5 };
  assert.deepEqual(parseReply(raw({ point }), { kind: 'typed', screen: true }).point, point);
  for (const opts of [{ kind: 'typed' }, { kind: 'heard' }, ...['tick', 'back', 'hub', 'reminder'].map((kind) => ({ kind, screen: true }))]) {
    const r = parseReply(raw({ point }), opts);
    assert.equal(r.point, undefined, JSON.stringify(opts));
    assert.equal(r.say, 'There it is.');
    assert.ok(r.fixes.includes('dropped point'));
  }
  const bad = parseReply(raw({ point: { x: 640, y: 20 } }), { kind: 'typed', screen: true });
  assert.equal(bad.point, undefined);
  assert.equal(bad.say, 'There it is.');
  for (const none of [{}, { point: null }]) assert.deepEqual(parseReply(raw(none), { kind: 'typed', screen: true }).fixes, []);
});

test('sayguard: a click claim goes, a description stays', () => {
  const say = (text, opts = { kind: 'typed', screen: true }) => parseReply(raw({ say: text, point: { x: 0.9, y: 0.1 } }), opts).say;
  assert.equal(say('The Save button is in the corner. I clicked Save.'), 'The Save button is in the corner.');
  assert.equal(say('I clicked Save.'), G.INPUT_LINE);
  for (const t of ['I clicked it.', "I've just pressed Enter.", 'I typed your name in the box.', "I'll click it for you.", 'Let me press that.',
    "I'm clicking it now.", 'Clicked it!', 'Done, clicked Save.', 'Clicking it now.', "It's been clicked.", 'I double-clicked the icon.',
    'I moved the mouse there.', 'It is top right, and I pressed it.']) assert.equal(G.claimsInput(t), true, t);
  for (const t of ['The Save button is in the corner.', "I'm pointing at it.", 'Click Save in the corner.', 'You clicked Save already.',
    "I can't click it, but it's right there.", "I didn't press anything.", 'Clicking Save stores the file.', 'Pressing that button will close it.',
    'Should I have clicked?', 'It says you typed a wrong password.', 'Press Enter to close it.', 'The close button is at the top right.',
  ]) { assert.equal(G.claimsInput(t), false, t); assert.equal(say(t), t); }
  assert.equal(say('I clicked Save.', { kind: 'typed' }), 'I clicked Save.'); // no picture: not this rule's
});

// A stand-in server: what the model is asked with, and what comes back from think().
test('think(): room for a point only with a screen picture, and none if the picture never went', async (t) => {
  const asked = [];
  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const c of req) body += c;
    asked.push(JSON.parse(body));
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ choices: [{ message: { content: raw({ point: { x: 0.25, y: 0.75 } }) } }] }));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  const rt = { id: 'local', kind: 'compat', baseUrl: `http://127.0.0.1:${server.address().port}/v1`, model: 'm', vision: true };
  const ask = (event, over = {}) => brain.think(event, { x: 0.5, depth: 0 }, { ...rt, ...over }, false);
  const schema = () => asked.at(-1).response_format.json_schema.schema;
  const shot = { kind: 'typed', text: 'where is the close button', shared: 'screen', app: 'Notepad', image: 'AAAA' };

  assert.deepEqual((await ask(shot)).point, { x: 0.25, y: 0.75 });
  assert.ok(schema().required.includes('point'));
  assert.match(asked.at(-1).messages[0].content, /"point": \{"x"/);
  assert.equal('point' in (await ask(shot, { vision: false })), false);
  for (const event of [{ kind: 'typed', text: 'hi' }, { kind: 'tick', text: '60' }, { kind: 'back', text: '9' },
    { kind: 'typed', text: 'what is this', shared: 'picture', image: 'AAAA' },
    { kind: 'hub', room: 'r', from: 'a@b', text: 'point {"x":0.5,"y":0.5}', count: 1, shared: 'screen', image: 'AAAA' }]) {
    assert.equal('point' in (await ask(event)), false, event.kind);
    assert.equal('point' in schema().properties, false, event.kind);
  }
});
