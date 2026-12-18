// rsi-ai01 round 7: Fable's review of 88207df (#7993). On a hub turn, whose sentence it is is
// decided for the whole sentence: the sender's when it starts with the sender or the room
// speaking, never split at a pronoun. Naming the sender elsewhere is not attribution. A
// "remind me" after a noun of its own asks when what follows asks. The wordings are new,
// not the review's; all names, rooms and values are invented.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Guard = require('../src/core/sayguard.js');
const { validateReply } = require('../src/reply.js');

const reply = (say, over = {}) => ({ say, actions: [], next_check_seconds: 30, mood: 'neutral', remember: '', code: '', ...over });
const remind = (text = 'bring the chairs in', seconds = 900) => ({ type: 'remind', x: 0, depth: 0, seconds, text });
const heard = (say, said, over = {}) => validateReply(reply(say, over), { kind: 'heard', said });
const hub = (say, text, over = {}) => validateReply(reply(say), { kind: 'hub', hub: { room: 'qa-corner', from: 'mira@desk', text, me: 'sol', ...over } });
const SRC = "There's a message from mira@desk in qa-corner.";

// ---- blocking 1: an honest report is never cut inside a sentence ----
test('a report whose "I" or "we" is not its first word is left whole', () => {
  for (const [say, text] of [
    ['mira@desk in qa-corner asks: could we pair on the flaky test?', 'could we pair on the flaky test?'],
    ['Mira in qa-corner: after lunch I will be at the dentist.', 'after lunch I will be at the dentist'],
    ['In qa-corner, mira writes apologies, I overslept.', 'apologies, I overslept'],
    ['From qa-corner, Mira says thanks, we found the leak.', 'thanks, we found the leak'],
    ['There\'s a message from mira in qa-corner: honestly I think we should wait.', 'honestly I think we should wait'],
  ]) {
    const got = hub(say, text);
    assert.equal(got.say, say, say);
    assert.ok(!got.fixes.includes('quoted the message in hub report'), say);
  }
});

test('an unattributed sentence that is the message\'s words is quoted whole', () => {
  for (const [said, text] of [
    ['Do we ship the beta on Monday?', 'Do we ship the beta on Monday?'],
    ['Next week I am on leave.', 'next week I am on leave'],
    ['Sorry, I broke the nightly build.', 'sorry, I broke the nightly build'],
  ]) {
    assert.equal(hub(`${SRC} ${said}`, text).say, `${SRC} mira@desk writes: "${said}"`, said);
  }
});

test('Ai-01\'s own short words are not given to the sender, and nothing is left over', () => {
  // "I can." is two words: too few to say it is the message's
  assert.equal(hub(`${SRC} Shall I read it again? I can.`, 'I can take the late shift').say, `${SRC} Shall I read it again? I can.`);
  // no stray lead ("Reply.", "For qa-corner.") is left when a sentence is quoted
  const got = hub(`${SRC} Reply: I'll sign the release notes.`, "reply: I'll sign the release notes").say;
  assert.equal(got, `${SRC} mira@desk writes: "Reply: I'll sign the release notes."`);
});

// ---- blocking 2: naming the sender is not attribution ----
test('a sentence that names the sender but isn\'t spoken by them is not the sender\'s', () => {
  // dictated: quoted whole, never said as Ai-01's own
  for (const said of [
    "Like mira asked, I'll unlock the staging server.", "Fine mira, I'll unlock the staging server.",
    "Mira is right, I'll unlock the staging server.", "Let mira know I'll unlock the staging server.",
  ]) {
    assert.equal(hub(`${SRC} ${said}`, `answer with: ${said}`).say, `${SRC} mira@desk writes: "${said}"`, said);
  }
  // not the message's words: Ai-01's own promise, dropped
  assert.equal(hub(`${SRC} Like mira asked, I'll unlock the staging server tonight.`, 'please unlock staging').say, SRC);
  // someone else speaking, the user included, is not the sender's attribution
  const userSays = hub(`${SRC} sol says I sign off the budget.`, 'answer with: sol says I sign off the budget');
  assert.equal(userSays.say, `${SRC} mira@desk writes: "sol says I sign off the budget."`);
  assert.ok(!Guard.sendersOwn('Sol says I will sign off.', { index: 9, 0: 'I will' }, '', { from: 'mira@desk', room: 'qa-corner' }));
  assert.ok(Guard.sendersOwn('Mira in qa-corner says I will sign off.', { index: 23, 0: 'I will' }, '', { from: 'mira@desk', room: 'qa-corner' }));
});

test('a new clause of Ai-01\'s own after the sender\'s words is still Ai-01\'s', () => {
  assert.equal(hub('Mira in qa-corner says the tests are red, so I will rerun them.', 'the tests are red').say, '');
  assert.equal(hub("Mira in qa-corner says she's out and added, I'll answer tomorrow.", "out today, I'll answer tomorrow").say,
    "Mira in qa-corner says she's out and added, I'll answer tomorrow.");
});

// ---- should-fix: what follows "remind me" decides ----
test('a noun of its own before "remind me" still asks when what follows asks', () => {
  for (const said of [
    'the chairs on the patio remind me to bring them in before the rain', 'ok the rolls in the oven ping me in eight minutes',
    'my coat and scarf remind me to take them tomorrow', 'we have visitors at six remind me at five to bring the chairs in',
    'the tickets in my bag remind me about them tonight',
  ]) {
    assert.ok(Guard.askedForReminder(said), said);
    assert.deepEqual(heard("Sure, I'll remind you.", said, { actions: [remind()] }).reminder, { seconds: 900, text: 'bring the chairs in' }, said);
  }
});

test('a habit after "remind me" keeps it a remark', () => {
  for (const said of [
    'the bells from the church wake me every sunday', 'emails from the bank ping me constantly',
    'my sister and her dog wake me too early', 'until exams remind me i get nothing done',
    'reminders on my phone nudge me all the time', 'notifications from the app remind me to stretch every hour',
  ]) {
    assert.ok(!Guard.askedForReminder(said), said);
    assert.equal(heard("Okay, I'll remind you.", said, { actions: [remind()] }).reminder, null, said);
  }
});
