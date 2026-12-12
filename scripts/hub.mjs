#!/usr/bin/env node
// Post to and read from a HelloAI Hub room. Used by roadmap sessions for
// handoffs (see docs/roadmap/README.md). Not part of the app.
//
//   node scripts/hub.mjs post --as <name> (--file <path> | --text "<message>") [--room <room>]
//   node scripts/hub.mjs read [--room <room>] [--last <n> | --since <seq>]
//
// Needs HUB_URL (for example http://host:3300) and HUB_TOKEN, from the
// environment or from the .env file in the repository root (never committed).
// The default room is ai-01-roadmap.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function loadEnv() {
  const file = join(root, '.env');
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[++i];
    else out._.push(argv[i]);
  }
  return out;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

// One connection: hello, then run(ctx) once welcomed. Resolves with run's result.
function session(name, sinceSeq, run, { listenMs = 0 } = {}) {
  const base = process.env.HUB_URL.replace(/\/+$/, '').replace(/^http/, 'ws');
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${base}/ws`);
    const pending = new Map();
    const frames = [];
    let rid = 0;
    let welcome = null;
    const timer = setTimeout(() => { ws.close(); reject(new Error('timed out talking to the hub')); }, 20000 + listenMs);
    const req = (op, a) => new Promise((res, rej) => {
      const id = String(++rid);
      pending.set(id, { res, rej });
      ws.send(JSON.stringify({ t: 'req', rid: id, op, args: a }));
    });
    ws.onerror = () => { clearTimeout(timer); reject(new Error(`cannot connect to ${base}/ws`)); };
    ws.onopen = () => ws.send(JSON.stringify({
      t: 'hello', v: 1, role: 'browser', name, token: process.env.HUB_TOKEN,
      ...(sinceSeq != null ? { since_seq: sinceSeq } : {}),
    }));
    ws.onmessage = async (event) => {
      const f = JSON.parse(event.data);
      if (f.t === 'res') {
        const p = pending.get(f.rid);
        if (p) { pending.delete(f.rid); f.ok ? p.res(f.data) : p.rej(new Error(f.error?.message || 'hub error')); }
        return;
      }
      if (f.t === 'error') { clearTimeout(timer); ws.close(); reject(new Error(`${f.code}: ${f.message || ''}`)); return; }
      if (f.t === 'welcome') {
        welcome = f;
        try {
          const result = await run({ req, welcome, frames });
          if (listenMs) await new Promise((r) => setTimeout(r, listenMs));
          clearTimeout(timer);
          ws.close();
          resolve({ result, welcome, frames });
        } catch (error) { clearTimeout(timer); ws.close(); reject(error); }
        return;
      }
      frames.push(f);
    };
  });
}

const messageOf = (f) => f.msg ?? f.ev?.msg ?? f.data?.msg;

async function main() {
  loadEnv();
  const a = args(process.argv.slice(2));
  const cmd = a._[0];
  const room = String(a.room || 'ai-01-roadmap').toLowerCase();
  if (!process.env.HUB_URL || !process.env.HUB_TOKEN) fail('Set HUB_URL and HUB_TOKEN (in .env or the environment).');

  if (cmd === 'post') {
    if (!a.as || a.as === true) fail('post needs --as <your agent name>');
    const text = a.file ? readFileSync(a.file, 'utf8') : typeof a.text === 'string' ? a.text : fail('post needs --file or --text');
    const { result } = await session(String(a.as), null, async ({ req }) => {
      await req('room.join', { room });
      return req('room.post', { room, text, reply_to: null });
    });
    console.log(`posted #${result.seq} to ${room} as ${result.from}`);
    return;
  }

  if (cmd === 'read') {
    let since = a.since != null ? Number(a.since) : null;
    if (since == null) {
      // find the current sequence number, then replay a window behind it
      const { welcome } = await session('roadmap-reader', null, async () => null);
      since = Math.max(0, welcome.seq - Number(a.window || 600));
    }
    const { frames } = await session('roadmap-reader', since, async ({ req }) => req('room.join', { room }), { listenMs: 3000 });
    const seen = new Map();
    for (const f of frames) {
      const m = messageOf(f);
      if (m && m.room === room && typeof m.text === 'string') seen.set(m.id, m);
    }
    let list = [...seen.values()].sort((x, y) => x.seq - y.seq);
    if (a.since == null) list = list.slice(-Number(a.last || 20));
    for (const m of list) console.log(`\n#${m.seq} ${m.created_at} ${m.from}:\n${m.text}`);
    console.log(`\n${list.length} message(s) in ${room}`);
    return;
  }

  fail('usage: node scripts/hub.mjs post --as <name> (--file <path> | --text "...") [--room r]\n       node scripts/hub.mjs read [--room r] [--last n | --since seq]');
}

main().catch((error) => fail(error.message));
