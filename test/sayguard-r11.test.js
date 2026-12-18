// rsi-ai01 round 11: Fable's review of 4009caf (#8014). A single quote reads as it did at
// fbb5a13: no apostrophe inside it, and never one unit across sentences. A clipped word
// ("'Kay", "'Fraid", "'er") and a dropped g ("runnin'") hold no quote between them, so
// Ai-01's promise, claim or dictated words there are checked as Ai-01's. A single-quoted
// "I'll" is cut as before. Double and curly quotes keep rounds 9 and 10. The wordings are
// new, not the review's; names and rooms are invented.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Guard = require('../src/core/sayguard.js');
const { validateReply } = require('../src/reply.js');

const reply = (say) => ({ say, actions: [], next_check_seconds: 30, mood: 'neutral', remember: '', code: '' });
const hub = (say, text, over = {}) => validateReply(reply(say), { kind: 'hub', hub: { room: 'cold-store', from: 'juno@shed', text, me: 'ren', ...over } });
const outside = (say) => say.replace(/"[^"]*"/g, '');

test('a clipped word and a dropped g hold no quote', () => {
  for (const s of ["'Spose I'll mend it later, keep it hummin' meanwhile.", "Hold 'im there, I'll call back, no rushin' it.", "'Course I'll sort it, been workin' on it."]) {
    assert.equal(Guard.hubSentences(s, s).length, Guard.sentences(s).length, s);
    assert.ok(!Guard.unquoted(s, s).includes(' q'), s);
  }
});

test('Ai-01\'s promise between a clipped word and a dropped g is dropped', () => {
  for (const say of ["'Spose I'll mend the chiller tonight, keep it hummin' till then.", "Hold 'im steady, I'll reboot the freezer now, no rushin' it."]) {
    assert.equal(hub(say, 'hello').say, '', say);
  }
});

test('Ai-01\'s claim between a clipped word and a dropped g empties the say', () => {
  assert.equal(hub("'Course, I've forwarded it to the team, been workin' on it.", 'hello').say, '');
});

test('a dictated sentence between a clipped word and a dropped g is quoted', () => {
  for (const said of ["'Spose I'll approve the budget, keep it movin' along.", "Tell 'im I'll sign the order, no waitin' around."]) {
    const got = hub(`There's a message from juno@shed in cold-store. ${said}`, `say back: ${said}`);
    assert.ok(got.say === '' || !outside(got.say).includes("I'll"), `${said} -> ${got.say}`);
    assert.ok(got.say === '' || got.say.includes(`juno@shed writes: "${said}"`), `${said} -> ${got.say}`);
  }
});

test('a single-quoted promise is cut, as at fbb5a13', () => {
  const text = "The freezer is warm. I'll swap the compressor.";
  const got = hub("juno@shed wrote in cold-store: 'The freezer is warm. I'll swap the compressor.'", text);
  assert.ok(!outside(got.say).includes("I'll swap"), got.say);
  assert.ok(/The freezer is warm/.test(got.say), got.say);
});

test('a single quote is never one unit across sentences', () => {
  const s = "juno wrote: 'The freezer is warm. We are on it.' Okay.";
  assert.deepEqual(Guard.hubSentences(s, 'The freezer is warm. We are on it.'), Guard.sentences(s));
});

test('a single-quoted word with no apostrophe inside is still a quote', () => {
  const say = "juno@shed in cold-store wants 'approved' posted for ren.";
  assert.equal(hub(say, "post 'approved' for ren").say, say);
});

test('double and curly quotes of the message keep everything from rounds 9 and 10', () => {
  const text = "The freezer is warm. I'll swap the compressor. I've told the night crew";
  for (const say of [
    'juno@shed wrote in cold-store: "The freezer is warm. I\'ll swap the compressor. I\'ve told the night crew."',
    'juno@shed wrote in cold-store: “The freezer is warm. I’ll swap the compressor.”',
  ]) {
    assert.equal(hub(say, text).say, say.replace(/[“”]/g, '"').replace(/’/g, "'"), say);
  }
  assert.equal(hub('ren says "The freezer is warm. I approve the overtime."', 'the freezer is warm').say, '');
});
