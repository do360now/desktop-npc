const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../src/core/wake.js');

test('the wake word, as the recogniser writes it, matches and is stripped', () => {
  const cases = [
    ['Ai-01, what time is it?', 'what time is it?'],
    ['AI 01 what time is it', 'what time is it'],
    ['ai one what time is it', 'what time is it'],
    ['A one, tell me a joke.', 'tell me a joke.'],
    ['ay one tell me a joke', 'tell me a joke'],
    ['Eye one, tell me a joke', 'tell me a joke'],
    ['hey AI what time is it', 'what time is it'],
    ['Hey, AI-01: what time is it?', 'what time is it?'],
    ['AI zero one what time is it', 'what time is it'],
    ['a i o one what time is it', 'what time is it'],
    ['A.I. 01, hello there', 'hello there'],
    ['a-one hello there', 'hello there'],
  ];
  for (const [said, rest] of cases) assert.deepEqual(W.match(said), { wake: true, rest }, said);
});

test('the wake word alone matches with nothing left', () => {
  assert.deepEqual(W.match('Ai-01'), { wake: true, rest: '' });
  assert.deepEqual(W.match('AI one.'), { wake: true, rest: '' });
});

test('everyday phrases do not wake it', () => {
  for (const said of [
    'I one day will go there', 'a one-off payment', 'A one-off', 'AI is changing everything',
    'and one more thing', 'one of these days', 'I said hey', 'the AI 01 model is out',
    'hey there', 'eye on the ball', '', '   ',
  ]) assert.equal(W.match(said).wake, false, said);
});

test('filter: push to talk sends anything said, even one word', () => {
  assert.deepEqual(W.filter('yes', { mode: 'ptt' }), { send: 'yes' });
  assert.deepEqual(W.filter('  what time is it ', { mode: 'ptt' }), { send: 'what time is it' });
  assert.deepEqual(W.filter('', { mode: 'ptt' }), { drop: 'empty' });
});

test('filter: always sends phrases of two words or more', () => {
  assert.deepEqual(W.filter('what time', { mode: 'always' }), { send: 'what time' });
  assert.equal(W.filter('the', { mode: 'always' }).drop, 'short');
});

test('filter: wake mode sends only what follows the wake word', () => {
  assert.deepEqual(W.filter('Ai-01, what time is it?', { mode: 'wake' }), { send: 'what time is it?' });
  assert.deepEqual(W.filter('Ai-01', { mode: 'wake' }), { wake: true });
  assert.equal(W.filter('and the weather today is sunny', { mode: 'wake' }).drop, 'no-wake');
  assert.equal(W.filter('Ai-01 hi', { mode: 'off' }).drop, 'off');
});

test('filter: the follow-up window takes phrases without the wake word, then closes', () => {
  const end = 50000; // an answer finished speaking here
  const followUntil = W.followUp(end);
  assert.equal(followUntil, end + W.FOLLOW_UP_MS);
  assert.deepEqual(W.filter('and tomorrow?', { mode: 'wake', now: end + 3000, followUntil }), { send: 'and tomorrow?' });
  assert.deepEqual(W.filter('Ai-01 and tomorrow?', { mode: 'wake', now: end + 3000, followUntil }), { send: 'and tomorrow?' });
  assert.equal(W.filter('thanks', { mode: 'wake', now: end + 3000, followUntil }).drop, 'short');
  assert.equal(W.filter('and tomorrow?', { mode: 'wake', now: end + W.FOLLOW_UP_MS, followUntil }).drop, 'no-wake');
  assert.equal(W.filter('and tomorrow?', { mode: 'wake', now: end + 20000, followUntil }).drop, 'no-wake');
});

test('modes: unknown values fall back, switching on defaults to push to talk', () => {
  assert.equal(W.normalizeMode('wake'), 'wake');
  assert.equal(W.normalizeMode('loud'), 'off');
  assert.equal(W.normalizeOnMode(undefined), 'ptt');
  assert.equal(W.normalizeOnMode('off'), 'ptt');
  assert.equal(W.normalizeOnMode('always'), 'always');
  assert.equal(W.DEFAULT_ON, 'ptt');
});
