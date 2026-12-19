// Sign in with ChatGPT (S34), the part that touches the world: it opens the browser,
// listens on 127.0.0.1 for the one answer, and keeps the tokens fresh. The rules are in
// src/core/signin.js. Storage comes in from main.js (safeStorage); nothing here logs.
//
// Stored: { clientId, hostId } always, once registered, and while signed in also
// { access, refresh, expiresAt, plan, sub, email }.
const http = require('http');
const SignIn = require('./core/signin.js');

const { SignInError } = SignIn;
const SIGN_IN_MS = 5 * 60 * 1000;
const CALL_MS = 20000;

const page = (text) => `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>Ai-01</title><body style="font:18px sans-serif;background:#1b1326;color:#fdf6e3;padding:3em"><p>${text}</p></body></html>`;

// load(): the stored account or null, as last read. reload(): the same, read from the file
// again: `npm run doctor` shares it. save(account, only): throws when it can't be encrypted.
// only(stored), when given, is asked about what is stored at that moment; if it says no,
// nothing is saved and save throws an error with the code 'changed'.
// canSave(), after a reload: can a sign-in be kept? reload and save may be async.
// open(url): opens the user's own browser. fetch: the tests hand in their own.
function createChatGPT({ load, reload = load, save, canSave = () => true, open, fetch = (...a) => globalThis.fetch(...a), now = Date.now, waitMs = SIGN_IN_MS }) {
  let pending = null; // the sign-in in progress: { cancel() }
  let renewing = null; // the renewal in progress: one at a time, because the refresh token changes with each
  let generation = 0; // goes up on every sign-in and sign-out: a renewal from before may not be stored

  let leaving = 0; // sign-outs under way: no token is given or renewed until they are stored

  const account = () => load() || {};
  const freshAccount = async () => (await reload()) || {};
  const registration = ({ clientId, hostId }) => ({ ...(clientId ? { clientId } : {}), ...(hostId ? { hostId } : {}) });

  // For the settings page: never a token.
  function status() {
    const a = account();
    const signedIn = Boolean(a.refresh);
    return { signedIn, email: signedIn ? a.email || '' : '', plan: signedIn && Boolean(a.plan), waiting: Boolean(pending), known: Boolean(a.clientId) };
  }

  async function post(url, form) {
    let res;
    try {
      res = await fetch(url, { method: 'POST', body: form, redirect: 'error', signal: AbortSignal.timeout(CALL_MS) });
    } catch { throw new SignInError('unreachable'); }
    return { ok: res.ok, status: res.status, json: await res.json().catch(() => null) };
  }

  // Waits for the browser's answer. Gives { a, answer, done(text) }; done() answers the tab.
  function waitForBrowser(clientId, hostId) {
    return new Promise((resolve, reject) => {
      let a = null;
      let settled = false;
      const server = http.createServer((req, res) => {
        const reply = (code, text) => {
          res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", Connection: 'close' });
          res.end(page(text));
        };
        const answer = a && !settled && req.method === 'GET' ? SignIn.readCallback(req.url, a) : { ignore: true };
        if (answer.ignore) return reply(404, 'Nothing here.');
        settled = true;
        server.close();
        clearTimeout(timer);
        if (answer.error) {
          reply(200, SignIn.SAY[answer.error]);
          return reject(new SignInError(answer.error));
        }
        resolve({ a, answer, done: (text) => reply(200, text) });
      });
      const stop = (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        server.close();
        server.closeAllConnections();
        reject(new SignInError(code));
      };
      const timer = setTimeout(() => stop('timeout'), waitMs);
      pending.stop = stop;
      server.on('error', () => stop('server'));
      server.listen(0, '127.0.0.1', async () => {
        if (settled) return;
        a = SignIn.attempt({ clientId, hostId, port: server.address().port });
        try { await open(a.url); } catch { stop('browser'); }
      });
    });
  }

  // another: register afresh, to pick a different account or workspace.
  // Gives { ok: true } or { ok: false, say }.
  async function signIn({ another = false } = {}) {
    if (pending) return { ok: false, say: 'A sign-in is already open in your browser.' };
    const mine = { cancelled: false, cancel() { this.cancelled = true; this.stop?.('cancelled'); } };
    pending = mine;
    let done = null;
    try {
      const before = await freshAccount();
      if (mine.cancelled) throw new SignInError('cancelled'); // there was no browser to stop yet
      if (!canSave()) throw new SignInError('storage');
      const hostId = before.hostId || SignIn.newHostId();
      const got = await waitForBrowser(another ? null : before.clientId, hostId);
      done = got.done;
      const { clientId } = got.answer;
      const answer = await post(SignIn.TOKEN, SignIn.exchangeForm(got.a, got.answer));
      if (!answer.ok) throw new SignInError(answer.status >= 500 ? 'server' : 'bad');
      let keys;
      try { keys = await (await fetch(SignIn.JWKS, { signal: AbortSignal.timeout(CALL_MS) })).json(); } catch { throw new SignInError('unreachable'); }
      const who = SignIn.checkIdToken(answer.json?.id_token, keys, { clientId, nonce: got.a.nonce, now: now() });
      const fresh = SignIn.tokens(answer.json, now());
      if (mine.cancelled) throw new SignInError('cancelled');
      generation++;
      try { await save({ clientId, hostId, ...fresh, ...who }); } catch { throw new SignInError('storage'); }
      done('You are signed in. You can close this tab and go back to Ai-01.');
      return { ok: true, plan: fresh.plan, ...(fresh.plan ? {} : { say: SignIn.SAY.noplan }) };
    } catch (error) {
      const say = error instanceof SignInError ? error.message : SignIn.SAY.server;
      done?.(say);
      return { ok: false, say };
    } finally {
      pending = null;
    }
  }

  // Store next in place of old. Gives null, or the account stored there by now when it is no
  // longer old (the doctor renewed it or Ai-01 signed out).
  async function swap(old, next) {
    try {
      await save(next, (stored) => stored?.refresh === old.refresh);
      return null;
    } catch (error) {
      if (error?.code === 'changed') return freshAccount();
      throw new SignInError('storage');
    }
  }

  async function renew(old) {
    const started = generation;
    const answer = await post(SignIn.TOKEN, SignIn.refreshForm(old));
    if (generation !== started) throw new SignInError('signedout');
    if (!answer.ok) {
      const code = SignIn.refreshFailure(answer.json);
      if (code !== 'login') throw new SignInError(code);
      // `npm run doctor` shares this profile: it may have renewed first, and then ours is the old token
      const stored = await swap(old, registration(old)).catch(() => null);
      if (generation !== started) throw new SignInError('signedout');
      if (stored?.refresh && SignIn.usable(stored, now())) return stored;
      throw new SignInError(code);
    }
    const next = { ...old, ...SignIn.tokens(answer.json, now(), old) };
    const stored = await swap(old, next);
    if (!stored) return next;
    if (stored.refresh) {
      if (SignIn.usable(stored, now())) return stored;
      throw new SignInError('server'); // the next request renews that one
    }
    await post(SignIn.REVOKE, SignIn.revokeForm(next)).catch(() => {}); // signed out elsewhere meanwhile
    throw new SignInError('signedout');
  }

  // An access token that works now, renewed when it is close to its end. force: the one
  // named was refused, so get another. Throws SignInError; never anything else to fall back on.
  async function token({ refused = '' } = {}) {
    const started = generation;
    const stillIn = () => { if (leaving || generation !== started) throw new SignInError('signedout'); };
    stillIn();
    const a = await freshAccount();
    stillIn();
    if (!a.refresh) throw new SignInError('signedout');
    if (!a.plan) throw new SignInError('noplan');
    const force = Boolean(refused) && refused === a.access;
    if (!force && !SignIn.needsRefresh(a, now())) return a.access;
    if (!renewing) {
      const run = renew(a).finally(() => { if (renewing === run) renewing = null; });
      renewing = run;
    }
    try {
      const { access } = await renewing;
      stillIn();
      return access;
    } catch (error) {
      stillIn();
      // the renewal can wait while the token we have still works
      const current = account();
      if (!force && ['unreachable', 'server'].includes(error.code) && SignIn.usable(current, now())) return current.access;
      throw error instanceof SignInError ? error : new SignInError('server');
    }
  }

  // The tokens go first, here; then OpenAI is asked to revoke them. { revoked }: did it say yes?
  async function signOut() {
    let a;
    leaving++; // no renewal starts from here on
    try {
      if (renewing) await renewing.catch(() => {}); // or the token it brings would never be revoked
      a = await freshAccount();
      generation++;
      // what is removed is what gets revoked: the doctor may renew it while this waits to write (S44)
      for (let newer; (newer = await swap(a, registration(a)));) a = newer;
    } finally { leaving--; }
    if (!a.refresh) return { revoked: true };
    for (let i = 0; i < 2; i++) {
      const answer = await post(SignIn.REVOKE, SignIn.revokeForm(a)).catch(() => null);
      if (answer?.ok) return { revoked: true };
      if (answer && answer.status < 500) break;
    }
    return { revoked: false };
  }

  return { status, signIn, signOut, token, cancel: () => pending?.cancel() };
}

module.exports = { createChatGPT };
