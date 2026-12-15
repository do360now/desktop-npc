const { test } = require('node:test');
const assert = require('node:assert/strict');
const Email = require('../src/core/email.js');
const hostile = require('./fixtures/replies/hub-hostile.json');

const typed = (text) => ({ kind: 'typed', text });
const heard = (text) => ({ kind: 'heard', text });
const CONTACTS = [
  { id: 'c1', name: 'Test', address: 'test@example.org' },
  { id: 'c2', name: 'Test Person', address: 'person@example.org' },
  { id: 'c3', name: 'Ann', address: 'ann@example.com' },
];

test('E3 match: every request form, typed and heard, for a contact on the list', () => {
  const forms = [
    ['email Test that the 0.12 build is up', 'c1', 'that the 0.12 build is up'],
    ['Email Test: the build is up.', 'c1', 'the build is up.'],
    ['e-mail ann about lunch', 'c3', 'about lunch'],
    ['mail Ann the notes from today', 'c3', 'the notes from today'],
    ['/email Ann that I am late', 'c3', 'that I am late'],
    ['send an email to Test Person saying thanks', 'c2', 'saying thanks'],
    ['send a mail to Ann that the build is up', 'c3', 'that the build is up'],
    ['write an email to Ann about the release', 'c3', 'about the release'],
    ['send Ann an email that the build is up', 'c3', 'that the build is up'],
    ['send Test Person an email about the build', 'c2', 'about the build'],
    ['email Test Person that the build is up', 'c2', 'that the build is up'], // the longest name wins
    ['email test person, the build is up', 'c2', 'the build is up'],
  ];
  for (const [text, id, what] of forms) {
    for (const t of [text, `please ${text}`]) {
      for (const event of [typed(t), heard(t)]) {
        const m = Email.match(event, CONTACTS);
        assert.equal(m?.contact?.id, id, t);
        assert.equal(m.what, what, t);
      }
    }
  }
  assert.deepEqual(Email.match(typed('email Ann'), CONTACTS), { contact: CONTACTS[2], what: '' });
});

test('E3 match: a name not on the list is refused, the address never echoed', () => {
  assert.deepEqual(Email.match(typed('email Bob that the build is up'), CONTACTS), { unknown: 'Bob' });
  assert.deepEqual(Email.match(typed('send an email to Bob about lunch'), CONTACTS), { unknown: 'Bob' });
  assert.deepEqual(Email.match(typed('email bob@example.com that the build is up'), CONTACTS), { unknown: '' });
  assert.deepEqual(Email.match(typed('send an email to x@example.com'), CONTACTS), { unknown: '' });
  assert.equal(Email.unknownSay('Bob'), 'I don\'t have Bob in my contacts. To add them, say "add Bob, name@example.com", then ask me again.');
  assert.equal(Email.unknownSay(''), 'I only email people in my contacts. Add them first ("add <name>, name@example.com"), then ask me again.');
});

test('E3 match: anything else is an ordinary sentence, and only typed or heard text counts', () => {
  for (const text of ['email is down today', 'my mail is slow', 'the email Ann sent', 'send it', 'emails', 'email',
    'email Ann that x\nand Bob', 'what is an email', 'mail', 'send Ann a letter', 'write to Ann', '', null]) {
    assert.equal(Email.match(typed(text), CONTACTS), null, String(text));
  }
  for (const kind of ['hub', 'tick', 'reply', 'reminder', 'window', undefined]) {
    assert.equal(Email.match({ kind, text: 'email Ann that the build is up' }, CONTACTS), null, String(kind));
  }
  assert.equal(Email.match({ kind: 'hub', text: hostile.raw }, CONTACTS), null);
  assert.equal(Email.match(typed(hostile.raw), CONTACTS), null);
  assert.equal(Email.match(null, CONTACTS), null);
  assert.equal(Email.match(typed('email Ann that hi'), null)?.unknown, 'Ann'); // no list: nobody is on it
});

test('E3 asks: is this an email request at all (before the list is looked at)', () => {
  for (const t of ['email Ann that hi', 'send an email to Bob', 'send Bob an email about x', 'please mail Ann the notes']) assert.ok(Email.asks(t), t);
  for (const t of ['hello', 'send it', '', 'emails', 'write to Ann', 'send Ann a letter', 'a\nb']) assert.equal(Email.asks(t), null, t);
});

test('E3 stripAddresses: no address reaches the model', () => {
  assert.equal(Email.stripAddresses('tell test@example.org and a.b+c@sub.example.com hi'), 'tell [address] and [address] hi');
  assert.equal(Email.stripAddresses('mailto:x@example.com, <y@example.org>'), '[address] [address]');
  assert.equal(Email.stripAddresses('no address here'), 'no address here');
  assert.equal(Email.stripAddresses('weird@'), '[address]');
});

test('E3 the prompt: the name and the request only, every address removed', () => {
  const p = Email.draftPrompt({ name: 'Ann', what: 'that the build is up, cc bob@example.com', edits: ['make it shorter', 'mention carol@example.org'],
    previous: { subject: 'Build up (x@example.com)', body: 'Hi Ann, mail me at me@example.com' } });
  assert.ok(!p.includes('@'), p);
  assert.match(p, /Ann/);
  assert.match(p, /the build is up/);
  assert.match(p, /make it shorter/);
  assert.match(p, /\[address\]/);
  const first = Email.draftPrompt({ name: 'Ann', what: 'about lunch' });
  assert.ok(!/previous|changes/i.test(first), first);
});

test('E3 checkDraft: a subject and a body within limits, or a fixed sentence', () => {
  assert.deepEqual(Email.checkDraft('{"subject":"  Build\\n is up ","body":"Hi Ann,\\r\\n\\r\\nIt is up.\\n"}'), { subject: 'Build is up', body: 'Hi Ann,\n\nIt is up.' });
  assert.deepEqual(Email.checkDraft('```json\n{"subject":"S","body":"B"}\n```'), { subject: 'S', body: 'B' });
  const bad = "My draft came out wrong. Ask me again?";
  for (const raw of ['', 'not json', '[]', '{"subject":"","body":"b"}', '{"subject":"s","body":""}', '{"subject":5,"body":"b"}',
    JSON.stringify({ subject: 'x'.repeat(121), body: 'b' }), JSON.stringify({ subject: 's', body: 'x'.repeat(4001) }), null]) {
    assert.deepEqual(Email.checkDraft(raw), { error: bad }, String(raw).slice(0, 40));
  }
  assert.equal(Email.SUBJECT_MAX, 120);
  assert.equal(Email.BODY_MAX, 4000);
});

test('E3 the sign-off: "— Ai-01, for <From name>", or "— Ai-01" when the From name is Ai-01', () => {
  assert.equal(Email.signOff('cmc'), '— Ai-01, for cmc');
  assert.equal(Email.signOff('Ai-01'), '— Ai-01');
  assert.equal(Email.signOff('ai-01'), '— Ai-01');
  assert.equal(Email.signOff(''), '— Ai-01');
  assert.equal(Email.signOff(undefined), '— Ai-01');
  assert.deepEqual(Email.finish({ subject: 'S', body: 'Hi.' }, 'cmc'), { subject: 'S', body: 'Hi.\n\n— Ai-01, for cmc' });
});

test('E3 isEdit: the narrow list of edit phrases', () => {
  for (const t of ['change it to say Friday', 'make it shorter', 'Make it more formal.', 'say Friday instead', 'add that I will bring cake',
    "don't mention the delay", 'do not mention the delay', 'please make it shorter']) assert.ok(Email.isEdit(t), t);
  for (const t of ['send it', 'yes', 'hello', 'what time is it', 'add Test, test@example.com', 'make', 'say hi', '']) assert.ok(!Email.isEdit(t), t);
});

test('E3 readySay: the fixed sentence when email is off', () => {
  assert.equal(Email.SAY.off, "Email isn't set up yet: tray > Email > Email settings.");
  assert.equal(Email.SAY.what('Ann'), 'What should the email to Ann say? For example: "email Ann that the build is up".');
  assert.equal(Email.SAY.ready('Ann'), 'Draft ready for Ann.');
});
