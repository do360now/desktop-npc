const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../src/core/voices.js');

const voice = (name, lang, isDefault = false) => ({ voiceURI: `uri:${name}`, name, lang, default: isDefault });
const ZIRA = voice('Microsoft Zira - English (United States)', 'en-US', true);
const MARK = voice('Microsoft Mark - English (United States)', 'en-US');
const DAVID = voice('Microsoft David - English (United States)', 'en-US');
const HAZEL = voice('Microsoft Hazel - English (United Kingdom)', 'en-GB');
const HELENA = voice('Microsoft Helena - Spanish (Spain)', 'es-ES');
const SABINA = voice('Microsoft Sabina - Spanish (Mexico)', 'es-MX');
const HEDDA = voice('Microsoft Hedda - German (Germany)', 'de-DE', true);

test('normalize() keeps known fields and clamps numbers', () => {
  assert.deepEqual(V.normalize(undefined), { ...V.DEFAULTS, api: { ...V.DEFAULTS.api } });
  assert.deepEqual(V.normalize({ voiceURI: 'x', lang: 'es-ES', rate: 9, pitch: 0.1, volume: -1, evil: 1 }),
    { voiceURI: 'x', lang: 'es-ES', listenLang: '', rate: 1.4, pitch: 0.6, volume: 0, robot: 0.3, sfx: false, sfxVolume: 0.5, engine: 'system', kokoroVoice: 'am_michael', api: { baseUrl: '', model: '', voice: '' } });
  assert.equal(V.normalize({ rate: 'fast' }).rate, 1.0);
  assert.equal(V.normalize({ lang: 'not a tag!' }).lang, '');
});

test('the defaults are pitch 1.0 and rate 1.0', () => {
  assert.equal(V.DEFAULTS.pitch, 1.0);
  assert.equal(V.DEFAULTS.rate, 1.0);
});

test('a saved voice wins when it is still installed', () => {
  assert.equal(V.pickVoice([ZIRA, MARK, HELENA], { voiceURI: HELENA.voiceURI }, 'en-US'), HELENA);
});

test('a saved voice that no longer exists falls back to the automatic pick', () => {
  assert.equal(V.pickVoice([ZIRA, HELENA], { voiceURI: 'uri:gone', lang: 'es-ES' }, 'en-US'), HELENA);
});

test('the language picks a matching voice, the system default first', () => {
  assert.equal(V.pickVoice([ZIRA, HELENA, HEDDA], { lang: 'de-DE' }, 'en-US'), HEDDA);
  // no default among the matches: the exact region first
  assert.equal(V.pickVoice([ZIRA, HELENA, SABINA], { lang: 'es-MX' }, 'en-US'), SABINA);
  assert.equal(V.pickVoice([ZIRA, HELENA, SABINA], { lang: 'es' }, 'en-US'), HELENA);
});

test('no language set: the system language decides', () => {
  assert.equal(V.pickVoice([ZIRA, HELENA, HEDDA], {}, 'de-AT'), HEDDA);
  assert.equal(V.pickVoice([HAZEL, HELENA], {}, 'es-ES'), HELENA);
});

test('English prefers the favourite voice, then the system default', () => {
  assert.equal(V.pickVoice([ZIRA, DAVID, MARK], {}, 'en-US'), MARK);
  assert.equal(V.pickVoice([ZIRA, DAVID], {}, 'en-US'), ZIRA);
});

test('nothing in the language: an English voice, male-sounding first', () => {
  assert.equal(V.pickVoice([ZIRA, DAVID, HELENA], { lang: 'fr-FR' }, 'en-US'), DAVID);
  assert.equal(V.pickVoice([HAZEL, HELENA], { lang: 'fr-FR' }, 'en-US'), HAZEL);
  assert.equal(V.pickVoice([HELENA, HEDDA], { lang: 'fr-FR' }, 'en-US'), HEDDA); // no English: the default
});

test('no voices at all: null', () => {
  assert.equal(V.pickVoice([], {}, 'en-US'), null);
  assert.equal(V.pickVoice(undefined, {}, 'en-US'), null);
});

test('languageLine() asks for non-English languages only', () => {
  assert.equal(V.languageLine(''), '');
  assert.equal(V.languageLine('en-GB'), '');
  assert.equal(V.languageLine('es-MX'), 'Speak to the user in Spanish.');
  assert.equal(V.languageLine('de'), 'Speak to the user in German.');
});

test('languagesOf() lists each language once, by name', () => {
  const langs = V.languagesOf([ZIRA, MARK, HAZEL, HELENA, HEDDA]);
  assert.deepEqual(langs.map((l) => l.tag), ['en-GB', 'en-US', 'de-DE', 'es-ES'].sort((a, b) => V.languageName(a).localeCompare(V.languageName(b))));
  assert.equal(langs.find((l) => l.tag === 'es-ES').name, 'Spanish (Spain)');
});

test('sampleFor() has a sentence per shipped language and falls back to English', () => {
  assert.equal(V.sampleFor('nl-NL'), V.SAMPLES.nl);
  assert.equal(V.sampleFor('pt-BR'), V.SAMPLES.pt);
  assert.equal(V.sampleFor('ja-JP'), V.SAMPLES.en);
  assert.equal(V.sampleFor(''), V.SAMPLES.en);
});

test('normalize() keeps the engine settings (S13)', () => {
  const c = V.normalize({ engine: 'kokoro', kokoroVoice: 'af_heart', api: { baseUrl: ' http://localhost:8880/v1/ ', model: 'kokoro', voice: 'am_adam' } });
  assert.equal(c.engine, 'kokoro');
  assert.equal(c.kokoroVoice, 'af_heart');
  assert.deepEqual(c.api, { baseUrl: 'http://localhost:8880/v1', model: 'kokoro', voice: 'am_adam' });
  assert.equal(V.normalize({ engine: 'piper' }).engine, 'system');
  assert.equal(V.normalize({ kokoroVoice: '../../x' }).kokoroVoice, 'am_michael');
  assert.equal(V.normalize({ api: { baseUrl: 'file:///etc/passwd' } }).api.baseUrl, '');
});

test('listening language (S15): override, then the voice language, then the system', () => {
  assert.equal(V.listenLanguage({}, 'nl-NL'), 'nl-NL');
  assert.equal(V.listenLanguage({ lang: 'de-DE' }, 'nl-NL'), 'de-DE');
  assert.equal(V.listenLanguage({ lang: 'de-DE', listenLang: 'fr-FR' }, 'nl-NL'), 'fr-FR');
  assert.equal(V.listenLanguage({}, 'en_GB'), 'en-GB');
  assert.equal(V.listenLanguage({}, ''), 'en-US');
  // never anything that could break out of the recogniser script
  assert.equal(V.listenLanguage({ listenLang: "en'; rm -rf" }, "x'y"), 'en-US');
  assert.equal(V.normalize({ listenLang: 'es-ES' }).listenLang, 'es-ES');
});
