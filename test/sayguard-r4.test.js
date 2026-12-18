// rsi-ai01 round 4: Fable's review of 515c90b (#7949), A and B. The wordings here are new,
// not the review's: heard turns without punctuation, and hub messages in the first person.
// All names, rooms and values are invented.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Guard = require('../src/core/sayguard.js');
const { validateReply } = require('../src/reply.js');

const reply = (say, over = {}) => ({ say, actions: [], next_check_seconds: 30, mood: 'neutral', remember: '', code: '', ...over });
const remind = (text = 'feed the cat', seconds = 900) => ({ type: 'remind', x: 0, depth: 0, seconds, text });
const typed = (say, said, over = {}) => validateReply(reply(say, over), { kind: 'typed', said });
const heard = (say, said, over = {}) => validateReply(reply(say, over), { kind: 'heard', said });
const hub = (say, text, over = {}) => validateReply(reply(say), { kind: 'hub', hub: { room: 'ops-den', from: 'pia@lab', text, me: 'dana', ...over } });

// ---- A: a time or a topic first, with no comma ----
test('A: a request that starts with a time or a topic sets the reminder', () => {
  for (const said of [
    'at 6 remind me to feed the cat', 'at 7:30 pm remind me to lock the shed', 'tonight remind me to charge my phone',
    'in twenty minutes ping me about the oven', 'friday morning remind me to pay the rent',
    'every monday at 8 remind me to water the ferns', 'after dinner can you remind me to text Priya',
    'for the rice set a timer for 12 minutes', 'for the eggs a timer of six minutes please',
    'when I get home remind me to plug in the car', 'next week remind me about the dentist',
    'around noon could you set an alarm', 'by 4 I need a reminder to send the form',
    'at half past three wake me up', 'on thursday remind us to book the hall', 'okay so at 9 remind me to stretch',
    'At 11, remind me to call Oskar.',
  ]) {
    assert.ok(Guard.askedForReminder(said), said);
    const got = heard("Okay, I'll remind you.", said, { actions: [remind()] });
    assert.deepEqual(got.reminder, { seconds: 900, text: 'feed the cat' }, said);
    assert.equal(got.say, "Okay, I'll remind you.", said);
  }
});

test('A: a time first does not turn a remark or a refusal into a request', () => {
  for (const said of [
    'after lunch Sam will remind me', 'at work my phone reminds me', 'last night Priya set a timer',
    'at 5 they reminded me', 'tomorrow my sister will remind me', 'in the end he set an alarm',
    'at the shop I saw a timer for sale', 'yesterday you reminded me', 'on friday my boss set a reminder for everyone',
    "tomorrow don't remind me about the bins", 'at 6 no need for a reminder', 'when I was small my gran would remind me to floss',
  ]) {
    assert.ok(!Guard.askedForReminder(said), said);
    assert.equal(typed("Okay, I'll remind you.", said, { actions: [remind()] }).reminder, null, said);
  }
});

// ---- B: the sender's own first person on a hub turn ----
test('B: a report that passes on the sender\'s own "I" is kept', () => {
  for (const [say, text] of [
    ['Pia in ops-den says: "I\'ll restart the queue after lunch."', "I'll restart the queue after lunch."],
    ['From pia in ops-den: I restarted the queue, please check.', 'I restarted the queue, please check.'],
    ['Pia in ops-den says let me know if Friday suits.', 'let me know if Friday suits'],
    ['Pia in ops-den wrote that I\'m covering the late shift.', "I'm covering the late shift"],
    ['Pia in ops-den just let me know the queue is clear.', 'queue is clear'],
    ['Pia in ops-den: let me check the graphs first.', 'let me check the graphs first'],
    ["Pia in ops-den says she'll be offline till noon.", "I'll be offline till noon"],
    ["Pia in ops-den: I'm on it.", "I'm on it"],
  ]) {
    assert.equal(hub(say, text).say, say, say);
  }
  // the message's own words, passed on with nothing in front: quoted since round 6 (#7968)
  assert.equal(hub("I'll be offline till noon.", "I'll be offline till noon").say, 'There\'s a message in ops-den. pia@lab writes: "I\'ll be offline till noon."');
  // a colon after the room and sender: the rest is kept, not just the question
  assert.equal(hub('Room ops-den, from pia@lab: I will rotate the keys at 6. Any objections?', 'I will rotate the keys at 6. Any objections?').say,
    'Room ops-den, from pia@lab: I will rotate the keys at 6. Any objections?');
});

test('B: Ai-01\'s own promise is still taken out, next to a report or alone', () => {
  for (const [say, text, left] of [
    ["Pia in ops-den says the queue is stuck. I'll check it right away.", 'the queue is stuck', 'Pia in ops-den says the queue is stuck.'],
    ['Pia in ops-den says the queue is stuck, so I will look into it.', 'the queue is stuck', ''],
    ['Pia in ops-den needs the logs. Sure, let me have a look.', 'can someone send me the logs', 'Pia in ops-den needs the logs.'],
    ["Pia in ops-den asked about the logs. I've passed it along.", 'who has the logs?', 'Pia in ops-den asked about the logs.'],
    // the message's words, but not from where the promise starts
    ["I'll restart the queue for you.", 'the queue is stuck, can someone restart the queue', ''],
  ]) {
    assert.equal(hub(say, text).say, left, say);
  }
});
