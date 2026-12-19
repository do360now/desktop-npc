// The setup check against a stubbed fetch and fake probes: no network, no Electron.
const test = require('node:test');
const assert = require('node:assert/strict');
const brain = require('../src/brain.js');
const doctor = require('../src/doctor.js');

const KEY = 'sk-test-SECRET-1234567890';
const realFetch = globalThis.fetch;
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status });
const goodReply = { choices: [{ message: { content: JSON.stringify({ say: 'Hello!', actions: [{ type: 'wave' }], next_check_seconds: 60 }) } }] };

// routes: { 'GET /api/tags': fn | Response-maker, ... } matched on method + path suffix
function stubFetch(routes) {
  const seen = [];
  globalThis.fetch = async (url, init = {}) => {
    const method = init.method || 'GET';
    seen.push({ method, url: String(url), init });
    const path = new URL(url).pathname;
    for (const [key, answer] of Object.entries(routes)) {
      const [m, suffix] = key.split(' ');
      if (m === method && path.endsWith(suffix)) return answer();
    }
    throw new TypeError('fetch failed');
  };
  return seen;
}

const ollamaRt = { id: 'ollama', kind: 'ollama', baseUrl: 'http://127.0.0.1:11434', model: 'qwen3:8b', vision: false, apiKey: null };
const cloudRt = (apiKey) => ({ id: 'openai', kind: 'compat', baseUrl: 'https://api.example.test/v1', model: 'gpt-x', vision: false, apiKey });

const ctxFor = (rt, more = {}) => ({
  rt, brain, label: rt.kind === 'ollama' ? 'Local: Ollama' : 'OpenAI', needsKey: rt.id === 'openai',
  camera: false, platform: 'win32', replyTimeoutMs: 2000,
  voiceCount: async () => 3,
  speechProbe: async () => 'ok',
  mediaAccess: () => 'granted',
  hotkeys: { all: ['Control+Alt+N'], failed: [] },
  ...more,
});
const byId = (results, id) => results.find((r) => r.id === id);

test.beforeEach((t) => {
  brain.forget();
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'error', () => {});
});
test.afterEach(() => { globalThis.fetch = realFetch; });

test('Ollama down: the brain fails with a fix, and no test reply is attempted', async () => {
  const seen = stubFetch({});
  const results = await doctor.runChecks(ctxFor(ollamaRt));
  const reach = byId(results, 'reachable');
  assert.equal(reach.status, 'fail');
  assert.match(reach.fix, /Start Ollama/);
  assert.equal(byId(results, 'model').status, 'skip');
  assert.equal(byId(results, 'reply').status, 'skip');
  assert.ok(!seen.some((s) => s.url.endsWith('/api/chat')), 'no chat request when the brain is down');
  assert.equal(doctor.brainWorks(results), false);
});

test('model missing: fails with the pull command and names a model the user has', async () => {
  stubFetch({
    'GET /api/tags': () => json({ models: [{ name: 'llama3.2:3b' }] }),
    'POST /api/show': () => new Response('not found', { status: 404 }),
  });
  const results = await doctor.runChecks(ctxFor({ ...ollamaRt, model: 'missing:1b' }));
  assert.equal(byId(results, 'reachable').status, 'ok');
  const model = byId(results, 'model');
  assert.equal(model.status, 'fail');
  assert.match(model.fix, /ollama pull missing:1b/);
  assert.match(model.fix, /llama3\.2:3b/);
  assert.equal(byId(results, 'reply').status, 'skip');
});

test('key missing for a cloud provider: fails with a fix', async () => {
  stubFetch({ 'GET /models': () => json({ error: 'no key' }, 401) });
  const results = await doctor.runChecks(ctxFor(cloudRt(null)));
  const key = byId(results, 'key');
  assert.equal(key.status, 'fail');
  assert.match(key.fix, /Brain settings/);
  for (const r of results) if (r.status === 'fail' || r.status === 'warn') assert.ok(r.fix, `${r.id} has a fix`);
});

test('a working brain passes every brain check', async () => {
  stubFetch({
    'GET /api/tags': () => json({ models: [{ name: 'qwen3:8b' }] }),
    'POST /api/show': () => json({ capabilities: ['completion', 'vision'] }),
    'POST /api/chat': () => json({ message: { content: goodReply.choices[0].message.content } }),
  });
  const results = await doctor.runChecks(ctxFor(ollamaRt, { camera: true }));
  for (const id of ['reachable', 'model', 'reply', 'vision']) assert.equal(byId(results, id).status, 'ok', id);
  assert.equal(byId(results, 'key').status, 'skip');
  assert.equal(doctor.brainWorks(results), true);
});

test('the test reply is not remembered in the conversation', async () => {
  const seen = stubFetch({
    'GET /models': () => json({ data: [{ id: 'gpt-x' }] }),
    'POST /chat/completions': () => json(goodReply),
  });
  await doctor.runChecks(ctxFor(cloudRt(KEY)));
  await doctor.runChecks(ctxFor(cloudRt(KEY)));
  const chats = seen.filter((s) => s.url.endsWith('/chat/completions')).map((s) => JSON.parse(s.init.body));
  assert.equal(chats.length, 2);
  assert.equal(chats[1].messages.length, chats[0].messages.length, 'no history grew between test replies');
});

test('a slow brain fails the test reply within the limit', async () => {
  stubFetch({
    'GET /models': () => json({ data: [{ id: 'gpt-x' }] }),
  });
  globalThis.fetch = ((inner) => async (url, init = {}) => {
    if (String(url).endsWith('/chat/completions')) {
      // A pending Promise alone cannot keep Node alive for AbortSignal.timeout().
      return new Promise((_resolve, reject) => {
        const guard = setTimeout(() => reject(new Error('reply was never aborted')), 2000);
        init.signal.addEventListener('abort', () => {
          clearTimeout(guard);
          reject(init.signal.reason);
        }, { once: true });
      });
    }
    return inner(url, init);
  })(globalThis.fetch);
  const results = await doctor.runChecks(ctxFor(cloudRt(KEY), { replyTimeoutMs: 50 }));
  assert.equal(byId(results, 'reply').status, 'fail');
  assert.match(byId(results, 'reply').detail, /No answer within/);
});

test('the report never contains the API key, even when a server echoes it', async () => {
  stubFetch({
    'GET /models': () => json({ data: [{ id: 'gpt-x' }] }),
    'POST /chat/completions': () => new Response(`bad key ${KEY}`, { status: 500 }),
  });
  const rt = cloudRt(KEY);
  const results = await doctor.runChecks(ctxFor(rt));
  const text = doctor.report(results, { version: '0.4.0', platform: 'win32', brain: 'OpenAI, gpt-x', secret: KEY });
  assert.ok(!text.includes(KEY), 'report has no key');
  assert.ok(!JSON.stringify(results).includes(KEY), 'results have no key');
  assert.match(text, /no API keys/);
});

test('the report never contains conversation', async () => {
  const words = 'my secret plans for tuesday';
  stubFetch({
    'GET /models': () => json({ data: [{ id: 'gpt-x' }] }),
    'POST /chat/completions': () => json(goodReply),
  });
  await brain.think({ kind: 'typed', text: words }, { x: 0.5, depth: 0 }, cloudRt(KEY), true);
  const results = await doctor.runChecks(ctxFor(cloudRt(KEY)));
  const text = doctor.report(results, { brain: 'OpenAI, gpt-x' });
  assert.ok(!text.includes(words));
  assert.ok(!text.includes('Hello!'), 'not even the test reply itself');
});

test('a password in the address is not shown', async () => {
  stubFetch({});
  const results = await doctor.runChecks(ctxFor({ ...cloudRt(KEY), id: 'local', baseUrl: 'http://bob:hunter2@10.0.0.5:8080/v1' }));
  assert.ok(!doctor.report(results).includes('hunter2'));
});

test('machine checks: no voices, no microphone, denied camera, taken hotkeys', async () => {
  stubFetch({});
  const results = await doctor.runChecks(ctxFor(ollamaRt, {
    voiceCount: async () => 0,
    speechProbe: async () => 'nomicrophone',
    mediaAccess: (type) => (type === 'camera' ? 'denied' : 'granted'),
    hotkeys: { all: ['Control+Alt+N', 'Control+Alt+T'], failed: ['Control+Alt+T'] },
  }));
  for (const id of ['voices', 'speech', 'camera', 'hotkeys']) {
    assert.equal(byId(results, id).status, 'warn', id);
    assert.ok(byId(results, id).fix, `${id} has a fix`);
  }
  assert.equal(byId(results, 'microphone').status, 'ok');
});

test('missing probes are skipped, not failed', async () => {
  stubFetch({});
  const results = await doctor.runChecks({ rt: ollamaRt, brain, label: 'Local: Ollama', needsKey: false, camera: false, platform: 'linux' });
  for (const id of ['vision', 'voices', 'speech', 'microphone', 'camera', 'hotkeys']) assert.equal(byId(results, id).status, 'skip', id);
});

test('speech (S15): reports the listen mode and language, warns when its recogniser is missing', async () => {
  stubFetch({});
  const listen = { mode: 'Push to talk', lang: 'de-DE', langName: 'German (Germany)' };
  let asked;
  const missing = await doctor.runChecks(ctxFor(ollamaRt, {
    listen, speechProbe: async (lang) => { asked = lang; return { code: 'ok', language: false }; },
  }));
  const s = byId(missing, 'speech');
  assert.equal(asked, 'de-DE');
  assert.equal(s.status, 'warn');
  assert.match(s.detail, /not in German \(Germany\)/);
  assert.match(s.detail, /Listen: Push to talk\. Recognition language: German \(Germany\)\./);
  assert.match(s.fix, /Time & language > Speech/);
  const fine = byId(await doctor.runChecks(ctxFor(ollamaRt, { listen, speechProbe: async () => ({ code: 'ok', language: true }) })), 'speech');
  assert.equal(fine.status, 'ok');
  assert.match(fine.detail, /Recognition language: German/);
});

// ---- the hub (S21) ----
const { checkHub } = require('../src/doctor.js');
test('hub check: off, unconfigured, connected, refused, offline', () => {
  assert.equal(checkHub({}).status, 'skip');
  assert.equal(checkHub({ hub: { enabled: true, configured: false } }).status, 'warn');
  assert.equal(checkHub({ hub: { enabled: true, configured: true, state: 'connected', rooms: 2 } }).status, 'ok');
  assert.equal(checkHub({ hub: { enabled: true, configured: true, state: 'connected', rooms: 0 } }).status, 'warn');
  assert.match(checkHub({ hub: { enabled: true, configured: true, state: 'unauthorized', rooms: 1 } }).detail, /refused the token/);
  assert.match(checkHub({ hub: { enabled: true, configured: true, state: 'waiting', code: 'unreachable', rooms: 1 } }).detail, /unreachable/);
  // S22: npm run doctor (no running app) doesn't pretend the hub is down
  assert.equal(checkHub({ hub: { enabled: true, configured: true, state: 'stopped', code: 'cli', rooms: 1 } }).status, 'skip');
});

test('See the screen: one line, off, on, and refused by macOS (S30)', async () => {
  const run = async (more) => {
    stubFetch({});
    return byId(await doctor.runChecks(ctxFor(ollamaRt, more)), 'screen');
  };
  assert.equal((await run({})).status, 'skip');
  assert.match((await run({ screen: { on: false, available: true } })).detail, /^Off/);
  assert.equal((await run({ screen: { on: true, available: true } })).status, 'ok');
  assert.equal((await run({ screen: { on: true, available: false } })).status, 'skip');
  const refused = await run({ screen: { on: true, available: true }, platform: 'darwin', mediaAccess: () => 'denied' });
  assert.equal(refused.status, 'warn');
  assert.match(refused.fix, /Screen Recording/);
});
