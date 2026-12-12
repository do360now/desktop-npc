const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/core/commands.js');

test('parse() finds /look and /clip with their question', () => {
  assert.deepEqual(C.parse('/look what am I holding?'), { command: 'look', question: 'what am I holding?' });
  assert.deepEqual(C.parse('  /clip   summarise this  '), { command: 'clip', question: 'summarise this' });
  assert.deepEqual(C.parse('/LOOK'), { command: 'look', question: '' });
  assert.deepEqual(C.parse('/clip'), { command: 'clip', question: '' });
});

test('parse() leaves ordinary messages alone', () => {
  assert.equal(C.parse('look at this'), null);
  assert.equal(C.parse('/looking good'), null);
  assert.equal(C.parse('/clipboard'), null);
  assert.equal(C.parse('/help'), null);
  assert.equal(C.parse('and /look'), null);
});

test('looksSecret() flags keys and long unbroken runs, not prose', () => {
  for (const s of ['sk-ant-abc123', 'ghp_1234567890abcdef', 'xoxb-1-2-3', 'AKIAIOSFODNN7EXAMPLE',
    'Zm9vYmFyYmF6cXV4cXV1eHF1dXhxdXV4cXV1eA==', '-----BEGIN RSA PRIVATE KEY-----\nabc']) {
    assert.ok(C.looksSecret(s), s);
  }
  for (const s of ['', 'Hello there, can you summarise this?', 'short', 'https://example.com/a',
    'A long paragraph with spaces in it, well past thirty-two characters.']) {
    assert.equal(C.looksSecret(s), false, s);
  }
});

test('clip() caps at 4,000 characters and remembers the full length', () => {
  const c = C.clip('a b '.repeat(2000));
  assert.equal(c.text.length, C.CLIP_MAX);
  assert.equal(c.length, 8000);
  assert.equal(c.cut, true);
  assert.equal(C.clip('hi').cut, false);
  assert.equal(C.clip(undefined).text, '');
});

test('preview() states the size, the cut and a secret warning', () => {
  assert.equal(C.preview(C.clip('x'.repeat(5) + ' ' + 'y'.repeat(1228))), 'Send clipboard (1,234 characters)? Enter sends, Esc cancels.');
  assert.equal(C.preview(C.clip('hello world '.repeat(500))), 'Send clipboard (the first 4,000 of 6,000 characters)? Enter sends, Esc cancels.');
  assert.match(C.preview(C.clip('sk-ant-api03-secret')), /looks like a password or key/);
  assert.match(C.preview(C.clip('   ')), /no text/);
});
