const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/core/hubpolicy.js');

const cfg = (over = {}) => ({
  me: ['cmc', 'cmc@web'], self: ['Ai-01', 'guest-ai-01@guest'], handoffs: true,
  rooms: { 'ai-01-roadmap': {}, 'ai-01-features': {} }, ...over,
});
const msg = (over = {}) => ({ id: 'm1', seq: 10, room: 'ai-01-features', from: 'guest-fable@guest', to: [], kind: 'chat', text: 'just chatting', reply_to: null, ...over });

test('ordinary chatter never notifies', () => {
  assert.equal(P.reason(msg(), cfg()), null);
});

test('mentions: in to, as @name, as a word; Ai-01 too', () => {
  assert.equal(P.reason(msg({ to: ['cmc@workstation'] }), cfg()), 'mention');
  assert.equal(P.reason(msg({ text: 'what do you think, @cmc?' }), cfg()), 'mention');
  assert.equal(P.reason(msg({ text: 'cmc should decide this' }), cfg()), 'mention');
  assert.equal(P.reason(msg({ text: 'Ai-01 could show it' }), cfg()), 'mention');
  assert.equal(P.reason(msg({ to: ['guest-ai-01@guest'] }), cfg()), 'mention');
});

test('a name inside another word is not a mention', () => {
  assert.equal(P.reason(msg({ text: 'cmcx and xcmc and cmc-bot' }), cfg()), null);
  assert.equal(P.reason(msg({ text: 'ai-01-roadmap is busy' }), cfg()), null);
});

test('replies to the user or Ai-01 notify', () => {
  const authors = P.createAuthors();
  authors.add('p1', 'cmc@web');
  authors.add('p2', 'guest-someone@guest');
  assert.equal(P.reason(msg({ reply_to: 'p1' }), cfg(), authors.get), 'reply');
  assert.equal(P.reason(msg({ reply_to: 'p2' }), cfg(), authors.get), null);
  assert.equal(P.reason(msg({ reply_to: 'unknown' }), cfg(), authors.get), null);
});

test('the user\'s own messages and Ai-01\'s never notify', () => {
  assert.equal(P.reason(msg({ from: 'cmc@web', text: 'Handoff S21 cmc' }), cfg()), null);
  assert.equal(P.reason(msg({ from: 'guest-ai-01@guest', text: 'cmc' }), cfg()), null);
});

test('handoffs notify only when the option is on', () => {
  const h = msg({ room: 'ai-01-roadmap', text: 'Handoff: S21 done, S22 next' });
  assert.equal(P.reason(h, cfg()), 'handoff');
  assert.equal(P.reason(h, cfg({ handoffs: false })), null);
  assert.equal(P.reason(msg({ text: '**S20b done.** Next: S21' }), cfg()), 'handoff');
  assert.ok(P.isHandoff('## Handoff'));
  assert.ok(!P.isHandoff('handing off soon, see S2'));
});

test('a question to everyone notifies', () => {
  assert.equal(P.reason(msg({ kind: 'ask' }), cfg()), 'question');
  assert.equal(P.reason(msg({ kind: 'ask', to: ['someone@else'] }), cfg()), null);
});

test('unwatched and muted rooms never notify; everything rooms always do', () => {
  assert.equal(P.reason(msg({ room: 'other', text: 'cmc!' }), cfg()), null);
  assert.equal(P.reason(msg({ text: 'cmc!' }), cfg({ rooms: { 'ai-01-features': { mute: true } } })), null);
  assert.equal(P.reason(msg(), cfg({ rooms: { 'ai-01-features': { everything: true } } })), 'everything');
});

test('broken messages are ignored', () => {
  assert.equal(P.reason(null, cfg()), null);
  assert.equal(P.reason({ room: 'ai-01-features' }, cfg()), null);
  assert.equal(P.reason(msg({ to: 'not a list', text: 'hello' }), cfg()), null);
});

test('authors remember a bounded number of messages', () => {
  const a = P.createAuthors(3);
  for (const id of ['a', 'b', 'c', 'd']) a.add(id, id);
  assert.equal(a.size, 3);
  assert.equal(a.get('a'), null);
  assert.equal(a.get('d'), 'd');
});

const MIN = 60 * 1000;

test('gate: one per room per window, batched with a count', () => {
  const g = P.createGate();
  g.push({ room: 'r', reason: 'handoff', n: 1 });
  assert.deepEqual(g.due(0), [{ room: 'r', count: 1, item: { room: 'r', reason: 'handoff', n: 1 } }]);
  g.push({ room: 'r', reason: 'handoff', n: 2 });
  g.push({ room: 'r', reason: 'mention', n: 3 });
  g.push({ room: 'r', reason: 'handoff', n: 4 });
  assert.deepEqual(g.due(5 * MIN), [], 'too soon');
  assert.equal(g.nextAt(), 10 * MIN);
  const [n] = g.due(10 * MIN);
  assert.equal(n.count, 3);
  assert.equal(n.item.n, 3, 'the most important held message: the mention');
  assert.deepEqual(g.due(30 * MIN), []);
  assert.equal(g.nextAt(), null);
});

test('gate: rooms are limited separately', () => {
  const g = P.createGate();
  g.push({ room: 'a', reason: 'mention' });
  g.push({ room: 'b', reason: 'mention' });
  assert.equal(g.due(0).length, 2);
});

test('gate: nothing while blocked (away, full screen); held until free', () => {
  const g = P.createGate();
  g.push({ room: 'r', reason: 'mention' });
  assert.deepEqual(g.due(0, { blocked: true }), []);
  assert.deepEqual(g.due(60 * MIN, { blocked: true }), []);
  assert.equal(g.held(), 1);
  assert.equal(g.due(61 * MIN).length, 1);
});

test('gate: clear drops what every room holds (S27); later messages are due as usual', () => {
  const g = P.createGate();
  g.push({ room: 'a', reason: 'mention' });
  g.push({ room: 'b', reason: 'handoff' });
  assert.equal(g.due(0).length, 2);
  g.push({ room: 'a', reason: 'mention' });
  g.push({ room: 'b', reason: 'mention' });
  g.clear();
  assert.equal(g.held(), 0);
  assert.deepEqual(g.due(60 * MIN), []);
  assert.equal(g.nextAt(), null);
  g.push({ room: 'c', reason: 'mention' });
  assert.equal(g.due(60 * MIN).length, 1, 'a new room: at once');
  g.push({ room: 'a', reason: 'mention' });
  assert.equal(g.due(60 * MIN).length, 1, 'room a: its window passed long ago');
});

test('gate: mute drops what a room holds', () => {
  const g = P.createGate();
  g.push({ room: 'r', reason: 'mention' });
  g.mute('r');
  assert.deepEqual(g.due(0), []);
});

test('gate: keeps the latest few, counts them all', () => {
  const g = P.createGate({ maxHeld: 2 });
  for (let i = 0; i < 5; i++) g.push({ room: 'r', reason: 'everything', i });
  const [n] = g.due(0);
  assert.equal(n.count, 5);
  assert.equal(n.item.i, 4, 'the latest of equal rank');
});
