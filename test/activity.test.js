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

// ---- N3: turn times and brain calls, counted only while switched on ----
const sample = (extra = {}) => ({
  kind: 'typed', outcome: 'replied', finished: true, words: true,
  waitedMs: 0, queueMs: 0, roundTripMs: 500, displayMs: 600, speechMs: 700, ...extra,
});
const timings = (options) => { const t = Activity.createTimings(options); t.enable(true); return t; };
const call = (t, name, counted) => t.call(name, Object.assign(t.meter(), counted)); // one brain call, begun and ended
const kind = (t, name) => t.summary().kinds.find((k) => k.kind === name);

test('turn times are off until switched on, and off again forgets them', () => {
  const t = Activity.createTimings();
  assert.equal(t.on, false);
  assert.equal(t.add(sample()), false);
  assert.equal(t.call('typed', Activity.newMeter()), false);
  assert.deepEqual(t.summary(), { on: false, kinds: [] });
  t.enable(true);
  t.add(sample());
  call(t, 'tick');
  t.enable(true); // again: nothing is lost
  assert.equal(kind(t, 'typed').turns, 1);
  t.enable(false);
  assert.deepEqual(t.summary(), { on: false, kinds: [] });
  t.enable(true);
  assert.deepEqual(t.summary(), { on: true, kinds: [] });
  for (const not of ['yes', 1, {}, null, undefined]) { t.enable(not); assert.equal(t.on, false); t.enable(true); }
});

test('median, and p95 by nearest rank', () => {
  assert.deepEqual(Activity.spread([]), { n: 0, median: null, p95: null, sparse: true });
  assert.deepEqual(Activity.spread([7]), { n: 1, median: 7, p95: 7, sparse: true });
  assert.deepEqual(Activity.spread([100, 9, 20, 3]), { n: 4, median: 15, p95: 100, sparse: true });
  const to = (n) => Array.from({ length: n }, (_, i) => n - i);
  assert.deepEqual(Activity.spread(to(19)), { n: 19, median: 10, p95: 19, sparse: true });
  assert.deepEqual(Activity.spread(to(20)), { n: 20, median: 11, p95: 19, sparse: false }); // 10.5, rounded
  assert.deepEqual(Activity.spread(to(100)), { n: 100, median: 51, p95: 95, sparse: false });
});

test('what did not happen is left out, never counted as zero', () => {
  const t = timings();
  t.add(sample({ speechMs: null }));
  t.add(sample({ speechMs: 900 }));
  t.add(sample({ words: false, displayMs: null, speechMs: null }));
  t.add(sample({ queueMs: 0, roundTripMs: null, displayMs: null, speechMs: null, outcome: 'cancelled', finished: false, words: false }));
  const k = kind(t, 'typed');
  assert.equal(k.turns, 4);
  assert.deepEqual(k.speechMs, { n: 1, median: 900, p95: 900, sparse: true });
  assert.equal(k.displayMs.n, 2);
  assert.equal(k.roundTripMs.n, 3);
  assert.deepEqual(k.queueMs, { n: 4, median: 0, p95: 0, sparse: true }); // a real zero counts
});

test('typed, heard and each of its own kinds stay apart', () => {
  const t = timings();
  for (const [name, ms] of [['tick', 9000], ['heard', 200], ['hub', 8000], ['typed', 100], ['back', 7000]]) t.add(sample({ kind: name, roundTripMs: ms }));
  assert.deepEqual(t.summary().kinds.map((k) => [k.kind, k.turns, k.roundTripMs.median]),
    [['typed', 1, 100], ['heard', 1, 200], ['tick', 1, 9000], ['back', 1, 7000], ['hub', 1, 8000]]);
});

test('how turns ended: silent ones, and each other ending', () => {
  const t = timings();
  t.add(sample());
  t.add(sample({ words: false, displayMs: null, speechMs: null })); // actions only
  t.add(sample({ words: false, speechMs: null })); // a card without words was shown: not silent
  t.add(sample({ words: false, finished: false, displayMs: null, speechMs: null })); // cut short: not known to be silent
  for (const outcome of ['suppressed', 'replaced', 'interrupted', 'cancelled', 'stale', 'failed', 'invalid', 'invalid']) t.add(sample({ outcome, finished: false }));
  assert.deepEqual(kind(t, 'typed').ended,
    { replied: 4, silent: 1, suppressed: 1, replaced: 1, interrupted: 1, cancelled: 1, stale: 1, failed: 1, invalid: 2 });
});

test('a sample from the overlay: known words and sane numbers only', () => {
  const t = timings();
  const secret = 'my secret plans';
  for (const bad of [null, undefined, 'x', 7, [], {}, { ...sample(), kind: secret }, { ...sample(), outcome: secret }, { ...sample(), kind: 'constructor' }, { ...sample(), kind: ['typed'] }]) {
    assert.equal(t.add(bad), false);
  }
  assert.equal(t.add({ ...sample(), text: secret, turn: 12, requestId: 3, [secret]: 1, speechMs: secret, displayMs: Infinity, roundTripMs: -1, queueMs: 1e12 }), true);
  t.add(sample({ speechMs: '900', displayMs: NaN, roundTripMs: 400.4, queueMs: null, words: secret }));
  const k = kind(t, 'typed');
  assert.equal(k.turns, 2);
  assert.deepEqual([k.queueMs.n, k.displayMs.n, k.speechMs.n], [0, 0, 0]); // dropped, not cut to the limit
  assert.deepEqual(k.roundTripMs, { n: 1, median: 400, p95: 400, sparse: true });
  const all = JSON.stringify(t.summary());
  assert.ok(!all.includes('secret') && !/turn"|requestId/.test(all));
});

test('each kind keeps its newest 200, so ticks never push out the user', () => {
  const t = timings();
  t.add(sample());
  for (let i = 0; i < 450; i++) { t.add(sample({ kind: 'tick', roundTripMs: i })); call(t, 'tick', { attempts: 1 }); }
  assert.equal(kind(t, 'typed').turns, 1);
  assert.equal(kind(t, 'tick').turns, 200);
  assert.equal(kind(t, 'tick').calls.n, 200);
  assert.equal(kind(t, 'tick').roundTripMs.p95, 439);
});

test('brain calls: format attempts, the last format, the ending and repairs', () => {
  const t = timings();
  call(t, 'typed', { attempts: 1, mode: 'schema', finish: 'stop', repairs: 0 });
  call(t, 'typed', { attempts: 3, mode: 'free', finish: 'length', repairs: null });
  call(t, 'typed', { attempts: 2, mode: 'json', finish: 'stop', repairs: 2 });
  call(t, 'typed', { attempts: 0, mode: null, finish: null, repairs: null });
  call(t, 'typed', { attempts: 1e9, mode: 'my secret plans', finish: 'constructor', repairs: 'lots', text: 'my secret plans' });
  call(t, 'tick');
  assert.equal(call(t, 'my secret plans'), false);
  assert.equal(t.call('typed', null), false);
  const k = kind(t, 'typed');
  assert.equal(k.turns, 0); // a turn's own sample comes later
  assert.deepEqual(k.calls, {
    n: 5, again: 2, repaired: 1, repairs: 2,
    modes: { schema: 1, json: 1, free: 1 },
    finishes: { stop: 2, length: 1, filter: 0, refusal: 0, other: 0 },
  });
  assert.ok(!JSON.stringify(t.summary()).includes('secret'));
});

test('a call is counted once, and only if it began since the switch', () => {
  const t = Activity.createTimings();
  assert.equal(t.meter(), null, 'off: nothing to fill in');
  t.enable(true);
  const before = t.meter();
  t.enable(false);
  assert.equal(t.call('typed', before), false);
  t.enable(true);
  assert.equal(t.call('typed', before), false, 'from the numbers that were forgotten');
  assert.deepEqual(t.summary().kinds, []);
  const now = t.meter();
  t.enable(true); // again: no change
  assert.equal(t.call('typed', now), true);
  assert.equal(t.call('typed', now), false);
  assert.equal(t.call('typed', Activity.newMeter()), false, 'not one of its own');
  assert.equal(kind(t, 'typed').calls.n, 1);
});

test('the list and the daily totals know nothing of it', () => {
  const log = Activity.createLog();
  log.add({ ...turn(Date.now()), attempts: 3, mode: 'free', finish: 'stop', repairs: 1, queueMs: 5, turn: 9 });
  assert.deepEqual(Object.keys(log.list()[0]).sort(), [...Activity.FIELDS].sort());
  for (const f of ['attempts', 'mode', 'finish', 'repairs', 'queueMs', 'turn']) assert.ok(!Activity.FIELDS.includes(f));
});
