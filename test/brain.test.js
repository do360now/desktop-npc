// brain.think() against a stubbed fetch: no network, no model.
const test = require('node:test');
const assert = require('node:assert/strict');
const brain = require('../src/brain.js');

const rt = { id: 'local', kind: 'compat', baseUrl: 'http://stub/v1', model: 'm' };
const body = { x: 0.5, depth: 0 };
const typed = (text) => ({ kind: 'typed', text });
const realFetch = globalThis.fetch;

// Answers each call with the next canned response; records every request body.
function stubFetch(...responses) {
  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ url, body: JSON.parse(init.body) });
    const next = responses.shift();
    if (next.status && next.status !== 200) return new Response(next.text || 'bad request', { status: next.status });
    return new Response(JSON.stringify({ choices: [{ message: { content: next.content } }] }), { status: 200 });
  };
  return requests;
}
const reply = (obj) => ({ content: JSON.stringify(obj) });

test.beforeEach((t) => {
  brain.forget();
  t.mock.method(console, 'warn', () => {});
});
test.afterEach(() => {
  globalThis.fetch = realFetch;
});

test('returns the validated reply', async () => {
  stubFetch(reply({ say: '  Hello!  ', actions: [{ type: 'move', x: 2, depth: 0 }, { type: 'dance' }], next_check_seconds: 5 }));
  const got = await brain.think(typed('hi'), body, rt);
  assert.deepEqual(got, { ok: true, say: 'Hello!', actions: [{ type: 'move', x: 1, depth: 0 }], next: 15 });
});

test('a tick cannot dismiss the robot, and fixes are logged', async () => {
  stubFetch(reply({ say: '', actions: [{ type: 'leave' }], next_check_seconds: 60 }));
  const got = await brain.think({ kind: 'tick', text: '60' }, body, rt);
  assert.deepEqual(got, { ok: true, say: '', actions: [], next: 60 });
  assert.deepEqual(console.warn.mock.calls[0].arguments, ['[reply]', 'dropped unsolicited leave']);
});

test('history gets exactly one exchange, holding the validated reply', async () => {
  const requests = stubFetch(
    reply({ say: 'Hello!', actions: [{ type: 'move', x: -1, depth: 0 }], next_check_seconds: 999 }),
    reply({ say: 'Again!', actions: [], next_check_seconds: 30 }),
  );
  await brain.think(typed('hi'), body, rt);
  await brain.think(typed('again'), body, rt);
  const messages = requests[1].body.messages;
  assert.equal(messages.length, 4); // system, one past exchange, the new user turn
  assert.equal(messages[0].role, 'system');
  assert.equal(messages[1].role, 'user');
  assert.match(messages[1].content, /hi/);
  assert.equal(messages[2].role, 'assistant');
  assert.deepEqual(JSON.parse(messages[2].content),
    { say: 'Hello!', actions: [{ type: 'move', x: 0, depth: 0 }], next_check_seconds: 180 });
  assert.equal(messages[3].role, 'user');
});

test('remember: false neither reads nor changes existing history', async () => {
  const requests = stubFetch(
    reply({ say: 'First!', actions: [], next_check_seconds: 30 }),
    reply({ say: 'Hello!', actions: [], next_check_seconds: 30 }),
    reply({ say: 'Again!', actions: [], next_check_seconds: 30 }),
  );
  await brain.think(typed('first'), body, rt);
  await brain.think(typed('hi'), body, rt, false);
  await brain.think(typed('again'), body, rt);
  assert.equal(requests[1].body.messages.length, 2); // system and the test turn only
  const past = requests[2].body.messages.slice(1, -1);
  assert.equal(past.length, 2);
  assert.deepEqual(past[0], requests[0].body.messages.at(-1));
  assert.equal(JSON.parse(past[1].content).say, 'First!');
});

test('a rejected reply fails and is not remembered', async () => {
  const requests = stubFetch({ content: 'I cannot do that.' }, reply({ say: 'Ok', actions: [], next_check_seconds: 30 }));
  const got = await brain.think(typed('hi'), body, rt);
  assert.equal(got.ok, false);
  assert.deepEqual(got.actions, []);
  await brain.think(typed('again'), body, rt);
  assert.equal(requests[1].body.messages.length, 2);
});

test('a 400 retries with the next response_format', async () => {
  const requests = stubFetch({ status: 400 }, reply({ say: 'Hello!', actions: [], next_check_seconds: 30 }));
  const got = await brain.think(typed('hi'), body, rt);
  assert.equal(got.ok, true);
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[0].body.messages, requests[1].body.messages);
  assert.equal(requests[0].body.response_format.type, 'json_schema');
  assert.equal(requests[1].body.response_format.type, 'json_object');
});

test('after 400 then 422 it asks with no response_format', async () => {
  const requests = stubFetch({ status: 400 }, { status: 422 }, reply({ say: 'Hello!', actions: [], next_check_seconds: 30 }));
  const got = await brain.think(typed('hi'), body, rt);
  assert.equal(got.ok, true);
  assert.equal(requests.length, 3);
  assert.equal('response_format' in requests[2].body, false);
});

// A fetch that waits until released, and rejects like real fetch when its signal aborts.
function slowFetch() {
  const calls = [];
  globalThis.fetch = (url, init) => new Promise((resolve, reject) => {
    const call = {
      body: JSON.parse(init.body),
      answer: (obj) => resolve(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(obj) } }] }), { status: 200 })),
    };
    init.signal?.addEventListener('abort', () => reject(init.signal.reason));
    calls.push(call);
  });
  return calls;
}
const settle = () => new Promise((r) => setTimeout(r, 0));

test('forget() while a reply is pending: the reply is stale and history stays empty', async () => {
  const calls = slowFetch();
  const pending = brain.think(typed('hi'), body, rt);
  await settle();
  brain.forget();
  calls[0].answer({ say: 'Hello!', actions: [{ type: 'wave', x: 0, depth: 0 }], next_check_seconds: 30 });
  const got = await pending;
  assert.deepEqual(got, { ok: false, say: '', actions: [], next: 0, stale: true });
  const requests = stubFetch(reply({ say: 'Ok', actions: [], next_check_seconds: 30 }));
  await brain.think(typed('again'), body, rt);
  assert.equal(requests[0].body.messages.length, 2, 'nothing from before the reset');
});

test('a Test exchange (remember: false) is not fenced by forget()', async () => {
  const calls = slowFetch();
  const pending = brain.think(typed('hi'), body, rt, false);
  await settle();
  brain.forget();
  calls[0].answer({ say: 'Hello!', actions: [], next_check_seconds: 30 });
  assert.equal((await pending).ok, true);
});

test('aborting a request gives aborted, says nothing and keeps nothing', async () => {
  slowFetch();
  // an abort is not an error: console.error stays quiet
  const realError = console.error;
  let logged = 0;
  console.error = () => { logged++; };
  try {
    const controller = new AbortController();
    const pending = brain.think(typed('hi'), body, rt, true, controller.signal);
    await settle();
    controller.abort();
    assert.deepEqual(await pending, { ok: false, say: '', actions: [], next: 0, aborted: true });
    assert.equal(logged, 0);
  } finally {
    console.error = realError;
  }
  const requests = stubFetch(reply({ say: 'Ok', actions: [], next_check_seconds: 30 }));
  await brain.think(typed('again'), body, rt);
  assert.equal(requests[0].body.messages.length, 2);
});

test('an abort that lands after the answer still wins: nothing kept', async () => {
  const calls = slowFetch();
  const controller = new AbortController();
  const pending = brain.think(typed('hi'), body, rt, true, controller.signal);
  await settle();
  calls[0].answer({ say: 'Hello!', actions: [], next_check_seconds: 30 });
  controller.abort(); // before think() has read the body
  assert.equal((await pending).aborted, true);
  const requests = stubFetch(reply({ say: 'Ok', actions: [], next_check_seconds: 30 }));
  await brain.think(typed('again'), body, rt);
  assert.equal(requests[0].body.messages.length, 2);
});

test('a brain switch mid-request (forget, then another brain answers) keeps only the new exchange', async () => {
  const calls = slowFetch();
  const old = brain.think(typed('old'), body, rt);
  await settle();
  brain.forget(); // useBrain()
  const fresh = brain.think(typed('new'), body, { ...rt, baseUrl: 'http://other/v1' });
  await settle();
  calls[1].answer({ say: 'New mind.', actions: [], next_check_seconds: 30 });
  calls[0].answer({ say: 'Old mind.', actions: [], next_check_seconds: 30 });
  assert.equal((await fresh).ok, true);
  assert.equal((await old).stale, true);
  const requests = stubFetch(reply({ say: 'Ok', actions: [], next_check_seconds: 30 }));
  await brain.think(typed('again'), body, rt);
  const past = requests[0].body.messages.slice(1, -1);
  assert.equal(past.length, 2);
  assert.match(past[0].content, /new/);
});
