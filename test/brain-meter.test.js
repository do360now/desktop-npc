// N3: what brain.js counts about one call: format attempts, the last format asked for, how the
// model said it ended, and how many parts of the reply were repaired. Stubbed fetch, no network.
const test = require('node:test');
const assert = require('node:assert/strict');
const brain = require('../src/brain.js');
const Activity = require('../src/core/activity.js');
const { isRepair } = require('../src/reply.js');

const compat = { id: 'local', kind: 'compat', baseUrl: 'http://stub/v1', model: 'm' };
const ollama = (model) => ({ id: 'ollama', kind: 'ollama', baseUrl: 'http://stub', model });
const body = { x: 0.5, depth: 0 };
const SECRET = 'my secret plans';
const typed = { kind: 'typed', text: SECRET };
const GOOD = JSON.stringify({ say: 'Hello!', actions: [], next_check_seconds: 30, mood: 'neutral' });
const MOVES = '{"say":"Cut off here","actions":[{"type":"move","x":1,"depth":0}';
const realFetch = globalThis.fetch;

test.beforeEach((t) => {
  brain.forget();
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'error', () => {});
});
test.afterEach(() => { globalThis.fetch = realFetch; });

const ok = (content, finish) => () => new Response(JSON.stringify({ choices: [{ message: { content }, ...(finish === undefined ? {} : { finish_reason: finish }) }] }));
const no = (status, text = 'no') => () => new Response(text, { status });
const local = (content, done) => () => new Response(JSON.stringify({ message: { content }, ...(done === undefined ? {} : { done_reason: done }) }));
const can = (...capabilities) => () => new Response(JSON.stringify({ capabilities }));

function stub(...answers) {
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push({ url, body: init.body, headers: init.headers });
    return answers.shift()(init);
  };
  return sent;
}

// The same call with and without a meter: the same requests and the same result.
async function both(rt, answers) {
  const runs = [];
  for (const meter of [null, Activity.newMeter()]) {
    brain.forget();
    const sent = stub(...answers);
    const result = await brain.think(typed, body, rt, true, undefined, meter);
    // the note in front of a message has the time in it: compare everything else
    runs.push({ sent: sent.map((s) => ({ ...s, body: s.body.replace(/\d{1,2}:\d{2}/g, 'T') })), result, meter, kept: brain.conversation().map((e) => ({ ...e, at: 0 })) });
  }
  const [off, on] = runs;
  assert.deepEqual(on.sent, off.sent);
  assert.deepEqual(on.result, off.result);
  assert.deepEqual(on.kept, off.kept);
  return on;
}

test('compat: the first format works', async () => {
  const { meter, sent } = await both(compat, [ok(GOOD, 'stop')]);
  assert.deepEqual(meter, { attempts: 1, mode: 'schema', finish: 'stop', repairs: 0 });
  assert.equal(sent.length, 1);
});

test('compat: 400, 422, then an answer without a format', async () => {
  const { meter, sent, result } = await both(compat, [no(400), no(422), ok(GOOD, 'stop')]);
  assert.equal(result.ok, true);
  assert.deepEqual(meter, { attempts: 3, mode: 'free', finish: 'stop', repairs: 0 });
  assert.deepEqual(sent.map((s) => JSON.parse(s.body).response_format?.type), ['json_schema', 'json_object', undefined]);
});

test('compat: a 400 for another reason (too long) is tried three times as before, and nothing is remembered about the server', async () => {
  const { meter, result } = await both(compat, [no(400, 'context length'), no(400), no(400)]);
  assert.equal(result.ok, false);
  assert.deepEqual(meter, { attempts: 3, mode: 'free', finish: null, repairs: null });
  const next = await both(compat, [ok(GOOD)]);
  assert.equal(next.meter.mode, 'schema');
  assert.equal(next.meter.finish, null, 'the server did not say');
});

test('compat: a rate limit is not asked again', async () => {
  const { meter, sent, result } = await both(compat, [no(429)]);
  assert.equal(result.error.code, 'rate');
  assert.equal(sent.length, 1);
  assert.deepEqual(meter, { attempts: 1, mode: 'schema', finish: null, repairs: null });
});

test('no model chosen: no request, so a real zero', async () => {
  const { meter, sent } = await both({ ...compat, model: '' }, []);
  assert.equal(sent.length, 0);
  assert.deepEqual(meter, { attempts: 0, mode: null, finish: null, repairs: null });
});

test('a reply cut off at the length limit is not acted on', async () => {
  stub(can(), local(GOOD));
  await brain.think(typed, body, ollama('cut')); // its capabilities are asked once
  for (const [rt, answer] of [[compat, ok(MOVES, 'length')], [ollama('cut'), local(MOVES, 'length')]]) {
    const { meter, result, kept } = await both(rt, [answer]);
    assert.equal(result.error.code, 'scrambled');
    assert.deepEqual(result.actions, []);
    assert.deepEqual(kept, []);
    assert.deepEqual(meter, { attempts: 1, mode: 'schema', finish: 'length', repairs: null });
  }
});

test('repairs are counted', async () => {
  const { meter, result } = await both(compat, [ok(JSON.stringify({ say: 'Hi', actions: [{ type: 'dance' }], next_check_seconds: 30, mood: 'neutral' }), 'stop')]);
  assert.equal(result.ok, true);
  assert.equal(meter.repairs, 1);
});

test('what a rule of Ai-01 changed in a well-formed reply is not a repair', async () => {
  const wants = (more) => ok(JSON.stringify({ say: 'Hi', actions: [], next_check_seconds: 30, mood: 'neutral', ...more }), 'stop');
  const leave = { type: 'leave', x: 0, depth: 0, seconds: 0, text: '', room: '' };
  const run = async (more) => {
    brain.forget();
    stub(wants(more));
    const meter = Activity.newMeter();
    const result = await brain.think({ kind: 'tick', text: '30' }, { ...body, inCall: true }, compat, true, undefined, meter);
    return { meter, result };
  };
  const ruled = await run({ actions: [leave] }); // silent in a call, and never leaves unasked
  assert.equal(ruled.result.say, '');
  assert.deepEqual(ruled.result.actions, []);
  assert.equal(ruled.meter.repairs, 0);
  assert.equal((await run({ actions: [leave], mood: 'grumpy' })).meter.repairs, 1, 'only the mood');
});

test('every fix in reply.js is either a repair of the form or a rule', () => {
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/reply.js'), 'utf8');
  const all = new Set([...source.matchAll(/fixes\.add\((['`])(.+?)\1\)/g)].map((m) => m[2]));
  assert.equal(source.match(/fixes\.add\(/g).length, [...source.matchAll(/fixes\.add\((['`])(.+?)\1\)/g)].length);
  const rules = ['dropped code', 'dropped ${a.type} on hub', 'moved hub walk to the front', 'dropped move to the front in a call',
    'dropped unsolicited leave', 'dropped unsolicited remind', 'dropped unrequested remind', 'dropped unsolicited post',
    'dropped post to an unwatched room', 'dropped remind that say only offers', 'dropped remember', 'silent in a call',
    'quoted the message in hub report', 'dropped claim on hub', 'replaced open claim', 'replaced list claim', 'replaced front claim',
    'dropped remember the user said not to keep', 'dropped request as remember', 'dropped unfounded remember', 'added leave on goodbye',
    'held private ${part}', 'dropped reminder promise', 'dropped secret from speech', 'dropped remember claim', 'dropped click claim',
    'dropped invented approval on hub', 'dropped promise in hub report', 'added hub source'];
  // a new fix has to be put in one of the two lists
  assert.deepEqual([...all].filter((f) => !isRepair(f)).sort(), rules.sort());
  assert.equal([...all].filter(isRepair).length, 23);
});

test('an abort while asking: one attempt, no ending, the same cancelled result', async () => {
  const meter = Activity.newMeter();
  const controller = new AbortController();
  globalThis.fetch = (url, init) => new Promise((_, refuse) => {
    init.signal.addEventListener('abort', () => refuse(init.signal.reason));
    controller.abort();
  });
  assert.deepEqual(await brain.think(typed, body, compat, true, controller.signal, meter), { ok: false, say: '', actions: [], next: 0, aborted: true });
  assert.deepEqual(meter, { attempts: 1, mode: 'schema', finish: null, repairs: null });
});

test('Ollama: one format, and asking what the model can do is not an attempt', async () => {
  brain.forget();
  const meter = Activity.newMeter();
  const sent = stub(can('thinking'), local(GOOD, 'stop'));
  assert.equal((await brain.think(typed, body, ollama('a'), true, undefined, meter)).ok, true);
  assert.deepEqual(sent.map((s) => s.url), ['http://stub/api/show', 'http://stub/api/chat']);
  assert.deepEqual(meter, { attempts: 1, mode: 'schema', finish: 'stop', repairs: 0 });
  const refused = await both(ollama('a'), [no(400)]);
  assert.equal(refused.sent.length, 1, 'Ollama is never asked in another format');
  assert.deepEqual(refused.meter, { attempts: 1, mode: 'schema', finish: null, repairs: null });
  const missing = Activity.newMeter();
  stub(no(404));
  await brain.think(typed, body, ollama('gone'), true, undefined, missing);
  assert.deepEqual(missing, { attempts: 0, mode: null, finish: null, repairs: null });
});

test('ChatGPT: a refused schema is a second attempt; a renewed sign-in is not', async () => {
  const stream = (e) => () => new Response(`data: ${JSON.stringify(e)}\n\n`);
  const done = stream({ type: 'response.completed', response: { output: [{ type: 'message', content: [{ type: 'output_text', text: GOOD }] }] } });
  const bad = () => new Response(JSON.stringify({ error: {} }), { status: 400 });
  const rt = { id: 'openai', kind: 'chatgpt', model: 'p', token: async () => 't' };
  const a = await both(rt, [bad, done]);
  assert.deepEqual(a.meter, { attempts: 2, mode: 'free', finish: 'stop', repairs: 0 });
  const b = await both(rt, [() => new Response('{}', { status: 401 }), done]);
  assert.equal(b.sent.length, 2);
  assert.deepEqual(b.meter, { attempts: 1, mode: 'schema', finish: 'stop', repairs: 0 });
  const c = await both(rt, [stream({ type: 'response.incomplete', response: { incomplete_details: { reason: 'max_output_tokens' } } })]);
  assert.equal(c.result.error.code, 'scrambled');
  assert.equal(c.meter.finish, 'length');
});

test('Claude: how it ended, also when that is a failure', async () => {
  const says = (stop_reason) => () => new Response(JSON.stringify({ type: 'message', role: 'assistant', content: [{ type: 'text', text: GOOD }], stop_reason, usage: {} }), { headers: { 'content-type': 'application/json' } });
  const rt = { id: 'claude', kind: 'claude', apiKey: 'k' };
  for (const [reason, finish, fine] of [['end_turn', 'stop', true], ['max_tokens', 'length', false], ['refusal', 'refusal', false]]) {
    brain.forget();
    stub(says(reason));
    const meter = Activity.newMeter();
    const r = await brain.think(typed, body, rt, true, undefined, meter);
    assert.equal(r.ok, fine, reason);
    assert.deepEqual(meter, { attempts: 1, mode: 'schema', finish, repairs: fine ? 0 : null });
  }
});

test('whatever a server calls its ending, only a known word is kept, and no text', async () => {
  for (const [word, kept] of [['content_filter', 'filter'], [SECRET, 'other'], ['constructor', 'other'], ['__proto__', 'other'], [{ a: SECRET }, 'other'], [null, null], ['', null]]) {
    const { meter } = await both(compat, [ok(GOOD, word)]);
    assert.equal(meter.finish, kept);
    assert.deepEqual(Object.keys(meter), ['attempts', 'mode', 'finish', 'repairs']);
    assert.ok(!JSON.stringify(meter).includes('secret'));
  }
});
