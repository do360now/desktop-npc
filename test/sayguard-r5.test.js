// rsi-ai01 round 5: Fable's review of b71224b (#7954), A and B. The wordings are new, not
// the review's: heard turns without punctuation, first-person hub messages, and Ai-01's own
// promises next to a report. All names, rooms and values are invented.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Guard = require('../src/core/sayguard.js');
const { validateReply } = require('../src/reply.js');

const reply = (say, over = {}) => ({ say, actions: [], next_check_seconds: 30, mood: 'neutral', remember: '', code: '', ...over });
const remind = (text = 'turn the bread', seconds = 2700) => ({ type: 'remind', x: 0, depth: 0, seconds, text });
const heard = (say, said, over = {}) => validateReply(reply(say, over), { kind: 'heard', said });
const hub = (say, text, over = {}) => validateReply(reply(say), { kind: 'hub', hub: { room: 'build-room', from: 'kai@box', text, me: 'dana', ...over } });

// ---- A: "remind me" asks wherever it stands in the clause ----
test('A: a request after any time or topic phrase sets the reminder', () => {
  for (const said of [
    'in three quarters of an hour remind me to turn the bread', 'in four and a half minutes remind me',
    'in a few minutes ping me about the tea', 'on the second of june remind me to renew the lease',
    'forty minutes from now remind me', 'ten past seven wake me up', 'right after the match finishes ping me',
    'by the time the bus leaves wake us', 'as soon as the rain stops remind me to cycle home',
    'when the download completes remind me to restart', 'the soup remind me in a bit',
    'in about an hour or so can you remind me', 'sometime tonight please remind me to lock the car',
    'first thing on saturday remind me to mow the lawn', 'after the kids are in bed I want you to remind me to call Oskar',
  ]) {
    assert.ok(Guard.askedForReminder(said), said);
    const got = heard("Sure, I'll remind you.", said, { actions: [remind()] });
    assert.deepEqual(got.reminder, { seconds: 2700, text: 'turn the bread' }, said);
  }
});

test('A: a "remind me" with its own subject, a helper or "of" stays a remark', () => {
  for (const said of [
    'after the gym Lena will remind me', 'my watch would remind me but it is flat', 'they remind me every morning',
    'my kids always wake me at six', 'honestly the birds wake us at dawn', 'the neighbours remind me of my parents',
    'she keeps reminding me', 'Priya used to remind me every week', 'Oskar asked you to remind me',
    'did you ping me earlier', 'when will you wake me tomorrow', 'in the summer the gulls wake us early',
    'regarding that alarm, never mind', 'about the timer, scrap it', 'in an hour do not remind me',
  ]) {
    assert.ok(!Guard.askedForReminder(said), said);
    assert.equal(heard("Okay, I'll remind you.", said, { actions: [remind()] }).reminder, null, said);
  }
});

// ---- B: whose "I" it is on a hub turn ----
test('B: Ai-01\'s own promise or claim is dropped after a bare colon, "I said" or a changed quote', () => {
  for (const [say, text, left] of [
    ["Kai in build-room says the pipeline is red. Heads up: I'll rerun it now.", 'the pipeline is red', 'Kai in build-room says the pipeline is red.'],
    ["Kai in build-room wants a review. Status: I've passed it to Mo.", 'can someone review my branch', 'Kai in build-room wants a review.'],
    ["Kai in build-room needs a hand with the cache, and I said I'll help.", 'need a hand with the cache', ''],
    ['Kai in build-room asks for a reviewer. I will review it tonight.', 'I will review it tomorrow, who can review tonight?', 'Kai in build-room asks for a reviewer.'],
  ]) {
    assert.equal(hub(say, text).say, left, say);
  }
});

test('B: the sender\'s own first person after their name, a reporting word or a colon is kept', () => {
  for (const [say, text] of [
    ["Kai in build-room says he's off sick and added, I'll check messages at 4.", "off sick today, I'll check messages at 4"],
    ['In build-room, Kai wrote about the release: I already tagged the candidate.', 'I already tagged the candidate'],
    ["Kai in build-room: I'll be in late.", "I'll be in late"],
    ["Kai in build-room wrote: I'll rerun the pipeline tonight.", "I'll rerun the pipeline tonight"],
    ['From kai in build-room: I fixed the flaky test.', 'I fixed the flaky test'],
  ]) {
    assert.equal(hub(say, text).say, say, say);
  }
  // the message's own words with nothing in the sentence to say whose they are: quoted
  // since round 6 (#7968); "I'll" and "I will" are the same words
  assert.equal(hub('I will be in late.', "I'll be in late").say, 'There\'s a message in build-room. kai@box writes: "I will be in late."');
});
