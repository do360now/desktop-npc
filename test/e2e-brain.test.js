// End to end (S20): brain.think() through the real askCompat path against the mock brain
// server (scripts/mock-brain.mjs), for each scenario, with S02's fence and S04's breaker.
const test = require('node:test');
const assert = require('node:assert/strict');
const brain = require('../src/brain.js');
const Breaker = require('../src/core/breaker.js');
const { parseReply } = require('../src/reply.js');

let mock;
let rtFor; // scenario -> runtime pointed at /<scenario>/v1
const body = { x: 0.5, depth: 0 };
const typed = (text) => ({ kind: 'typed', text });

test.before(async () => {
  const { start } = await import('../scripts/mock-brain.mjs');
  mock = await start({ port: 0 });
  const base = mock.url.replace(/\/v1$/, '');
  rtFor = (scenario = 'ok') => ({
    id: 'local', kind: 'compat', model: 'mock',
    baseUrl: scenario === 'ok' ? mock.url : `${base}/${scenario}/v1`,
  });
});
test.after(() => mock && mock.close());
test.beforeEach((t) => {
  brain.forget();
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'error', () => {});
});

test('the mock lists one model, mock', async () => {
  assert.deepEqual(await brain.listModels(rtFor()), ['mock']);
});

test('ok: canned replies cycle through the valid fixtures, parsed as the fixtures expect', async () => {
  const { validFixtures } = await import('../scripts/mock-brain.mjs');
  const fixtures = validFixtures();
  assert.ok(fixtures.length > 10);
  const breaker = Breaker.create({ random: () => 0.5 });
  const before = mock.served();
  const first = await brain.think(typed('hi'), body, rtFor());
  const second = await brain.think(typed('again'), body, rtFor());
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  for (const [result, i] of [[first, before], [second, before + 1]]) {
    const fx = fixtures[i % fixtures.length];
    const want = parseReply(fx.raw, { kind: 'typed' });
    assert.equal(result.say, want.say, fx.name);
    assert.deepEqual(result.actions, want.actions, fx.name);
  }
  assert.deepEqual(first.usage, { inTokens: 100, outTokens: 20 });
  assert.equal(breaker.report(first).wait, null);
});

test('slow, cancelled: the fence marks it aborted and it says nothing', async () => {
  const controller = new AbortController();
  const pending = brain.think(typed('hi'), body, rtFor('slow'), true, controller.signal);
  setTimeout(() => controller.abort(), 100);
  const result = await pending;
  assert.equal(result.ok, false);
  assert.equal(result.aborted, true);
  assert.equal(result.say, '');
  assert.deepEqual(result.actions, []);
});

test('slow, overtaken by a fresh conversation: the epoch fence marks it stale', async () => {
  const rt = rtFor('slow');
  // ?ms= can't ride on the base URL (askCompat appends the path), so the test adds it
  const realFetch = globalThis.fetch;
  globalThis.fetch = (url, init) => realFetch(`${url}?ms=300`, init);
  try {
    const pending = brain.think(typed('hi'), body, rt, true);
    setTimeout(() => brain.forget(), 50);
    const result = await pending;
    assert.equal(result.ok, false);
    assert.equal(result.stale, true);
    assert.equal(result.say, '');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('slow, not interrupted: answers normally', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (url, init) => realFetch(`${url}?ms=200`, init);
  try {
    const result = await brain.think(typed('hi'), body, rtFor('slow'));
    assert.equal(result.ok, true);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('error: code server, and the breaker backs off', async () => {
  const result = await brain.think(typed('hi'), body, rtFor('error'));
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'server');
  const breaker = Breaker.create({ random: () => 0.5 }); // no jitter
  const health = breaker.report(result);
  assert.equal(health.failures, 1);
  assert.equal(health.code, 'server');
  assert.equal(health.wait, Breaker.BASE * 2);
  assert.equal(breaker.report(await brain.think(typed('hi'), body, rtFor('error'))).wait, Breaker.BASE * 4);
});

test('garbage: code scrambled, nothing said from it, and it counts as a failure', async () => {
  const result = await brain.think(typed('hi'), body, rtFor('garbage'));
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'scrambled');
  assert.ok(!result.say.includes('not JSON'));
  assert.equal(Breaker.create().report(result).failures, 1);
});

test('ratelimit: code rate with retry-after, and the breaker waits at least that long', async () => {
  const result = await brain.think(typed('hi'), body, rtFor('ratelimit'));
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'rate');
  assert.equal(result.error.retryAfter, 30);
  const health = Breaker.create({ random: () => 0 }).report(result); // jitter -20%: 24 s, under 30
  assert.equal(health.code, 'rate');
  assert.equal(health.wait, 30);
});

test('auth: the breaker suspends autonomous ticks', async () => {
  const result = await brain.think({ kind: 'tick', text: '60' }, body, rtFor('auth'));
  assert.equal(result.error.code, 'auth');
  const health = Breaker.create().report(result);
  assert.equal(health.suspended, true);
  assert.equal(health.wait, Infinity);
});

test('the scenario can also come from the query or a header', async () => {
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = (url, init) => realFetch(`${url}?scenario=error`, init);
    assert.equal((await brain.think(typed('hi'), body, rtFor())).error.code, 'server');
    globalThis.fetch = (url, init) => realFetch(url, { ...init, headers: { ...init.headers, 'x-mock-scenario': 'garbage' } });
    assert.equal((await brain.think(typed('hi'), body, rtFor())).error.code, 'scrambled');
  } finally {
    globalThis.fetch = realFetch;
  }
});
