// E3: brain.draft() against a stubbed fetch: the drafting call sees no address, no memory
// and no history, and leaves the conversation as it was.
const test = require('node:test');
const assert = require('node:assert/strict');
const brain = require('../src/brain.js');

const compat = { id: 'local', kind: 'compat', baseUrl: 'http://stub/v1', model: 'm' };
const ollama = { id: 'ollama', kind: 'ollama', baseUrl: 'http://stub-ollama', model: 'm' };
const realFetch = globalThis.fetch;

function stubFetch(answer) {
  const requests = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    requests.push({ url, body, raw: init.body });
    if (String(url).endsWith('/api/show')) return new Response(JSON.stringify({ capabilities: ['completion'] }), { status: 200 });
    if (String(url).endsWith('/api/chat')) return new Response(JSON.stringify({ message: { content: answer } }), { status: 200 });
    return new Response(JSON.stringify({ choices: [{ message: { content: answer } }] }), { status: 200 });
  };
  return requests;
}
const DRAFT = JSON.stringify({ subject: 'The build is up', body: 'Hi Ann,\n\nThe 0.12 build is up.' });

test.beforeEach(() => brain.forget());
test.afterEach(() => { globalThis.fetch = realFetch; brain.useMemory(null); });

test('E3 draft: a subject and a body, from the brain that is set', async () => {
  for (const rt of [compat, ollama]) {
    stubFetch(DRAFT);
    const r = await brain.draft({ name: 'Ann', what: 'that the 0.12 build is up' }, rt);
    assert.deepEqual({ ...r, usage: undefined }, { ok: true, subject: 'The build is up', body: 'Hi Ann,\n\nThe 0.12 build is up.', usage: undefined }, rt.kind);
  }
});

test('E3 draft: no address, no memory, no history goes to the model', async () => {
  brain.useMemory(() => 'What you remember about the user:\n- The user is secret-note-7.');
  // a normal turn first, so there is history to leak
  stubFetch(JSON.stringify({ say: 'Hello', actions: [], next_check_seconds: 60, mood: 'neutral', remember: '' }));
  await brain.think({ kind: 'typed', text: 'my code word is pineapple-42' }, { x: 0.5, depth: 0 }, compat);
  const requests = stubFetch(DRAFT);
  await brain.draft({ name: 'Ann', what: 'tell ann@example.com and bob@example.org that it is up', edits: ['cc carol@example.com'],
    previous: { subject: 'Hi x@example.com', body: 'reach me at me@example.com' } }, compat);
  assert.equal(requests.length, 1);
  const sent = requests[0].raw;
  assert.ok(!sent.includes('@'), sent);
  assert.ok(!sent.includes('secret-note-7'), 'memory');
  assert.ok(!sent.includes('pineapple-42'), 'history');
  const msgs = requests[0].body.messages;
  assert.equal(msgs.length, 2); // a system prompt of its own and the request
  assert.ok(!/"say"|actions/.test(msgs[0].content), 'not the say/actions format');
  assert.match(msgs[1].content, /Ann/);
});

test('E3 draft: the conversation, its history and its export are unchanged', async () => {
  stubFetch(JSON.stringify({ say: 'Hello', actions: [], next_check_seconds: 60, mood: 'neutral', remember: '' }));
  await brain.think({ kind: 'typed', text: 'hi' }, { x: 0.5, depth: 0 }, compat);
  const before = JSON.stringify(brain.conversation());
  stubFetch(DRAFT);
  await brain.draft({ name: 'Ann', what: 'that it is up' }, compat);
  assert.equal(JSON.stringify(brain.conversation()), before);
  // and the next turn's history holds no trace of the draft
  const requests = stubFetch(JSON.stringify({ say: 'ok', actions: [], next_check_seconds: 60, mood: 'neutral', remember: '' }));
  await brain.think({ kind: 'typed', text: 'next' }, { x: 0.5, depth: 0 }, compat);
  assert.ok(!requests[0].raw.includes('0.12') && !requests[0].raw.includes('Write an email'), requests[0].raw);
});

test('E3 draft: a broken answer or a failing brain gives a fixed sentence', async (t) => {
  t.mock.method(console, 'error', () => {});
  stubFetch('not json');
  const broken = await brain.draft({ name: 'Ann', what: 'x' }, compat);
  assert.deepEqual({ ok: broken.ok, say: broken.say, error: broken.error }, { ok: false, say: 'My draft came out wrong. Ask me again?', error: { code: 'scrambled' } });
  stubFetch(JSON.stringify({ subject: 'x'.repeat(200), body: 'b' }));
  assert.equal((await brain.draft({ name: 'Ann', what: 'x' }, compat)).ok, false);
  globalThis.fetch = async () => new Response('nope', { status: 500 });
  const r = await brain.draft({ name: 'Ann', what: 'x' }, compat);
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'server');
});
