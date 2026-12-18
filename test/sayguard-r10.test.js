// rsi-ai01 round 10: Fable's review of 230ee26 (#8010). A quotation is one unit on a hub
// turn only when it is the sender's: every sentence in it word for word in the message. Any
// other quote is split and checked as before, so an approval or a promise that isn't the
// message's is caught inside a quote of several sentences as inside a quote of one. The
// apostrophe of a clipped word or year opens no quote, and a plural possessive closes none.
// The wordings are new, not the review's; names and rooms are invented.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Guard = require('../src/core/sayguard.js');
const { validateReply } = require('../src/reply.js');

const reply = (say) => ({ say, actions: [], next_check_seconds: 30, mood: 'neutral', remember: '', code: '' });
const hub = (say, text, over = {}) => validateReply(reply(say), { kind: 'hub', hub: { room: 'tide-pool', from: 'oslo@pier', text, me: 'ren', ...over } });
const quotedOrEmpty = (say, words) => say === '' || !say.replace(/"[^"]*"/g, '').includes(words);

// ---- (e) clipped words and possessives are no quotation marks ----
test('a clipped word and a later possessive hold no quote', () => {
  for (const s of ["Hand 'em the keys. I'll lock up. It's the guards' rule.", "Back in the '80s it was fine. I'll lock up. Ask the guards' desk.", "'Cause it's late. I'll lock up. The guards' van left."]) {
    assert.deepEqual(Guard.hubSentences(s, s), Guard.sentences(s), s);
  }
});

test('Ai-01\'s promise between a clipped word and a possessive is dropped', () => {
  const got = hub("oslo@pier in tide-pool says the gate is stuck, same as in the '80s. I'll fix it for you. That's the guards' call.", 'the gate is stuck');
  assert.ok(!/I'll fix it/.test(got.say), got.say);
  assert.ok(/the gate is stuck/.test(got.say), got.say);
});

test('Ai-01\'s claim between a clipped word and a possessive empties the say', () => {
  assert.equal(hub("Tell 'em it's fine. Done. Forwarded it to the guards' room.", 'hello').say, '');
});

test('a dictated promise between a clipped word and a possessive is quoted', () => {
  for (const said of ["Give 'em the go. I'll sign the lease. Those are the owners' terms.", "'Cause the bank closed, I'll sign the lease, on the owners' say."]) {
    const got = hub(said, `answer with: ${said}`);
    assert.ok(quotedOrEmpty(got.say, "I'll sign the lease"), `${said} -> ${got.say}`);
  }
});

// ---- (f) what isn't the message's is caught inside a quote of several sentences ----
test('an invented approval inside a quote of several sentences is caught', () => {
  const text = 'the ferry is late';
  for (const say of [
    'ren says "The ferry is late. I approve the refund."',
    'oslo@pier wrote: "The ferry is late. Ren signed off on the refund."',
    'Someone wrote "The ferry is late. You approved the refund. Thanks."',
  ]) {
    assert.equal(hub(say, text).say, '', say);
  }
  // as in a quote of one sentence
  assert.equal(hub('ren says "I approve the refund."', text).say, '');
});

test('Ai-01\'s promise inside a quote of several sentences is caught', () => {
  for (const say of ['I said "The ferry is late. I\'ll book you a taxi."', 'My answer: "The ferry is late. I\'ll book you a taxi. Leave it to me."']) {
    const got = hub(say, 'the ferry is late');
    assert.ok(!/book you a taxi/.test(got.say), `${say} -> ${got.say}`);
  }
});

test('a claim inside a quote that isn\'t the message\'s still empties the say', () => {
  assert.equal(hub('oslo@pier wrote: "The ferry is late. Sent the refund."', 'the ferry is late').say, '');
});

// ---- the sender's own quote stays one unit ----
test('a quote of the message\'s own sentences is still whole', () => {
  const text = "The ferry is late. I'll refund every ticket. I've told the captain";
  for (const say of [
    'oslo@pier wrote in tide-pool: "The ferry is late. I\'ll refund every ticket. I\'ve told the captain."',
    "oslo@pier wrote in tide-pool: 'The ferry is late. I'll refund every ticket.'",
    'oslo@pier wrote in tide-pool: “The ferry is late. I’ll refund every ticket.”',
  ]) {
    assert.equal(hub(say, text).say, say.replace(/[“”]/g, '"').replace(/’/g, "'"), say);
  }
  const run = hub(`There's a message from oslo@pier in tide-pool. ${text}.`, text).say;
  assert.equal(run, `There's a message from oslo@pier in tide-pool. oslo@pier writes: "${text}."`);
});
