// S47: a queued turn waits until the reply before it has been shown and heard. Runs the
// real functions out of src/renderer/npc.js (it has no exports) with the real speech.js,
// on a fake clock with a fake voice.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const NpcSpeech = require('../src/core/speech.js');
const NpcTurns = require('../src/core/turns.js');

const source = fs.readFileSync(path.join(__dirname, '../src/renderer/npc.js'), 'utf8').replace(/\r\n/g, '\n');
const real = (name) => {
  const m = source.match(new RegExp(`^(?:async )?function ${name}\\([\\s\\S]*?^}`, 'm'));
  assert.ok(m, `${name} is in npc.js`);
  return m[0];
};
const state = (source.match(/^let unsaid\b.*$/m) || [''])[0];

// voice: speaks for `talk` ms, its start `lag` ms after being asked. wake: ms to wake the device.
function app({ voice = true, lag = 20, talk = 1000, wake = 5 } = {}) {
  const clock = { now: 0, timers: [] };
  const later = (fn, ms = 0) => { const t = { fn, at: clock.now + ms }; clock.timers.push(t); return t; };
  const flush = () => new Promise((done) => setImmediate(done));
  const sleep = (ms) => new Promise((done) => later(done, ms));
  async function run(ms) {
    const end = clock.now + ms;
    await flush();
    for (;;) {
      const next = clock.timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      clock.timers.splice(clock.timers.indexOf(next), 1);
      clock.now = Math.max(clock.now, next.at);
      next.fn();
      await flush();
    }
    clock.now = end;
  }

  const log = []; // [ms, what, text]
  const note = (what, text) => log.push([clock.now, what, text]);
  let talking = null;
  const bubbleEl = {
    hidden: true, text: '',
    get textContent() { return this.text; },
    set textContent(t) { this.text = t; note('bubble', t); },
  };
  const answers = []; // resolvers of api.chat, in order
  const env = {
    sleep, setTimeout: later, bubbleEl, note,
    codeEl: {}, st: { voice, quiet: false, mode: 'active', x: 0, z: 0, plan: 0 },
    window: { innerWidth: 1000, speechSynthesis: {} },
    turns: NpcTurns.create(),
    isSpeaking: () => Boolean(talking),
    speaker: NpcSpeech.create({
      now: () => clock.now,
      setTimeout: later,
      clearTimeout: (t) => { const i = clock.timers.indexOf(t); if (i >= 0) clock.timers.splice(i, 1); },
      isBusy: () => Boolean(talking),
      cancel: () => { talking = null; },
      wake: () => sleep(wake),
      speak: async (text, hooks) => {
        const me = talking = {};
        await sleep(lag);
        if (talking !== me) return;
        note('voice', text);
        if (hooks.onstart) hooks.onstart();
        await sleep(talk);
        if (talking === me) { talking = null; note('voice end', text); }
      },
    }),
    api: {
      chat: (event) => { note('sent', event.text); return new Promise((done) => answers.push(done)); },
      screenPlace: () => new Promise((done) => { env.placed = done; }),
      clickCancel() {},
      replied: () => note('replied', ''),
    },
  };
  const body = `
    let speech = 0, speechDone = Promise.resolve(), now = 0, overChips = false, generation = 0, codeSpeech = -1, hubEpoch = 0;
    ${state}
    const slog = () => {}, stopMoving = () => {}, cameraFor = () => ({}), clamp = (v) => v, showNote = () => {}, play = () => {}, offer = null;
    const syncBrainState = () => {}, setMood = () => {}, sfx = () => {}, setChips = () => {}, rand = (a) => a;
    const breaker = { report: () => ({ wait: null }) }, NpcChips = { forReply: () => [], forCode: () => [] };
    const NpcPoint = { wantsClick: () => true }; // asked only for a turn with a picture and a spot
    const MARK_SECONDS = 4;
    ${['say', 'hideBubble', 'showThinking', 'quiet', 'ask', 'present', 'pointAt'].map(real).join('\n')}
    return { say, hideBubble, quiet, ask, clear() { turns.clear(); generation++; } };`;
  const fns = new Function(...Object.keys(env), body)(...Object.values(env));
  return Object.assign(env, fns, {
    log, run,
    type(text, more) { const d = env.turns.user({ kind: 'typed', text, ...more }); if (d.start) fns.ask(d.start); return d; },
    answer: (say, more) => answers.shift()({ ok: true, say, actions: [], ...more }),
    at: (what, text) => { const e = log.find((l) => l[1] === what && l[2] === text); return e ? e[0] : null; },
  });
}

// Ask one, then two while one is out; old is still being said when the answer to one comes.
async function askTwice(a, { old = '', answer = {} } = {}) {
  a.type('one', answer.point ? { shot: 1 } : {});
  await a.run(10);
  assert.equal(a.type('two').queued, true);
  if (old) { a.speaker.say(old); await a.run(100); }
  a.answer('First reply.', answer);
  await a.run(0);
}

function shownThenSent(a) {
  const shown = a.at('bubble', 'First reply.');
  assert.notEqual(shown, null, 'the first reply came into the bubble, all of it');
  assert.ok(a.at('sent', 'two') > shown, 'the second message went after it');
}

test('a reply that interrupts an older sentence is shown and heard before the queued message goes', async () => {
  const a = app();
  await askTwice(a, { old: 'An older sentence.' });
  await a.run(5000);
  shownThenSent(a);
  assert.ok(a.at('sent', 'two') >= a.at('voice end', 'First reply.'), 'and heard to its end');
});

test('the same while the sound device wakes, and with a voice that is slow to start', async () => {
  for (const o of [{ wake: 400 }, { wake: 1200 }, { lag: 3000 }]) {
    const a = app(o);
    await askTwice(a);
    await a.run(8000);
    shownThenSent(a);
  }
});

test('with the voice off the reply is typed out first, as before', async () => {
  const a = app({ voice: false });
  await askTwice(a);
  await a.run(3000);
  shownThenSent(a);
  assert.ok(a.at('sent', 'two') - a.at('bubble', 'First reply.') < 100, 'and no longer wait than that');
});

test('a click reply, said once main has answered, is shown before the queued message goes', async () => {
  const a = app();
  await askTwice(a, { old: 'An older sentence.', answer: { point: { x: 0, y: 0 } } });
  await a.run(300);
  assert.equal(a.at('sent', 'two'), null, 'still waiting for main');
  a.placed({ ok: false });
  await a.run(5000);
  shownThenSent(a);
});

test('a click reply that main never answers does not hold the queued message for ever', async () => {
  const a = app();
  await askTwice(a, { answer: { point: { x: 0, y: 0 } } });
  await a.run(31000);
  assert.notEqual(a.at('sent', 'two'), null);
});

test('a click reply with nothing to show does not hold it either', async () => {
  const a = app();
  await askTwice(a, { answer: { point: { x: 0, y: 0 } } });
  a.st.mode = 'leaving';
  a.placed({ ok: false });
  await a.run(200);
  assert.notEqual(a.at('sent', 'two'), null);
});

test('hiding the bubble before the reply starts lets the queued message go at once', async () => {
  const a = app();
  await askTwice(a, { old: 'An older sentence.' });
  a.hideBubble();
  await a.run(200);
  assert.notEqual(a.at('sent', 'two'), null);
  await a.run(3000);
  assert.equal(a.at('voice', 'First reply.'), null, 'and it is not said later');
});

test('a reset before the reply starts: the queued message never goes', async () => {
  const a = app();
  await askTwice(a, { old: 'An older sentence.' });
  a.clear();
  await a.run(5000);
  assert.equal(a.at('sent', 'two'), null);
});

test('main is told a reply is over only when it is, also for a click reply', async () => {
  for (const answer of [{}, { point: { x: 0, y: 0 } }]) {
    const a = app();
    a.type('one', { shot: 1 });
    await a.run(10);
    a.answer('First reply.', answer);
    await a.run(400);
    assert.equal(a.at('replied', ''), null, 'not before it is heard');
    if (answer.point) a.placed({ ok: false });
    await a.run(5000);
    assert.ok(a.at('replied', '') >= a.at('voice end', 'First reply.'));
    assert.equal(a.log.filter((l) => l[1] === 'replied').length, 1);
  }
});

test('quiet() right after say() waits for the end: a goodbye is not cut off by leaving', async () => {
  const a = app();
  a.say('Goodbye!');
  let quietAt = null;
  a.quiet().then(() => { quietAt = a.log.length; });
  await a.run(5000);
  const end = a.log.findIndex((l) => l[1] === 'voice end');
  assert.ok(end >= 0 && quietAt > end);
});
