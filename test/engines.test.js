// Voice engines (S13): selection, fallback to the system voice, cancellation, splitting.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/core/engines.js');

function harness({ synth } = {}) {
  const said = [];   // [engine, text]
  const errors = [];
  const system = { speak: async (text, cfg, signal, hooks) => { if (hooks.onstart) hooks.onstart(); said.push(['system', text]); } };
  const neural = { synth: synth || (async (text) => ({ text })) };
  const play = async (audio, signal, hooks) => { if (signal.aborted) return; if (hooks.onstart) hooks.onstart(); said.push(['neural', audio.text]); };
  const speaker = E.create({ engines: { system, kokoro: neural }, play, onError: (engine, e) => { errors.push([engine, e.message]); return 'Using my own voice.'; } });
  return { speaker, said, errors };
}

test('splitSentences(): sentences, long ones at commas, then at spaces', () => {
  assert.deepEqual(E.splitSentences('Hello there! How are you? Fine.'), ['Hello there!', 'How are you?', 'Fine.']);
  assert.deepEqual(E.splitSentences('  '), []);
  assert.deepEqual(E.splitSentences('No full stop at the end'), ['No full stop at the end']);
  assert.deepEqual(E.splitSentences('"Quoted." Next one.'), ['"Quoted."', 'Next one.']);
  const long = Array.from({ length: 30 }, (_, i) => `part ${i}`).join(', ') + '.';
  const parts = E.splitSentences(long, 60);
  assert.ok(parts.length > 1 && parts.every((p) => p.length <= 60), JSON.stringify(parts));
  assert.equal(parts.join(' '), long);
  const words = 'word '.repeat(80).trim();
  assert.ok(E.splitSentences(words, 50).every((p) => p.length <= 50));
  assert.deepEqual(E.splitSentences('... !'), []); // nothing to say
});

test('the system engine speaks the whole reply itself', async () => {
  const h = harness();
  await h.speaker.speak('One. Two.', { engine: 'system' }, new AbortController().signal);
  assert.deepEqual(h.said, [['system', 'One. Two.']]);
});

test('an unknown engine falls back to the system voice', async () => {
  const h = harness();
  await h.speaker.speak('Hi.', { engine: 'piper' }, new AbortController().signal);
  assert.deepEqual(h.said, [['system', 'Hi.']]);
});

test('a neural engine plays sentence by sentence; onstart fires once', async () => {
  const h = harness();
  let starts = 0;
  await h.speaker.speak('One. Two. Three.', { engine: 'kokoro' }, new AbortController().signal, { onstart: () => starts++ });
  assert.deepEqual(h.said, [['neural', 'One.'], ['neural', 'Two.'], ['neural', 'Three.']]);
  assert.equal(starts, 1);
});

test('the next sentence is made while the current one plays', async () => {
  const started = [];
  const h = harness({ synth: async (text) => { started.push(text); return { text }; } });
  const signal = new AbortController().signal;
  const p = h.speaker.speak('One. Two.', { engine: 'kokoro' }, signal);
  assert.deepEqual(started, ['One.', 'Two.']); // both asked for before anything played
  await p;
});

test('a failing sentence falls back to the system voice, with one note per run of failures', async () => {
  const h = harness({ synth: async (text) => { if (text !== 'Two.') throw new Error('offline'); return { text }; } });
  await h.speaker.speak('One. Two. Three. Four.', { engine: 'kokoro' }, new AbortController().signal);
  assert.deepEqual(h.said, [['system', 'Using my own voice.'], ['system', 'One.'], ['neural', 'Two.'], ['system', 'Using my own voice.'], ['system', 'Three.'], ['system', 'Four.']]);
  assert.equal(h.errors.length, 3);
  assert.deepEqual(h.errors[0], ['kokoro', 'offline']);
});

test('aborting stops at once: a slow sentence that arrives late never plays', async () => {
  let release;
  const slow = new Promise((r) => { release = r; });
  const h = harness({ synth: async (text) => { if (text === 'One.') { await slow; } return { text }; } });
  const ctl = new AbortController();
  const p = h.speaker.speak('One. Two.', { engine: 'kokoro' }, ctl.signal);
  ctl.abort();
  release();
  await p;
  assert.deepEqual(h.said, []);
});

test('aborting mid-reply: later sentences never play', async () => {
  const ctl = new AbortController();
  const said = [];
  const speaker = E.create({
    engines: { system: { speak: async () => {} }, kokoro: { synth: async (text) => ({ text }) } },
    play: async (audio) => { said.push(audio.text); if (audio.text === 'One.') ctl.abort(); },
  });
  await speaker.speak('One. Two. Three.', { engine: 'kokoro' }, ctl.signal);
  assert.deepEqual(said, ['One.']);
});

test('N2: onvoice is the reply itself starting, not the apology; onstart is either', async () => {
  for (const [engine, synth, want] of [
    ['system', undefined, ['start', 'voice', 'One. Two.']],
    ['kokoro', undefined, ['start', 'voice', 'One.', 'Two.']],
    ['kokoro', async () => { throw new Error('offline'); }, ['start', 'Using my own voice.', 'voice', 'One.', 'Two.']],
  ]) {
    const log = [];
    const say = async (text, hooks) => { if (hooks.onstart) hooks.onstart(); log.push(text); };
    const speaker = E.create({
      engines: { system: { speak: (t, c, s, hooks) => say(t, hooks) }, kokoro: { synth: synth || (async (t) => t) } },
      play: (audio, s, hooks) => say(audio, hooks),
      onError: () => 'Using my own voice.',
    });
    await speaker.speak('One. Two.', { engine }, new AbortController().signal, { onstart: () => log.push('start'), onvoice: () => log.push('voice') });
    assert.deepEqual(log, want);
  }
});
