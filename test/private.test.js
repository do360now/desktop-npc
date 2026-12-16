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
  ['health', 'My knee has been aching since my run yesterday'],
  ['health', "The user's back hurts after the move."],
  ['health', 'sharp pain in my left wrist'],
  ['health', 'The user has a sore throat.'],
  ['health', 'The user had a headache all day.'],
  ['secret', "The user's door code is 4471"],
  ['secret', "The user's wifi is maple-otter-9"],
  ['money', 'The user has 4200 in their account'],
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
  'The wifi is slow today.',
  "The user's zip code is 90210.",
  "I'll get back to you about the chart.",
  'The user ran 10 km yesterday.',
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

test('only a request to keep something counts, not a negation, a question or "can\'t remember"', () => {
  assert.ok(askedToRemember('my door code is 4471, remember that'));
  assert.ok(askedToRemember('Could you please remember that my PIN is 1234?'));
  assert.ok(askedToRemember('Remember: the wifi is maple-otter-9'));
  assert.ok(!askedToRemember("don't remember this, but my password is hunter2"));
  assert.ok(!askedToRemember("I can't remember if I told you, my bank balance is $4,200"));
  assert.ok(!askedToRemember('do you remember my wifi? the password is bluefish'));
  assert.ok(!askedToRemember('remember when we fixed the build?'));
});
