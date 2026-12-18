// Sign in with ChatGPT (S34), the pure part: the address to open, PKCE, the state check,
// reading the callback, checking the ID token, when to refresh, and what each failure is
// called. No network, no browser, no files: src/chatgpt.js does those.
//
// From developers.openai.com/siwc/token-sharing-open-source, read 2026-12-18. The endpoints
// are the ones in auth.openai.com/.well-known/openid-configuration on that day.
const crypto = require('crypto');

const ISSUER = 'https://auth.openai.com';
const AUTHORIZE = `${ISSUER}/api/accounts/authorize`;
const TOKEN = `${ISSUER}/api/accounts/oauth/token`;
const REVOKE = `${ISSUER}/api/accounts/oauth/revoke`;
const JWKS = `${ISSUER}/.well-known/jwks.json`;
const API = 'https://api.openai.com/v1'; // the only place an access token is ever sent
const CALLBACK_PATH = '/auth/callback'; // must never change: only the port may differ between sign-ins
const APP_NAME = 'Ai-01';
const REGISTER = 'dynamic_agent_client'; // "register this app for me"; never used for tokens
const PLAN_SCOPE = 'chatgpt.tokens.use.direct';
const SCOPE = `openid profile email offline_access resource.invoke ${PLAN_SCOPE}`;
const REFRESH_EARLY_MS = 5 * 60 * 1000; // access tokens last an hour
const CLOCK_SKEW_S = 120;

// Every failure as one fixed sentence: nothing a server sent is ever repeated.
const SAY = {
  login: 'My ChatGPT sign-in has run out. Sign in again in Brain settings.',
  signedout: "I'm not signed in to ChatGPT. Sign in again in Brain settings.",
  refused: "This ChatGPT account doesn't let me use its plan. Choose another way in, in Brain settings.",
  limit: "I've reached the limit on your ChatGPT plan. Click me to try again later.",
  declined: 'The sign-in was declined in the browser.',
  timeout: "The sign-in wasn't finished in time. Press Sign in with ChatGPT to start again.",
  cancelled: 'The sign-in was cancelled.',
  noplan: 'Signed in, but without permission to use the ChatGPT plan. Sign in again and allow it.',
  bad: "The sign-in didn't check out, so nothing was kept. Try again.",
  unreachable: "I can't reach ChatGPT's sign-in. Is the network up?",
  server: "ChatGPT's sign-in isn't working right now. Try again later.",
  storage: "The sign-in can't be stored encrypted on this computer, so it wasn't kept.",
  browser: "I couldn't open your browser for the sign-in.",
};

// code: one of SAY. The message is always the fixed sentence.
class SignInError extends Error {
  constructor(code) {
    super(SAY[code] || SAY.server);
    this.name = 'SignInError';
    this.code = code;
  }
}

const random = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
const challenge = (verifier) => crypto.createHash('sha256').update(verifier).digest('base64url');
const newHostId = () => `urn:uuid:${crypto.randomUUID()}`;
const validClientId = (id) => typeof id === 'string' && id !== REGISTER && /^[\w.:-]{1,200}$/.test(id);

// One sign-in. clientId: the one issued earlier, or null to register this app for the account.
function attempt({ clientId = null, hostId, port }) {
  const a = { clientId: validClientId(clientId) ? clientId : null, state: random(), nonce: random(), verifier: random(48), redirectUri: `http://127.0.0.1:${port}${CALLBACK_PATH}` };
  const url = new URL(AUTHORIZE);
  const params = {
    client_id: a.clientId || REGISTER,
    ...(a.clientId ? {} : { agent_name_hint: APP_NAME }),
    ext_agent_host_id: hostId,
    response_type: 'code',
    redirect_uri: a.redirectUri,
    scope: SCOPE,
    resource: API,
    state: a.state,
    nonce: a.nonce,
    code_challenge_method: 'S256',
    code_challenge: challenge(a.verifier),
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return { ...a, url: url.href };
}

function sameText(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// What a request to the callback address means. { ignore: true }: not the answer to this
// sign-in (wrong path, or a state that isn't ours), so keep waiting: another page must not
// be able to end it. { error } or { code, clientId }.
function readCallback(requestUrl, a) {
  let url;
  try { url = new URL(requestUrl, 'http://127.0.0.1'); } catch { return { ignore: true }; }
  const q = url.searchParams;
  if (url.pathname !== CALLBACK_PATH || !sameText(q.get('state') || '', a.state)) return { ignore: true };
  if (q.get('error')) return { error: q.get('error') === 'access_denied' ? 'declined' : 'server' };
  const clientId = q.get('client_id') || a.clientId;
  if (!q.get('code') || !validClientId(clientId)) return { error: 'bad' };
  return { code: q.get('code'), clientId };
}

const exchangeForm = (a, { code, clientId }) => new URLSearchParams({
  grant_type: 'authorization_code', client_id: clientId, code, code_verifier: a.verifier, redirect_uri: a.redirectUri, resource: API,
});
const refreshForm = (account) => new URLSearchParams({
  grant_type: 'refresh_token', client_id: account.clientId, refresh_token: account.refresh, resource: API,
});
const revokeForm = (account) => new URLSearchParams({
  token: account.refresh, token_type_hint: 'refresh_token', client_id: account.clientId,
});

const part = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));

// Who signed in, from the ID token: { sub, email }. Throws 'bad' unless the signature, the
// issuer, the audience, the expiry and the nonce are all right.
function checkIdToken(token, jwks, { clientId, nonce, now = Date.now() }) {
  try {
    const [head, body, signature, extra] = String(token).split('.');
    const { alg, kid } = part(head);
    const keys = (jwks?.keys || []).filter((k) => k.kty === 'RSA' && (!kid || k.kid === kid));
    const signed = extra === undefined && alg === 'RS256' && keys.some((jwk) => crypto.verify(
      'RSA-SHA256', Buffer.from(`${head}.${body}`), crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(signature, 'base64url'),
    ));
    const c = part(body);
    const audience = Array.isArray(c.aud) ? c.aud : [c.aud];
    const seconds = now / 1000;
    if (signed && c.iss === ISSUER && audience.includes(clientId) && (audience.length === 1 || c.azp === clientId)
      && Number.isFinite(c.exp) && c.exp > seconds - CLOCK_SKEW_S && c.nonce === nonce && typeof c.sub === 'string' && c.sub) {
      return { sub: c.sub, email: typeof c.email === 'string' ? c.email.slice(0, 200) : '' };
    }
  } catch { /* not a token we can read: the same answer */ }
  throw new SignInError('bad');
}

// A token response, as it is stored. previous: what it renews (a renewal may leave the
// scope out, or the refresh token when it didn't change).
function tokens(json, now = Date.now(), previous = {}) {
  const access = json?.access_token;
  const refresh = json?.refresh_token || previous.refresh;
  if (typeof access !== 'string' || !/^[\x21-\x7e]+$/.test(access) || typeof refresh !== 'string' || !refresh) throw new SignInError('bad');
  const seconds = Number(json.expires_in);
  const scope = typeof json.scope === 'string' ? json.scope.split(/\s+/) : null;
  return {
    access, refresh,
    expiresAt: now + (Number.isFinite(seconds) && seconds > 0 ? seconds : 3600) * 1000,
    plan: scope ? scope.includes(PLAN_SCOPE) : Boolean(previous.plan),
  };
}

const usable = (account, now = Date.now()) => Boolean(account?.access) && account.expiresAt > now;
const needsRefresh = (account, now = Date.now()) => !usable(account, now + REFRESH_EARLY_MS);

// A refused renewal: 'login' when the sign-in is over, 'server' when it may work later.
const OVER = ['invalid_grant', 'invalid_refresh_token', 'token_expired', 'refresh_token_expired', 'refresh_token_invalidated', 'refresh_token_reused'];
function refreshFailure(json) {
  const e = json?.error;
  const code = typeof e === 'string' ? e : e?.code || json?.code;
  return OVER.includes(code) ? 'login' : 'server';
}

module.exports = {
  ISSUER, AUTHORIZE, TOKEN, REVOKE, JWKS, API, CALLBACK_PATH, REGISTER, PLAN_SCOPE, SCOPE, REFRESH_EARLY_MS, SAY, SignInError,
  attempt, challenge, newHostId, readCallback, exchangeForm, refreshForm, revokeForm, checkIdToken, tokens, usable, needsRefresh, refreshFailure,
};
