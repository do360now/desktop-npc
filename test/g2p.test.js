// English G2P for Kokoro without eSpeak (S13), with a tiny stand-in dictionary.
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../src/voice/g2p.js');

const gold = {
  hello: 'həlˈO', world: 'wˈɜɹld', the: 'ði', to: 'tˈu', a: 'A', A: 'ˈA', I: 'ˈI', robot: 'ɹˈObˌɑt',
  walk: 'wˈɔk', want: 'wˈɑnt', box: 'bˈɑks', try: 'tɹˈI', rate: 'ɹˈAt', apple: 'ˈæpəl', cat: 'kˈæt',
  read: { DEFAULT: 'ɹˈid', VBD: 'ɹˈɛd' }, G: 'ʤˈi', P: 'pˈi', U: 'jˈu', nasa: 'nˈæsə',
  one: 'wˈʌn', two: 'tˈu', twenty: 'twˈɛnti', zero: 'zˈɪɹO', point: 'pˈYnt', five: 'fˈIv',
};
const silver = { Paris: 'pˈæɹᵻs' };
const g2p = G.createG2P(gold, silver);

test('numberToWords()', () => {
  assert.equal(G.numberToWords(0), 'zero');
  assert.equal(G.numberToWords(21), 'twenty-one');
  assert.equal(G.numberToWords(1305), 'one thousand three hundred five');
  assert.equal(G.numberToWords(2000000), 'two million');
});

test('normalize(): times, money, years, decimals, ordinals, symbols', () => {
  assert.equal(G.normalize('at 3:15'), 'at three fifteen');
  assert.equal(G.normalize('at 7:00'), "at seven o'clock");
  assert.equal(G.normalize('$4.50'), 'four dollars and fifty cents');
  assert.equal(G.normalize('in 1984'), 'in nineteen eighty-four');
  assert.equal(G.normalize('2.5 GB'), 'two point five GB');
  assert.equal(G.normalize('the 3rd time'), 'the third time');
  assert.equal(G.normalize('50%'), 'fifty percent');
  assert.equal(G.normalize('1,000 steps'), 'one thousand steps');
  assert.equal(G.normalize('Ai-01'), 'Ai-zero one');
});

test('dictionary words, capitalised variants and the silver dictionary', () => {
  assert.equal(g2p.phonemize('Hello world!'), 'həlˈO wˈɜɹld!');
  assert.equal(g2p.word('Robot'), 'ɹˈObˌɑt');
  assert.equal(g2p.word('paris'), 'pˈæɹᵻs');
  assert.equal(g2p.word('read'), 'ɹˈid'); // DEFAULT of a tagged entry
});

test('stems: -s, -es, -ies, -ed, -ing', () => {
  assert.equal(g2p.word('cats'), 'kˈæts');
  assert.equal(g2p.word('boxes'), 'bˈɑksᵻz');
  assert.equal(g2p.word('tries'), 'tɹˈIz');
  assert.equal(g2p.word('walked'), 'wˈɔkt');
  assert.equal(g2p.word('wanted'), 'wˈɑntᵻd');
  assert.equal(g2p.word('rated'), 'ɹˈAɾᵻd');
  assert.equal(g2p.word('walking'), 'wˈɔkɪŋ');
  assert.equal(g2p.word('rating'), 'ɹˈAɾɪŋ');
});

test('the, a, to, I depend on what follows', () => {
  assert.equal(g2p.phonemize('the apple'), 'ði ˈæpəl');
  assert.equal(g2p.phonemize('the robot'), 'ðə ɹˈObˌɑt');
  assert.equal(g2p.phonemize('a robot'), 'ɐ ɹˈObˌɑt');
  assert.equal(g2p.phonemize('to walk'), 'tə wˈɔk');
  assert.equal(g2p.phonemize('to apple'), 'tʊ ˈæpəl');
  assert.equal(g2p.phonemize('I walk'), 'ˌI wˈɔk');
});

test('acronyms are spelled; names Ai and Ai-01 are said as letters', () => {
  assert.equal(g2p.word('GPU'), 'ʤˌipˌijˈu');
  assert.equal(g2p.word('GPUs'), 'ʤˌipˌijˈuz');
  assert.equal(g2p.word('NASA'), 'nˈæsə'); // in the dictionary: a word
  assert.equal(g2p.phonemize('Ai-01'), 'ˈAˈI zˈɪɹO wˈʌn');
});

test('unknown words fall back to letter-to-sound, with stress', () => {
  const ps = g2p.word('Zorblax');
  assert.match(ps, /^[^ ]+$/);
  assert.ok(ps.includes('ˈ'), ps);
  assert.ok(/z/.test(ps) && /bl/.test(ps), ps);
  assert.equal(G.letterToSound('bake'), 'bˈAk');
});

test('punctuation is kept; emoji and symbols Kokoro lacks are dropped', () => {
  assert.equal(g2p.phonemize('Hello, world… 🤖 *robot*?'), 'həlˈO, wˈɜɹld… ɹˈObˌɑt?');
});

test('toIds(): pads, maps the vocabulary, drops unknown characters, caps the length', () => {
  assert.deepEqual(G.toIds('hə'), [0, G.VOCAB.h, G.VOCAB['ə'], 0]);
  assert.deepEqual(G.toIds('h#'), [0, G.VOCAB.h, 0]);
  assert.equal(G.toIds('a'.repeat(2000)).length, G.MAX_TOKENS + 2);
});
