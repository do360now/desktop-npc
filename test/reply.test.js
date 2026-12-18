const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseReply, validateReply } = require('../src/reply.js');
const { PROMPT_VERSION } = require('../src/brain.js');

const fixtures = path.join(__dirname, 'fixtures');
const replies = path.join(fixtures, 'replies');

test('reply fixtures match the current prompt version', () => {
  const version = fs.readFileSync(path.join(fixtures, 'PROMPT_VERSION'), 'utf8').trim();
  assert.equal(version, String(PROMPT_VERSION), 'Review the reply fixtures and update test/fixtures/PROMPT_VERSION');
});

for (const file of fs.readdirSync(replies).filter((name) => name.endsWith('.json'))) {
  // opts (optional): what else the harness knows on that turn: said, inCall, depth, rooms.
  const { name, kind, opts, raw, expect } = JSON.parse(fs.readFileSync(path.join(replies, file), 'utf8'));
  test(name, () => assert.deepEqual(parseReply(raw, { kind, ...opts }), expect));
}

test('non-finite JS numbers cannot steer the robot or its clock', () => {
  const actions = [{ type: 'move', x: NaN, depth: 0 }, { type: 'move', x: 0, depth: Infinity }];
  const reply = validateReply({ say: 'Hi', actions, next_check_seconds: NaN }, { kind: 'heard' });
  assert.equal(reply.ok, true);
  assert.equal(reply.say, 'Hi');
  assert.deepEqual(reply.actions, []);
  assert.equal(reply.next, 45);
  assert.ok(reply.fixes.length);
});

test('unusable speech gives a validation reason', () => {
  const result = validateReply({ say: null }, { kind: 'tick' });
  assert.equal(result.ok, false);
  assert.match(result.reason, /say/);
});

test('cutting an unbroken word leaves no dangling surrogate', () => {
  const word = 'a'.repeat(599);
  const reply = validateReply({ say: word + '😀more' }, { kind: 'typed' });
  assert.equal(reply.say, word);
});
