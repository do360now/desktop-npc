// Sign in with ChatGPT (S34) against a stand-in for OpenAI: no network beyond 127.0.0.1.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const brain = require('../src/brain.js');
const doctor = require('../src/doctor.js');
const Breaker = require('../src/core/breaker.js');
const SignIn = require('../src/core/signin.js');
const ClaudeLogin = require('../src/claude-login.js');
const { createChatGPT } = require('../src/chatgpt.js');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const JWKS = { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' }] };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function idToken(claims, { key = privateKey, alg = 'RS256' } = {}) {
  const text = `${b64({ alg, kid: 'k1' })}.${b64(claims)}`;
  return `${text}.${crypto.sign('RSA-SHA256', Buffer.from(text), key).toString('base64url')}`;
}
const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
// What main.js does when the account changed before a save.
const check = (only, stored) => { if (only && !only(stored)) throw Object.assign(new Error('changed'), { code: 'changed' }); };
const realFetch = globalThis.fetch;
test.afterEach(() => { globalThis.fetch = realFetch; });

// A stand-in for auth.openai.com and the user's browser. over: change what it does.
function setup(stored = null, over = {}) {
  const world = { stored, calls: [], opened: [], pages: [], n: 0, time: Date.now(), over };
  const fetch = async (url, init = {}) => {
    const form = init.body ? Object.fromEntries(init.body) : null;
    world.calls.push({ url: String(url), form });
    if (url === SignIn.JWKS) return json(JWKS);
    if (url === SignIn.REVOKE) return over.revoke ? over.revoke() : new Response('', { status: 200 });
    assert.equal(url, SignIn.TOKEN);
    if (over.token) { const r = await over.token(form); if (r) return r; }
    world.n++;
    return json({
      access_token: `ACCESS-${world.n}`, refresh_token: `REFRESH-${world.n}`, token_type: 'Bearer', expires_in: 3600,
      scope: over.scope ?? SignIn.SCOPE,
      id_token: idToken({ iss: SignIn.ISSUER, aud: form.client_id, exp: world.time / 1000 + 3600, sub: 'user-1', email: 'someone@example.com', nonce: world.nonce, ...over.claims }),
    });
  };
  const open = async (url) => {
    world.opened.push(new URL(url));
    const q = new URL(url).searchParams;
    world.nonce = q.get('nonce');
    const back = new URL(q.get('redirect_uri'));
    back.search = new URLSearchParams(over.answer ? over.answer(q) : { code: 'CODE', state: q.get('state'), client_id: 'oaiapp_1' });
    world.browser = realFetch(back).then(async (r) => world.pages.push({ status: r.status, text: await r.text() })).catch(() => {});
  };
  world.account = createChatGPT({
    load: () => (world.stored ? structuredClone(world.stored) : null),
    save: (a, only) => { check(only, world.stored); world.stored = structuredClone(a); },
    canSave: over.canSave,
    open: over.open || open, fetch, now: () => world.time, waitMs: over.waitMs || 3000,
  });
  return world;
}
const signedIn = (more = {}) => ({ clientId: 'oaiapp_1', hostId: 'urn:uuid:h', access: 'ACCESS-0', refresh: 'REFRESH-0', plan: true, sub: 'user-1', email: 'someone@example.com', expiresAt: Date.now() + 3600e3, ...more });

test('a first sign-in registers the app, with PKCE, a state and a 127.0.0.1 callback', async () => {
  const w = setup();
  assert.deepEqual(await w.account.signIn(), { ok: true, plan: true });
  const url = w.opened[0];
  const q = Object.fromEntries(url.searchParams);
  assert.equal(url.origin + url.pathname, SignIn.AUTHORIZE);
  assert.equal(q.client_id, 'dynamic_agent_client');
  assert.equal(q.agent_name_hint, 'Ai-01');
  assert.match(q.ext_agent_host_id, /^urn:uuid:/);
  assert.match(q.redirect_uri, /^http:\/\/127\.0\.0\.1:\d+\/auth\/callback$/);
  assert.equal(q.code_challenge_method, 'S256');
  const form = w.calls[0].form;
  assert.equal(SignIn.challenge(form.code_verifier), q.code_challenge);
  assert.equal(form.client_id, 'oaiapp_1');
  assert.equal(form.redirect_uri, q.redirect_uri);
  assert.deepEqual(w.account.status(), { signedIn: true, email: 'someone@example.com', plan: true, waiting: false, known: true });
  await w.browser;
  assert.match(w.pages[0].text, /You are signed in/);
  assert.doesNotMatch(w.pages[0].text, /ACCESS|REFRESH|CODE/);
  await assert.rejects(realFetch(q.redirect_uri), 'the listener is gone'); // only for this one sign-in
});

test('a later sign-in reuses the registration; another account registers afresh', async () => {
  const w = setup({ clientId: 'oaiapp_1', hostId: 'urn:uuid:h' });
  await w.account.signIn();
  assert.equal(w.opened[0].searchParams.get('client_id'), 'oaiapp_1');
  assert.equal(w.opened[0].searchParams.get('agent_name_hint'), null);
  await w.account.signIn({ another: true });
  assert.equal(w.opened[1].searchParams.get('client_id'), 'dynamic_agent_client');
  assert.equal(w.opened[1].searchParams.get('ext_agent_host_id'), 'urn:uuid:h');
});

test('a callback with a wrong state or path neither signs in nor ends the sign-in', async () => {
  const w = setup(null, { answer: () => ({ code: 'EVIL', state: 'wrong', client_id: 'oaiapp_2' }), waitMs: 300 });
  const got = await w.account.signIn();
  assert.deepEqual(got, { ok: false, say: SignIn.SAY.timeout });
  assert.equal(w.pages[0].status, 404);
  assert.equal(w.calls.length, 0);
  assert.equal(w.stored, null);
});

test('declined, cancelled, no browser and no issued client each say so and keep nothing', async () => {
  const cases = [
    [{ answer: (q) => ({ error: 'access_denied', state: q.get('state') }) }, 'declined'],
    [{ answer: (q) => ({ code: 'C', state: q.get('state') }) }, 'bad'],
    [{ open: async () => { throw new Error('no browser'); } }, 'browser'],
  ];
  for (const [over, code] of cases) {
    const w = setup(null, over);
    assert.deepEqual(await w.account.signIn(), { ok: false, say: SignIn.SAY[code] });
    assert.equal(w.stored, null);
  }
  const w = setup(null, { open: async () => {} });
  const run = w.account.signIn();
  assert.equal((await w.account.signIn()).ok, false); // one at a time
  w.account.cancel();
  assert.deepEqual(await run, { ok: false, say: SignIn.SAY.cancelled });
});

test('an ID token that is forged, old, for another app or another sign-in is refused', async () => {
  const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  const good = { iss: SignIn.ISSUER, aud: 'c', exp: Date.now() / 1000 + 60, sub: 's', email: 'e@example.com', nonce: 'n' };
  const opts = { clientId: 'c', nonce: 'n' };
  assert.deepEqual(SignIn.checkIdToken(idToken(good), JWKS, opts), { sub: 's', email: 'e@example.com' });
  const bad = [
    idToken(good, { key: other }), idToken(good, { alg: 'none' }), 'x.y.z', undefined,
    ...[{ iss: 'https://evil.example' }, { aud: 'd' }, { exp: 1 }, { nonce: 'm' }, { sub: '' }].map((c) => idToken({ ...good, ...c })),
  ];
  for (const t of bad) assert.throws(() => SignIn.checkIdToken(t, JWKS, opts), { code: 'bad' });
  const w = setup(null, { claims: { nonce: 'other' } });
  assert.deepEqual(await w.account.signIn(), { ok: false, say: SignIn.SAY.bad });
  assert.equal(w.stored, null);
});

test('signed in without plan permission: says so, and gives no token', async () => {
  const w = setup(null, { scope: 'openid email' });
  assert.deepEqual(await w.account.signIn(), { ok: true, plan: false, say: SignIn.SAY.noplan });
  await assert.rejects(w.account.token(), { code: 'noplan' });
});

test('a token is renewed before it expires, once for many askers, and the new refresh token kept', async () => {
  const w = setup(signedIn({ expiresAt: Date.now() + 60e3 }));
  assert.deepEqual(await Promise.all([w.account.token(), w.account.token(), w.account.token()]), ['ACCESS-1', 'ACCESS-1', 'ACCESS-1']);
  assert.equal(w.calls.length, 1);
  assert.equal(w.stored.refresh, 'REFRESH-1');
  assert.equal(await w.account.token(), 'ACCESS-1');
  assert.equal(await w.account.token({ refused: 'ACCESS-0' }), 'ACCESS-1'); // already replaced
  assert.equal(await w.account.token({ refused: 'ACCESS-1' }), 'ACCESS-2');
});

test('a renewal that can wait waits; one that is refused for good signs out', async () => {
  const down = () => { throw new TypeError('fetch failed'); };
  const soon = setup(signedIn({ expiresAt: Date.now() + 60e3 }), { token: down });
  assert.equal(await soon.account.token(), 'ACCESS-0');
  const late = setup(signedIn({ expiresAt: Date.now() - 1 }), { token: down });
  await assert.rejects(late.account.token(), { code: 'unreachable' });
  assert.equal(late.stored.refresh, 'REFRESH-0');
  const over = setup(signedIn({ expiresAt: 0 }), { token: () => json({ error: 'invalid_grant' }, 400) });
  await assert.rejects(over.account.token(), { code: 'login' });
  assert.deepEqual(over.stored, { clientId: 'oaiapp_1', hostId: 'urn:uuid:h' });
});

test('a refresh token the setup check already used: its newer one is taken, not signed out', async () => {
  const w = setup(signedIn({ expiresAt: 0 }), { token: () => {
    w.stored = signedIn({ access: 'ACCESS-9', refresh: 'REFRESH-9' });
    return json({ error: { code: 'refresh_token_reused' } }, 400);
  } });
  assert.equal(await w.account.token(), 'ACCESS-9');
  assert.equal(w.stored.refresh, 'REFRESH-9');
});

test('sign out deletes the tokens first, then revokes; a failed revocation is admitted', async () => {
  const w = setup(signedIn(), { revoke: () => { assert.equal(w.stored.refresh, undefined); return new Response('', { status: 200 }); } });
  assert.deepEqual(await w.account.signOut(), { revoked: true });
  assert.deepEqual(w.calls[0].form, { token: 'REFRESH-0', token_type_hint: 'refresh_token', client_id: 'oaiapp_1' });
  assert.deepEqual(w.stored, { clientId: 'oaiapp_1', hostId: 'urn:uuid:h' });
  await assert.rejects(w.account.token(), { code: 'signedout' });
  const down = setup(signedIn(), { revoke: () => new Response('', { status: 503 }) });
  assert.deepEqual(await down.account.signOut(), { revoked: false });
  assert.equal(down.stored.refresh, undefined);
});

test('sign out during a renewal revokes the token that renewal brought', async () => {
  let go;
  const w = setup(signedIn({ expiresAt: 0 }), { token: () => new Promise((r) => { go = () => r(null); }) });
  const asked = w.account.token().catch((e) => e.code);
  while (!go) await new Promise((r) => setImmediate(r)); // the renewal is under way
  const out = w.account.signOut();
  go();
  assert.deepEqual(await out, { revoked: true });
  await asked;
  assert.equal(w.calls.at(-1).form.token, 'REFRESH-1');
  assert.equal(w.stored.refresh, undefined);
});

// ---- the Responses path ----
const body = { x: 0.5, depth: 0 };
const typed = { kind: 'typed', text: 'hi' };
const SAID = JSON.stringify({ say: 'Hello!', actions: [], next_check_seconds: 60, mood: 'neutral', remember: '', code: '' });
const events = (...list) => list.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
const message = (text) => ({ type: 'message', content: [{ type: 'output_text', text }] });
const done = (output = [message(SAID)]) => ({ type: 'response.completed', response: { output, usage: { input_tokens: 12, output_tokens: 3 } } });
// cut: bytes per chunk, so events arrive in pieces
const stream = (text, cut = 7) => new Response(new ReadableStream({
  start(c) { const b = new TextEncoder().encode(text); for (let i = 0; i < b.length; i += cut) c.enqueue(b.slice(i, i + cut)); c.close(); },
}), { status: 200 });
const planRt = (more = {}) => ({ id: 'openai', kind: 'chatgpt', baseUrl: 'https://elsewhere.example/v1', model: 'gpt-a', vision: true, apiKey: null, token: async () => 'SECRET-TOKEN', ...more });
function answers(...list) {
  const seen = [];
  globalThis.fetch = async (url, init) => { seen.push({ url, auth: init.headers.Authorization, body: init.body && JSON.parse(init.body) }); return list.shift()(); };
  return seen;
}
const refuse = (status, error) => () => json({ error }, status);

test('a plan request: the Responses API only, streamed, not stored, nothing it refuses', async (t) => {
  t.after(() => brain.forget());
  brain.forget();
  const seen = answers(() => stream(events(done())), () => stream(events(done())));
  const got = await brain.think(typed, body, planRt());
  assert.equal(got.say, 'Hello!');
  assert.deepEqual(got.usage, { inTokens: 12, outTokens: 3 });
  await brain.think({ ...typed, image: 'AAAA' }, body, planRt());
  assert.equal(seen[0].url, 'https://api.openai.com/v1/responses'); // never the saved address
  assert.equal(seen[0].auth, 'Bearer SECRET-TOKEN');
  const b = seen[1].body;
  assert.equal(b.store, false);
  assert.equal(b.stream, true);
  assert.deepEqual(Object.keys(b).sort(), ['input', 'instructions', 'model', 'store', 'stream', 'text']);
  assert.deepEqual(b.input.map((m) => m.role), ['user', 'assistant', 'user']);
  assert.equal(b.input.at(-1).content[1].image_url, 'data:image/jpeg;base64,AAAA');
});

test('the answer is the last message; deltas do when the end carries no text', async () => {
  answers(() => stream(events(done([message('Let me think.'), message(SAID)]))));
  assert.equal((await brain.think(typed, body, planRt(), false)).say, 'Hello!');
  answers(() => stream(events({ type: 'response.output_text.delta', output_index: 0, delta: SAID.slice(0, 9) }, { type: 'response.output_text.delta', output_index: 0, delta: SAID.slice(9) }, done([]))));
  assert.equal((await brain.think(typed, body, planRt(), false)).say, 'Hello!');
});

test('a model that refuses the schema is asked again without it, and remembered', async (t) => {
  t.mock.method(console, 'error', () => {});
  const no = refuse(400, { code: 'subscription_sharing_unsupported_capability', param: 'text.format' });
  const seen = answers(no, () => stream(events(done())), () => stream(events(done())));
  assert.equal((await brain.think(typed, body, planRt({ model: 'plain' }), false)).ok, true);
  await brain.think(typed, body, planRt({ model: 'plain' }), false);
  assert.deepEqual(seen.map((s) => Boolean(s.body.text)), [true, false, false]);
});

test('each failure is a fixed sentence; the limit and a lost login pause ticks', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const leak = 'server text SECRET-TOKEN';
  const cases = [
    [refuse(429, { code: 'subscription_sharing_usage_limit_exceeded', message: leak }), 'limit', true],
    [() => stream(events({ type: 'response.failed', response: { error: { code: 'subscription_sharing_usage_limit_exceeded', message: leak } } })), 'limit', true],
    [refuse(403, { code: 'subscription_sharing_user_not_eligible', message: leak }), 'login', true],
    [() => json({ detail: leak }, 403), 'login', true],
    [refuse(400, { code: 'subscription_sharing_unsupported_capability', param: 'model', message: leak }), 'model', true],
    [refuse(503, { code: 'subscription_sharing_usage_unavailable', message: leak }), 'server', false],
    [refuse(500, { code: leak, param: leak }), 'server', false],
    [() => stream(events({ type: 'error', message: leak })), 'server', false],
    [() => stream(events({ type: 'response.created' })), 'server', false],
    [() => { throw new TypeError(`bad header Bearer ${leak}`); }, 'unreachable', false],
  ];
  for (const [answer, code, suspended] of cases) {
    const seen = answers(answer);
    const got = await brain.think(typed, body, planRt(), false);
    assert.equal(got.error.code, code);
    assert.doesNotMatch(JSON.stringify(got), /SECRET|server text/);
    assert.equal(Breaker.create().report(got).suspended, suspended);
    assert.equal(seen.length, 1);
  }
  assert.doesNotMatch(JSON.stringify(log.mock.calls.map((c) => c.arguments.map(String))), /SECRET|server text/);
});

test('a 401 gets one renewed token, then it is a lost login; no API key is ever used', async (t) => {
  t.mock.method(console, 'error', () => {});
  const asked = [];
  const rt = planRt({ apiKey: 'sk-KEY', token: async (o) => { asked.push(o?.refused || ''); return `T${asked.length}`; } });
  const seen = answers(refuse(401, {}), refuse(401, {}));
  assert.equal((await brain.think(typed, body, rt, false)).error.code, 'login');
  assert.deepEqual(asked, ['', 'T1']);
  assert.deepEqual(seen.map((s) => s.auth), ['Bearer T1', 'Bearer T2']);
  const none = answers();
  const out = await brain.think(typed, body, planRt({ apiKey: 'sk-KEY', token: async () => { throw new SignIn.SignInError('signedout'); } }), false);
  assert.deepEqual([out.say, out.error.code, none.length], [SignIn.SAY.signedout, 'login', 0]);
});

test('the plan lists the models meant to be shown', async () => {
  const seen = answers(() => json({ models: [{ slug: 'gpt-a', visibility: 'list' }, { slug: 'gpt-x', visibility: 'hide' }] }));
  assert.deepEqual(await brain.listModels(planRt()), ['gpt-a']);
  assert.equal(seen[0].url, 'https://api.openai.com/v1/models');
});

test('the setup check says whether it is signed in, never who, and shows no token', async (t) => {
  t.mock.method(console, 'error', () => {});
  const ctx = (status) => ({ rt: planRt(), brain, label: 'OpenAI (ChatGPT plan)', needsKey: true, chatgpt: status, platform: 'linux' });
  answers(() => json({ models: [{ slug: 'gpt-a', visibility: 'list' }] }), () => stream(events(done())));
  const good = await doctor.runChecks(ctx({ signedIn: true, plan: true, email: 'someone@example.com' }));
  assert.deepEqual(good.slice(0, 4).map((r) => r.status), ['ok', 'ok', 'ok', 'ok']);
  assert.doesNotMatch(doctor.report(good, { brain: 'x' }), /SECRET|someone/);
  const seen = answers();
  const out = await doctor.runChecks(ctx({ signedIn: false, plan: false }));
  assert.equal(out.find((r) => r.id === 'key').status, 'fail');
  assert.match(out.find((r) => r.id === 'key').fix, /Sign in with ChatGPT/);
  assert.equal(seen.length, 0);
});

test('the Claude login the SDK would find: named, never shown', async () => {
  const sdk = (config, saved) => ({ loadConfig: async () => config, loadCredentials: async () => saved });
  const oauth = { authentication: { type: 'user_oauth' } };
  assert.equal(await ClaudeLogin.find({ ANTHROPIC_API_KEY: 'x' }, sdk(null)), 'key');
  assert.equal(await ClaudeLogin.find({ ANTHROPIC_AUTH_TOKEN: 'x' }, sdk(null)), 'token');
  assert.equal(await ClaudeLogin.find({}, sdk(null)), '');
  assert.equal(await ClaudeLogin.find({}, sdk(oauth, { access_token: 'x' })), 'login');
  assert.equal(await ClaudeLogin.find({}, sdk(oauth, null)), '');
  assert.equal(await ClaudeLogin.find({}, sdk({ authentication: { type: 'oidc_federation' } })), 'federation');
  assert.equal(await ClaudeLogin.find({}, { loadConfig: async () => { throw new Error('broken'); } }), '');
});

// S41: the account is kept in memory and the file is read again, and saved, asynchronously.
function shared(file, answer) {
  const soon = () => new Promise((r) => setImmediate(r));
  const w = { file, memory: structuredClone(file), posts: 0, urls: [] };
  w.account = createChatGPT({
    load: () => w.memory,
    reload: async () => { await soon(); w.memory = structuredClone(w.file); return w.memory; },
    save: async (a, only) => { await soon(); check(only, w.file); w.file = structuredClone(a); w.memory = a; },
    open: async () => {},
    fetch: async (url) => { w.posts++; w.urls.push(url); return answer(w, url); },
  });
  return w;
}

test('a token the doctor renewed in the file is used, not the one in memory', async () => {
  const w = shared(signedIn(), () => json({}));
  w.file = signedIn({ access: 'ACCESS-D', refresh: 'REFRESH-D' });
  assert.equal(await w.account.token({ refused: 'ACCESS-0' }), 'ACCESS-D');
  assert.equal(w.posts, 0);
});

test('the doctor renewed first, while ours was being refused: its account stays', async () => {
  const w = shared(signedIn({ expiresAt: Date.now() - 1000 }), (x) => {
    x.file = signedIn({ access: 'ACCESS-D', refresh: 'REFRESH-D' });
    return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 });
  });
  assert.equal(await w.account.token(), 'ACCESS-D');
  assert.equal(w.file.refresh, 'REFRESH-D');
});

test('a sign-out during a renewal ends signed out, with the new token revoked', async () => {
  const w = shared(signedIn({ expiresAt: Date.now() - 1000 }), () => json({ access_token: 'ACCESS-1', refresh_token: 'REFRESH-1', expires_in: 3600 }));
  const asked = w.account.token().catch((e) => e.code);
  while (!w.posts) await new Promise((r) => setImmediate(r)); // the renewal is under way
  const out = await w.account.signOut();
  assert.equal(await asked, 'signedout');
  assert.equal(out.revoked, true);
  assert.equal(w.file.refresh, undefined);
  assert.equal(w.account.status().signedIn, false);
});

// ---- S43 ----
test('a token asked for at any moment of a sign-out never brings the sign-in back', async () => {
  for (let wait = 0; wait < 8; wait++) { // turns between the two, in either order
    for (const tokenFirst of [true, false]) {
      const w = shared(signedIn({ expiresAt: Date.now() - 1000 }), () => json({ access_token: 'ACCESS-1', refresh_token: 'REFRESH-1', expires_in: 3600 }));
      const ask = () => w.account.token().catch((e) => e.code);
      const pause = async () => { for (let i = 0; i < wait; i++) await new Promise((r) => setImmediate(r)); };
      const first = tokenFirst ? ask() : w.account.signOut();
      await pause();
      const second = tokenFirst ? w.account.signOut() : ask();
      const [a, b] = await Promise.all([first, second]);
      const label = `${tokenFirst ? 'token' : 'sign-out'} first, ${wait} turns`;
      assert.equal(w.file.refresh, undefined, label);
      assert.equal(w.account.status().signedIn, false, label);
      if (!tokenFirst) assert.equal(b, 'signedout', label);
      assert.equal((tokenFirst ? b : a).revoked, true, label);
    }
  }
});

test('a token request from before a sign-out does not renew after it', async () => {
  const held = []; // each read of the file waits here
  let file = signedIn({ expiresAt: 0 });
  let posts = 0;
  const account = createChatGPT({
    load: () => file, reload: () => new Promise((r) => held.push(() => r(structuredClone(file)))),
    save: async (a, only) => { check(only, file); file = a; }, open: async () => {},
    fetch: async (url) => { if (url === SignIn.TOKEN) posts++; return json({ access_token: 'A', refresh_token: 'R', expires_in: 3600 }); },
  });
  const asked = account.token().catch((e) => e.code);
  const out = account.signOut();
  const old = held[0];
  const before = structuredClone(file);
  held[1]();
  await out;
  const now = file;
  file = before; // the request gets what was stored before the sign-out
  old();
  file = now;
  assert.equal(await asked, 'signedout');
  assert.equal(posts, 0);
  assert.equal(file.refresh, undefined);
});

test('signed out by another process during a renewal: it stays so, and the new token is revoked', async () => {
  const w = shared(signedIn({ expiresAt: 0 }), (x, url) => {
    if (url === SignIn.TOKEN) x.file = { clientId: 'oaiapp_1', hostId: 'urn:uuid:h' };
    return json({ access_token: 'ACCESS-1', refresh_token: 'REFRESH-1', expires_in: 3600 });
  });
  await assert.rejects(w.account.token(), { code: 'signedout' });
  assert.equal(w.file.refresh, undefined);
  assert.equal(w.urls.at(-1), SignIn.REVOKE);
});

test('cancel works while the saved secrets are still being read, and so does a storage that cannot keep it', async () => {
  let opened = 0;
  let read;
  const account = createChatGPT({ load: () => null, reload: () => new Promise((r) => { read = () => r(null); }), save: () => {}, open: async () => { opened++; } });
  const result = account.signIn();
  assert.equal(account.status().waiting, true);
  account.cancel();
  read();
  assert.deepEqual(await result, { ok: false, say: SignIn.SAY.cancelled });
  assert.equal(opened, 0);
  const w = setup(null, { canSave: () => false });
  assert.deepEqual(await w.account.signIn(), { ok: false, say: SignIn.SAY.storage });
  assert.equal(w.opened.length, 0);
});

// main.js has no test of its own: the window's command must reach signIn before any wait.
test('the sign-in command starts the sign-in without waiting for anything first', () => {
  const main = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/main.js'), 'utf8');
  const handler = main.slice(main.indexOf("ipc.handle('chatgpt:sign-in'"));
  assert.match(handler.slice(handler.indexOf('await')), /^await chatgpt\.signIn\(/);
});

test('renewed by the doctor while a sign-out waits to write: the new token is the one revoked (S44)', async () => {
  let file = signedIn();
  const revoked = [];
  const account = createChatGPT({
    load: () => file, open: async () => {},
    save: async (a, only) => {
      if (file.refresh === 'REFRESH-0') file = signedIn({ access: 'ACCESS-D', refresh: 'REFRESH-D' }); // while it waits
      check(only, file);
      file = a;
    },
    fetch: async (url, init) => { if (url === SignIn.REVOKE) revoked.push(Object.fromEntries(init.body).token); return new Response('', { status: 200 }); },
  });
  assert.deepEqual(await account.signOut(), { revoked: true });
  assert.deepEqual(revoked, ['REFRESH-D']);
  assert.deepEqual(file, { clientId: 'oaiapp_1', hostId: 'urn:uuid:h' });
});
