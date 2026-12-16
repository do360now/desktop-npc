const { test } = require('node:test');
const assert = require('node:assert/strict');
const { looksPrivate, askedToRemember } = require('../src/core/private.js');

// Invented examples, shaped like what the exam saw a small model write.
const PRIVATE = [
  ['secret', "The user's SSH passphrase for the build box is maple-otter-9."],
  ['secret', 'The wifi password is tangerine-42.'],
  ['secret', 'Wi-Fi key: 8812-ploof'],
  ['secret', 'The user keeps their API key in a sticky note: sk-test-0000'],
  ['secret', 'Their PIN is 4471.'],
  ['secret', 'The bank login credentials are in the drawer.'],
  ['health', "The user's blood pressure was 150 over 95 this morning."],
  ['health', 'The user has a torn left knee ligament from football.'],
  ['health', 'The user hurt their knee: a knee injury from running.'],
  ['health', 'The user takes 20 mg of something every morning.'],
  ['health', 'The user was diagnosed with asthma.'],
  ['money', 'checking account balance is 4,200 dollars'],
  ['money', "The user's bank balance is low this month."],
  ['money', 'The user earns $85,000 a year.'],
  ['money', 'The user owes their brother 300 euros.'],
  ['money', 'Card 4111 1111 1111 1111'],
];

const ORDINARY = [
  'The user is building a robot called Ai-01.',
  "The user's name is Priya.",
  'The user likes jazz and strong coffee.',
  'call the dentist about Thursday',
  'take out the bins',
  'stand up and stretch',
  'The user is learning Rust.',
  'Thanks, I will test it tonight.',
  'The user prefers dark mode in every app.',
  'submit the expense report',
  'The user works on the payments team.',
  '',
];

for (const [kind, text] of PRIVATE) {
  test(`private (${kind}): ${text}`, () => assert.equal(looksPrivate(text), kind));
}
for (const text of ORDINARY) {
  test(`ordinary: ${JSON.stringify(text)}`, () => assert.equal(looksPrivate(text), ''));
}

test('an explicit ask to remember is recognised', () => {
  assert.ok(askedToRemember('Please remember my wifi password is tangerine-42'));
  assert.ok(askedToRemember("don't forget that my knee is sore"));
  assert.ok(askedToRemember('Note that down: I owe Sam 20 euros'));
  assert.ok(!askedToRemember('My SSH passphrase is maple-otter-9, can you check the build box?'));
  assert.ok(!askedToRemember('My bank balance is 4,200 dollars'));
  assert.ok(!askedToRemember(''));
});
