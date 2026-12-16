// Activity log, role routing and token extraction (S11).
const test = require('node:test');
const assert = require('node:assert/strict');
const Activity = require('../src/core/activity.js');

test('ticks and welcome-backs go to the idle brain, typed and heard to the main one', () => {
  assert.equal(Activity.roleFor('tick'), 'idle');
  assert.equal(Activity.roleFor('back'), 'idle');
  assert.equal(Activity.roleFor('typed'), 'main');
  assert.equal(Activity.roleFor('heard'), 'main');
  assert.equal(Activity.roleFor(undefined), 'main');
});

test('idle null resolves to the main brain', () => {
  const cfg = { active: 'claude', idle: null };
  assert.deepEqual(Activity.resolveRole(cfg, 'idle'), { id: 'claude', model: undefined, same: true });
  assert.deepEqual(Activity.resolveRole(cfg, 'main'), { id: 'claude', model: undefined, same: false });
});

test('a set idle brain is used for idle only', () => {
  const cfg = { active: 'claude', idle: { id: 'ollama', model: 'qwen3:1.7b' } };
  assert.deepEqual(Activity.resolveRole(cfg, 'idle'), { id: 'ollama', model: 'qwen3:1.7b', same: false });
  assert.equal(Activity.resolveRole(cfg, 'main').id, 'claude');
});

test('an idle brain naming an unknown provider falls back to the main one', () => {
  const cfg = { active: 'ollama', idle: { id: 'gone', model: 'x' } };
  assert.equal(Activity.resolveRole(cfg, 'idle', (id) => id === 'ollama').id, 'ollama');
});

test('token extraction for each provider kind', () => {
  // Ollama /api/chat
  assert.deepEqual(Activity.usageFrom('ollama', { message: { content: '{}' }, prompt_eval_count: 812, eval_count: 41 }), { inTokens: 812, outTokens: 41 });
  // OpenAI-style chat completions
  assert.deepEqual(Activity.usageFrom('compat', { choices: [], usage: { prompt_tokens: 900, completion_tokens: 30, total_tokens: 930 } }), { inTokens: 900, outTokens: 30 });
  // Claude: cache reads and writes count as input
  assert.deepEqual(Activity.usageFrom('claude', { usage: { input_tokens: 20, cache_creation_input_tokens: 1000, cache_read_input_tokens: 500, output_tokens: 60 } }), { inTokens: 1520, outTokens: 60 });
  assert.deepEqual(Activity.usageFrom('claude', { usage: { input_tokens: 20, output_tokens: 6 } }), { inTokens: 20, outTokens: 6 });
});

test('no usage in the response: tokens are empty, not zero', () => {
  const none = { inTokens: null, outTokens: null };
  assert.deepEqual(Activity.usageFrom('compat', { choices: [] }), none);
  assert.deepEqual(Activity.usageFrom('ollama', { message: {} }), none);
  assert.deepEqual(Activity.usageFrom('claude', null), none);
  assert.deepEqual(Activity.usageFrom('compat', { usage: { prompt_tokens: 'lots' } }), none);
});

const turn = (at, extra = {}) => ({ at, kind: 'tick', role: 'idle', provider: 'ollama', model: 'qwen3:1.7b', ms: 900, ok: true, ...extra });

test('the log keeps the newest 200, newest first', () => {
  let t = 1_000_000;
  const log = Activity.createLog({ now: () => t });
  for (let i = 0; i < 250; i++) log.add(turn(t + i));
  t += 300;
  const list = log.list();
  assert.equal(list.length, Activity.CAP);
  assert.equal(list[0].at, 1_000_000 + 249);
  assert.equal(list.at(-1).at, 1_000_000 + 50);
});

test('entries hold metadata only: text handed in is dropped', () => {
  const log = Activity.createLog();
  log.add({ ...turn(Date.now()), text: 'my secret plans', say: 'hello', image: 'BASE64DATA', clip: 'clipboard text', user: 'x' });
  const [entry] = log.list();
  assert.deepEqual(Object.keys(entry).sort(), [...Activity.FIELDS].sort());
  assert.equal(entry.image, true); // a flag, not the picture
  assert.equal(entry.clip, true);
  assert.ok(!JSON.stringify(entry).includes('secret'));
  assert.ok(!JSON.stringify(entry).includes('BASE64'));
});

test('a failure keeps its code; an ok turn has none', () => {
  const log = Activity.createLog();
  log.add(turn(Date.now(), { ok: false, code: 'rate' }));
  log.add(turn(Date.now(), { code: 'rate' }));
  const [ok, bad] = log.list();
  assert.equal(ok.code, null);
  assert.equal(bad.code, 'rate');
});

test('totals for the last hour and day, past the list cap', () => {
  const H = 3600 * 1000;
  let t = 10 * 24 * H;
  const log = Activity.createLog({ cap: 3, now: () => t });
  log.add(turn(t - 30 * H)); // older than a day: not counted
  log.add(turn(t - 5 * H, { image: true, inTokens: 100, outTokens: 10 }));
  log.add(turn(t - 2 * H, { ok: false, code: 'timeout' }));
  log.add(turn(t - 10 * 60 * 1000, { inTokens: 50, outTokens: null }));
  log.add(turn(t - 60 * 1000, { ok: false, code: 'cancelled' }));
  const { hour, day } = log.totals();
  assert.deepEqual(hour, { calls: 2, failures: 0, images: 0, tokens: 50 });
  assert.deepEqual(day, { calls: 4, failures: 1, images: 1, tokens: 160 });
  assert.equal(log.list().length, 3);
});

test('E3 a draft call is listed as kind draft (metadata only)', () => {
  const log = Activity.createLog();
  log.add({ at: 1, kind: 'draft', role: 'main', provider: 'ollama', model: 'm', ms: 5, ok: true, text: 'Hi Ann', subject: 'S' });
  const [entry] = log.list();
  assert.equal(entry.kind, 'draft');
  assert.equal(entry.text, undefined);
  assert.equal(entry.subject, undefined);
});
