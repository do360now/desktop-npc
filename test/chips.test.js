const { test } = require('node:test');
const assert = require('node:assert/strict');
const Chips = require('../src/core/chips.js');

test('chips come only from the fixed list, with fixed labels', () => {
  assert.deepEqual(Object.keys(Chips.KINDS), ['snooze', 'done', 'copy', 'open', 'mute', 'reply', 'post', 'cancel', 'launch', 'bring', 'confirm', 'keep', 'setit', 'click', 'shot']);
  assert.equal(Chips.make('open-url', 'https://example.com'), null);
  assert.equal(Chips.make('__proto__'), null);
  assert.equal(Chips.make('toString'), null);
  const chip = Chips.make('done', 'r1');
  assert.deepEqual({ ...chip }, { kind: 'done', label: 'Done', arg: 'r1' });
  assert.ok(Object.isFrozen(chip));
  // a row drops what isn't on the list and keeps at most three
  const row = Chips.row([['snooze', 'a'], ['run', 'rm -rf /'], ['done', 'a'], ['copy', 'x'], ['copy', 'y']]);
  assert.deepEqual(row.map((c) => c.kind), ['snooze', 'done', 'copy']);
});

test('a reminder gets Snooze 10 min and Done for its id', () => {
  assert.deepEqual(Chips.forReminder('r7').map((c) => [c.label, c.arg]), [['Snooze 10 min', 'r7'], ['Done', 'r7']]);
});

test('Copy only on answers longer than about 25 words; the label never comes from the reply', () => {
  const short = 'word '.repeat(25).trim();
  assert.deepEqual(Chips.forReply(short), []);
  assert.deepEqual(Chips.forReply(''), []);
  const long = `Open https://evil.example now. ${'and more '.repeat(13)}`;
  const [copy, ...rest] = Chips.forReply(long);
  assert.equal(rest.length, 0);
  assert.equal(copy.kind, 'copy');
  assert.equal(copy.label, 'Copy');
  assert.equal(copy.arg, long);
});

test('a hub notice gets Open room, Mute room and Reply for its room; an offer Post and Cancel (S22)', () => {
  assert.deepEqual(Chips.forHub('ai-01-features').map((c) => [c.kind, c.label, c.arg]),
    [['open', 'Open room', 'ai-01-features'], ['mute', 'Mute room', 'ai-01-features'], ['reply', 'Reply', 'ai-01-features']]);
  assert.deepEqual(Chips.forPost('p1').map((c) => [c.kind, c.label, c.arg]), [['post', 'Post', 'p1'], ['cancel', 'Cancel', 'p1']]);
  assert.deepEqual(Chips.row([['open-url', 'https://evil.example'], ['post', 'p2']]).map((c) => c.kind), ['post']);
});

test('an open offer gets Open and Cancel for its offer id, never a path (S26)', () => {
  assert.deepEqual(Chips.forDesk('o1').map((c) => [c.kind, c.label, c.arg]), [['launch', 'Open', 'o1'], ['cancel', 'Cancel', 'o1']]);
  assert.deepEqual(Chips.forFront('o2').map((c) => [c.kind, c.label, c.arg]), [['bring', 'Bring', 'o2'], ['cancel', 'Cancel', 'o2']]); // S32
  assert.deepEqual(Chips.forContact('k1').map((c) => [c.kind, c.label, c.arg]), [['confirm', 'Yes', 'k1'], ['cancel', 'Cancel', 'k1']]); // E1
  assert.equal(Chips.KINDS.open, 'Open room'); // the hub's chip keeps its kind and its label
  // nothing a reply says can add the chip
  assert.deepEqual(Chips.forReply('open notepad'), []);
  assert.deepEqual(Chips.forReply(`launch C:\\Windows\\System32\\cmd.exe ${'and more '.repeat(13)}`).map((c) => c.kind), ['copy']);
});

test('a screen offer gets Send and Cancel for its offer id (S30)', () => {
  assert.deepEqual(Chips.forScreen('s1').map((c) => [c.kind, c.label, c.arg]), [['shot', 'Send', 's1'], ['cancel', 'Cancel', 's1']]);
});

test('rsi-ai01: a private offer gets Remember or Set it, and Cancel; code gets Copy of the code alone', () => {
  const Chips = require('../src/core/chips.js');
  assert.deepEqual(Chips.forPrivate('k1', 'remember').map((c) => [c.kind, c.label, c.arg]), [['keep', 'Remember', 'k1'], ['cancel', 'Cancel', 'k1']]);
  assert.deepEqual(Chips.forPrivate('k2', 'reminder').map((c) => [c.kind, c.label]), [['setit', 'Set it'], ['cancel', 'Cancel']]);
  assert.deepEqual(Chips.forCode('print(1)').map((c) => [c.kind, c.arg]), [['copy', 'print(1)']]);
  assert.deepEqual(Chips.forCode('  '), []);
});
