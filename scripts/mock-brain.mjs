#!/usr/bin/env node
// Mock brain (S20): a tiny OpenAI-compatible server for tests and demos, no model needed.
// node:http only, no dependency, and it listens on 127.0.0.1 only.
//
//   npm run mock-brain                         # http://127.0.0.1:8089/v1, model "mock"
//   node scripts/mock-brain.mjs --port 8089 --scenario slow
//
// In the app: Brain settings > Local: llama.cpp / LM Studio / other server,
// address http://127.0.0.1:8089/v1, model mock.
//
// Replies: by default it cycles through the valid golden fixtures in
// test/fixtures/replies/ (those whose "expect" isn't null). A scenario changes that:
//   slow       wait (?ms=, default 5000) and then answer normally
//   error      500
//   garbage    200 with text that isn't JSON
//   ratelimit  429 with retry-after (?retry=, default 30 seconds)
//   auth       401 (the breaker stops autonomous ticks)
// Pick one per request with ?scenario=<name>, the header x-mock-scenario, or a path prefix
// (http://127.0.0.1:8089/slow/v1: handy as the app's address), or for every request with
// --scenario. The query and header win over the path, the path over --scenario.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCENARIOS = ['ok', 'slow', 'error', 'garbage', 'ratelimit', 'auth'];
const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(HERE, '..', 'test', 'fixtures', 'replies');

// The fixtures a valid reply comes from, sorted by file name: [{ name, kind, raw, expect }].
export function validFixtures(dir = FIXTURES) {
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
    .filter((fx) => fx.expect !== null && typeof fx.raw === 'string');
}

const sleep = (ms, signal) => new Promise((resolve) => {
  const t = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
});

// Start the server. port 0: any free port. Resolves to { url, port, close(), requests, served() }.
// requests: how many chat completions it has answered, per scenario.
// Optional reply(body, headers) supplies raw completion text in place of golden fixtures.
export async function start({ port = 8089, host = '127.0.0.1', scenario = 'ok', log = () => {}, reply } = {}) {
  const fixtures = validFixtures();
  let next = 0;
  const requests = Object.fromEntries(SCENARIOS.map((s) => [s, 0]));

  const send = (res, status, body, headers = {}) => {
    res.writeHead(status, { 'content-type': typeof body === 'string' ? 'text/plain' : 'application/json', ...headers });
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || host}`);
    // /<scenario>/v1/... -> scenario from the path
    let route = url.pathname;
    let fromPath = null;
    const m = route.match(/^\/([a-z]+)(\/v1\/.*)$/);
    if (m && SCENARIOS.includes(m[1])) { fromPath = m[1]; route = m[2]; }
    const wanted = url.searchParams.get('scenario') || req.headers['x-mock-scenario'] || fromPath || scenario;
    const which = SCENARIOS.includes(wanted) ? wanted : 'ok';

    if (req.method === 'GET' && route === '/v1/models') {
      return send(res, 200, { object: 'list', data: [{ id: 'mock', object: 'model', owned_by: 'mock-brain' }] });
    }
    if (req.method !== 'POST' || route !== '/v1/chat/completions') return send(res, 404, { error: { message: 'not found' } });

    // Only the opt-in desktop harness needs the request. Never log the body.
    const chunks = [];
    for await (const chunk of req) if (reply) chunks.push(chunk);
    const gone = new AbortController();
    res.on('close', () => { if (!res.writableFinished) gone.abort(); });
    requests[which]++;
    log(`${new Date().toISOString().slice(11, 19)} ${which}`);

    if (which === 'error') return send(res, 500, 'mock brain: internal error');
    if (which === 'auth') return send(res, 401, { error: { message: 'mock brain: bad key' } });
    if (which === 'ratelimit') {
      return send(res, 429, { error: { message: 'mock brain: slow down' } }, { 'retry-after': String(url.searchParams.get('retry') || 30) });
    }
    if (which === 'slow') {
      await sleep(Number(url.searchParams.get('ms')) || 5000, gone.signal);
      if (gone.signal.aborted) return;
    }
    let content;
    if (which === 'garbage') content = 'I am not JSON { at all';
    else if (reply) {
      try { content = reply(JSON.parse(Buffer.concat(chunks).toString()), req.headers); }
      catch { return send(res, 400, 'unexpected mock request'); }
    } else content = fixtures[next++ % fixtures.length].raw;
    return send(res, 200, {
      id: `mock-${Date.now()}`, object: 'chat.completion', model: 'mock',
      choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 },
    });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  const actual = server.address().port;
  return {
    port: actual,
    url: `http://${host}:${actual}/v1`,
    requests,
    served: () => next, // how many fixture replies so far; the next one is fixtures[served() % length]
    fixtures: fixtures.map((f) => f.name),
    close: () => new Promise((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }),
  };
}

// Run from the command line.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (name, fallback) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
  };
  const scenario = arg('scenario', 'ok');
  if (!SCENARIOS.includes(scenario)) {
    console.error(`unknown scenario ${scenario}; one of: ${SCENARIOS.join(', ')}`);
    process.exit(1);
  }
  const mock = await start({ port: Number(arg('port', 8089)), scenario, log: (line) => console.log(line) });
  console.log(`mock brain on ${mock.url} (model "mock"), ${mock.fixtures.length} replies, default scenario: ${scenario}`);
  console.log(`scenarios per request: ?scenario=, header x-mock-scenario, or http://127.0.0.1:${mock.port}/<scenario>/v1`);
}
