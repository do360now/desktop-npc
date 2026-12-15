const { test } = require('node:test');
const assert = require('node:assert/strict');
const Courier = require('../src/core/courier.js');

const ROOMS = ['ai-01-features', 'ai-01-roadmap'];

test('Open room: the address comes only from settings, plus /c/<watched room>', () => {
  assert.equal(Courier.roomUrl('http://10.0.0.5:3300', 'ai-01-features', ROOMS), 'http://10.0.0.5:3300/c/ai-01-features');
  assert.equal(Courier.roomUrl('http://10.0.0.5:3300/', 'AI-01-Roadmap', ROOMS), 'http://10.0.0.5:3300/c/ai-01-roadmap');
  assert.equal(Courier.roomUrl('ws://hub.local:3300/ws', 'ai-01-roadmap', ROOMS), 'http://hub.local:3300/c/ai-01-roadmap');
  assert.equal(Courier.roomUrl('wss://hub.example.com', 'ai-01-roadmap', ROOMS), 'https://hub.example.com/c/ai-01-roadmap');
  // a room that isn't watched, or anything that tries to be a URL, gives nothing
  assert.equal(Courier.roomUrl('http://10.0.0.5:3300', 'secret', ROOMS), null);
  assert.equal(Courier.roomUrl('http://10.0.0.5:3300', 'https://evil.example', ROOMS), null);
  assert.equal(Courier.roomUrl('http://10.0.0.5:3300', '../admin', [...ROOMS, '../admin']), 'http://10.0.0.5:3300/c/..%2Fadmin');
  // only http(s) or ws(s) hub addresses, with no path or query
  for (const bad of ['', 'file:///C:/x', 'javascript:alert(1)', 'http://hub/evil?x=1', 'hub.local:3300']) {
    assert.equal(Courier.roomUrl(bad, 'ai-01-roadmap', ROOMS), null, bad);
  }
});

test('/reply goes to the latest room, or to the room named first; @room from the Reply chip', () => {
  assert.deepEqual(Courier.parseTyped('/reply thanks, tonight', ROOMS, 'ai-01-features'), { room: 'ai-01-features', text: 'thanks, tonight' });
  assert.deepEqual(Courier.parseTyped('/reply ai-01-roadmap looks good', ROOMS, 'ai-01-features'), { room: 'ai-01-roadmap', text: 'looks good' });
  assert.deepEqual(Courier.parseTyped('/REPLY #AI-01-Roadmap ok', ROOMS, ''), { room: 'ai-01-roadmap', text: 'ok' });
  assert.deepEqual(Courier.parseTyped('@ai-01-features yes, the second voice', ROOMS, ''), { room: 'ai-01-features', text: 'yes, the second voice' });
  // one word after /reply that names a room is the text, not the room
  assert.deepEqual(Courier.parseTyped('/reply ai-01-roadmap', ROOMS, 'ai-01-features'), { room: 'ai-01-features', text: 'ai-01-roadmap' });
  // ordinary messages
  assert.equal(Courier.parseTyped('hello there', ROOMS, 'ai-01-features'), null);
  assert.equal(Courier.parseTyped('@sam are you there', ROOMS, 'ai-01-features'), null);
  // what can't be answered says why
  assert.match(Courier.parseTyped('/reply', ROOMS, 'ai-01-features').error, /after \/reply/);
  assert.match(Courier.parseTyped('/reply hi', ROOMS, '').error, /Which room/);
  assert.match(Courier.parseTyped('/reply hi', [], '').error, /not watching/);
  assert.match(Courier.parseTyped(`/reply ${'x'.repeat(1001)}`, ROOMS, 'ai-01-features').error, /at most 1000/);
});

test('the posted text says who is speaking', () => {
  assert.equal(Courier.format('cmc', "thanks,  I'll test\n it tonight"), "cmc (via Ai-01): thanks, I'll test it tonight");
  assert.equal(Courier.format('cmc@web, cmc', 'hi'), 'cmc (via Ai-01): hi');
  assert.equal(Courier.format('', 'hi'), 'The user (via Ai-01): hi');
  assert.equal(Courier.format('<b>x</b>', 'hi'), 'bxb (via Ai-01): hi');
});

test('yes and no, typed or said', () => {
  for (const y of ['yes', 'Yes.', 'yeah', 'post it', 'go ahead', 'ok please', 'okay']) assert.ok(Courier.isYes(y), y);
  for (const n of ['yes but change it', 'yesterday', 'post it tomorrow', 'no', '', 'send', 'Send it!', 'send it please', 'send the email']) assert.ok(!Courier.isYes(n), n);
  for (const n of ['no', 'Cancel', "don't post it", 'never mind']) assert.ok(Courier.isNo(n), n);
});

test('confirm: nothing goes without the offer it was asked about, in time, once', () => {
  let t = 1000;
  const c = Courier.createConfirm({ now: () => t });
  const a = c.propose({ room: 'ai-01-features', text: 'cmc (via Ai-01): hi' });
  assert.equal(a.until, 1000 + Courier.CONFIRM_MS);
  assert.equal(c.take('p999'), null); // not the one on offer
  assert.deepEqual(c.take(a.id), { id: a.id, room: 'ai-01-features', text: 'cmc (via Ai-01): hi', at: 1000 });
  assert.equal(c.take(a.id), null); // used up

  const b = c.propose({ room: 'ai-01-roadmap', text: 'x' });
  t += Courier.CONFIRM_MS + 1; // the user didn't answer in 30 s
  assert.equal(c.pending(), null);
  assert.equal(c.take(b.id), null);

  const d = c.propose({ room: 'ai-01-roadmap', text: 'first' });
  const e = c.propose({ room: 'ai-01-roadmap', text: 'second' }); // a new offer replaces the old
  assert.equal(c.take(d.id), null);
  assert.equal(c.cancel(e.id), true);
  assert.equal(c.take(e.id), null); // cancelled
});

// FND-010: what the overlay does with a hub turn's result.
test('hubOutcome: a hub turn cancelled while quiet shows no fallback note', () => {
  const { hubOutcome } = require('../src/core/courier.js');
  const ok = { ok: true, say: 'x' };
  assert.equal(hubOutcome({ result: ok, play: true, active: true, quiet: false }), 'present');
  assert.equal(hubOutcome({ result: ok, play: false, active: true, quiet: false }), 'note', 'cut short by the user: still say there was something');
  assert.equal(hubOutcome({ result: ok, play: false, active: true, quiet: true }), 'none', 'quiet: it is in the list, no note');
  assert.equal(hubOutcome({ result: { aborted: true }, play: false, active: true, quiet: true }), 'none', 'the late, aborted result while quiet');
  assert.equal(hubOutcome({ result: ok, play: false, active: false, quiet: false }), 'none', 'not on screen');
  assert.equal(hubOutcome({ result: { ok: false, error: { code: 'moved' } }, play: true, active: true, quiet: false }), 'none', 'another Hub (S27a)');
  assert.equal(hubOutcome({ result: undefined, play: false, active: true, quiet: false }), 'note');
});

// #7697 finding 1: a Hub switch while the brain writes the summary. Main had already taken
// the notice, so the result does not come back 'moved'; the overlay's own epoch says it.
test('hubOutcome: a summary from before a Hub switch is not told, not even as the note', () => {
  const { hubOutcome } = require('../src/core/courier.js');
  const ok = { ok: true, say: 'x' };
  assert.equal(hubOutcome({ result: ok, play: true, active: true, quiet: false, stale: true }), 'none');
  assert.equal(hubOutcome({ result: ok, play: false, active: true, quiet: false, stale: true }), 'none', 'no fallback note either');
  assert.equal(hubOutcome({ result: ok, play: true, active: true, quiet: false, stale: false }), 'present');
});

test('E1 "send it" is an email word: it never posts, and a post offer gets a hint', () => {
  for (const s of ['send', 'send it', 'Send it!', 'send it, please', 'send the email', 'Send the mail.']) {
    assert.ok(Courier.isSendWord(s), s);
    assert.ok(!Courier.isYes(s), s);
    assert.ok(!Courier.isNo(s), s);
  }
  for (const s of ['send it tomorrow', 'post it', 'yes', "don't send it", 'send an email to Test', '']) assert.ok(!Courier.isSendWord(s), s);
  assert.equal(Courier.SEND_HINT, "Say 'post it' to post that.");
  assert.ok(Courier.isNo("don't send it")); // dropping a post stays harmless
});
