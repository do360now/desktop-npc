const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { createVault } = require('../src/core/vault.js');
const { mustAsk } = require('../src/core/keyhome.js');

// A fake safeStorage ("enc:" + text) and a disk: w.disk is the vault's file, 'x'.
function setup(over = {}) {
  const files = new Map();
  const w = {
    files, available: true, again: false, failEncrypt: false, failDecrypt: false, lines: [], writes: 0,
    get disk() { return files.get('x') ?? null; },
    set disk(text) { files.set('x', text); },
  };
  const tick = () => new Promise((r) => setImmediate(r));
  const fail = (code) => { throw Object.assign(new Error(code), { code }); };
  const storage = {
    isAsyncEncryptionAvailable: async () => { await tick(); return w.available; },
    encryptStringAsync: async (t) => { await tick(); if (w.failEncrypt) throw new Error('no'); return Buffer.from(`enc:${t}`); },
    decryptStringAsync: async (b) => {
      await tick();
      if (w.failDecrypt || !String(b).startsWith('enc:')) throw new Error('bad');
      return { result: String(b).slice(4), shouldReEncrypt: w.again };
    },
  };
  const fs = {
    existsSync: (f) => files.has(f) && !w.readError,
    readFileSync: (f) => { if (w.readError) fail(w.readError); return files.has(f) ? Buffer.from(files.get(f)) : fail('ENOENT'); },
    writeFileSync: (f, b) => { files.set(f, String(b)); },
    readdirSync: () => [...files.keys()],
    renameSync: (from, to) => { files.set(to, files.get(from)); files.delete(from); w.writes++; },
    rmSync: (f) => { files.delete(f); },
    unlinkSync: (f) => (files.has(f) ? fs.rmSync(f) : fail('ENOENT')),
  };
  w.fs = fs;
  w.vault = createVault({
    file: () => 'x', storage, fs, empty: {}, encode: JSON.stringify, decode: JSON.parse, log: (l) => w.lines.push(l),
    pid: 1, running: (pid) => pid === 2, sleep: async () => { w.slept = (w.slept || 0) + 1; w.onSleep?.(); await tick(); }, ...over,
  });
  return w;
}
const put = (id, key) => (v) => ({ ...v, [id]: key });

test('a saved secret is read back, and nothing saved is the empty value', async () => {
  const w = setup();
  await w.vault.refresh();
  assert.deepEqual(w.vault.value(), {});
  await w.vault.update(put('hub', 'T'));
  assert.deepEqual(w.vault.value(), { hub: 'T' });
  assert.equal(w.disk, 'enc:{"hub":"T"}');
});

test('two saves at once both land', async () => {
  const w = setup();
  await Promise.all([w.vault.update(put('a', '1')), w.vault.update(put('b', '2'))]);
  assert.equal(w.disk, 'enc:{"a":"1","b":"2"}');
});

test('a save keeps what another process wrote to the file', async () => {
  const w = setup();
  await w.vault.update(put('chatgpt', 'old'));
  w.disk = 'enc:{"chatgpt":"renewed"}';
  await w.vault.update(put('hub', 'T'));
  assert.deepEqual(w.vault.value(), { chatgpt: 'renewed', hub: 'T' });
});

test('a failed save throws, changes nothing, and the next one works', async () => {
  const w = setup();
  await w.vault.update(put('a', '1'));
  w.failEncrypt = true;
  await assert.rejects(w.vault.update(put('a', '2')));
  assert.deepEqual(w.vault.value(), { a: '1' });
  assert.equal(w.disk, 'enc:{"a":"1"}');
  w.failEncrypt = false;
  await w.vault.update(put('a', '3'));
  assert.deepEqual(w.vault.value(), { a: '3' });
});

test('without encryption nothing is read or written, but a secret can still be deleted', async () => {
  const w = setup();
  w.disk = 'enc:{"a":"1"}';
  w.available = false;
  await w.vault.refresh();
  assert.equal(w.vault.available(), false);
  assert.deepEqual(w.vault.value(), {});
  await assert.rejects(w.vault.update(put('a', '2')), /unavailable/);
  assert.equal(w.disk, 'enc:{"a":"1"}');
  await w.vault.replace(null);
  assert.equal(w.disk, null);
});

test('a file that cannot be read keeps the earlier value and logs none of it', async () => {
  const w = setup();
  await w.vault.update(put('a', 'SECRET'));
  w.disk = 'SECRET-garbage';
  await w.vault.refresh();
  assert.deepEqual(w.vault.value(), { a: 'SECRET' });
  assert.equal(w.lines.length, 1);
  assert.doesNotMatch(w.lines.join(), /SECRET/);
});

test('it is encrypted again when the system asks, and a failure there loses nothing', async () => {
  const w = setup();
  w.disk = 'enc:{"a":"1"}';
  w.again = true;
  await w.vault.refresh();
  assert.equal(w.writes, 1);
  w.failEncrypt = true;
  await w.vault.refresh();
  assert.deepEqual(w.vault.value(), { a: '1' });
});

// ---- S43: what couldn't be read is not the same as nothing saved ----
test('a file that cannot be read is unknown, not empty, and no save goes over it', async () => {
  const w = setup({ unreadable: 'UNREAD' });
  w.disk = 'enc:{"speech-api":"OLD"}';
  w.failDecrypt = true;
  await w.vault.refresh();
  assert.equal(w.vault.known(), false);
  await assert.rejects(w.vault.update(put('hub', 'T')), /UNREAD/);
  assert.equal(w.disk, 'enc:{"speech-api":"OLD"}');
  w.failDecrypt = false; // it was only for a moment
  await w.vault.update(put('hub', 'T'));
  assert.equal(w.vault.known(), true);
  assert.deepEqual(w.vault.value(), { 'speech-api': 'OLD', hub: 'T' });
});

test('without encryption a file is unknown, but no file is known to be empty', async () => {
  const w = setup();
  w.available = false;
  await w.vault.refresh();
  assert.equal(w.vault.known(), true);
  w.disk = 'enc:{"a":"1"}';
  await w.vault.refresh();
  assert.equal(w.vault.known(), false);
});

test('the address of a key that could not be read may not change (S40)', async () => {
  const w = setup();
  w.disk = 'enc:{"speech-api":"OLD"}';
  w.failDecrypt = true;
  await w.vault.refresh();
  const ask = (next) => mustAsk({ saved: 'http://a.test', next, hasSaved: w.vault.value()['speech-api'], known: w.vault.known(), typed: false });
  assert.equal(ask('http://b.test'), true);
  assert.equal(ask('http://a.test/v1'), false);
  w.failDecrypt = false;
  await w.vault.refresh();
  assert.equal(ask('http://b.test'), true);
});

test('a whole value may replace or delete a file that cannot be read', async () => {
  const w = setup();
  w.disk = 'garbage';
  await w.vault.replace({ a: '1' });
  assert.equal(w.disk, 'enc:{"a":"1"}');
  w.disk = 'garbage';
  await w.vault.replace(null);
  assert.equal(w.disk, null);
  assert.equal(w.vault.known(), true);
});

// ---- S43: Ai-01 and `npm run doctor` share the file ----
test('a save waits for another process, then keeps what it wrote', async () => {
  const w = setup();
  w.disk = 'enc:{"hub":"OLD"}';
  w.files.set('x.lock-2-aa', '');
  w.onSleep = () => { if (w.slept === 3) { w.disk = 'enc:{"hub":"NEW"}'; w.files.delete('x.lock-2-aa'); } };
  await w.vault.update(put('chatgpt', 'C'));
  assert.equal(w.disk, 'enc:{"hub":"NEW","chatgpt":"C"}');
  assert.deepEqual([...w.files.keys()], ['x']);
});

test('a lock that is never let go fails the save; those left behind are cleared', async () => {
  const w = setup({ waitMs: 100 });
  w.files.set('x.lock-2-aa', '');
  await assert.rejects(w.vault.update(put('a', '1')), /Another Ai-01/);
  assert.deepEqual([...w.files.keys()], ['x.lock-2-aa']); // nothing saved, its own claim taken back
  w.files.clear();
  w.files.set('x.lock-3-bb', ''); // a process that is gone
  w.files.set('x.lock-1-cc', ''); // this one, from before
  w.files.set('y.lock-2-dd', ''); // another file's
  await w.vault.update(put('a', '1'));
  assert.deepEqual([...w.files.keys()].sort(), ['x', 'y.lock-2-dd']);
});

test('clearing an abandoned lock never removes one that another process just took (S44)', async () => {
  const w = setup({ waitMs: 100 });
  w.files.set('x.lock', '3'); // S43's lock, then today's, of a process that is gone
  w.files.set('x.lock-3-aa', '');
  const taken = () => { w.files.set('x.lock', '2'); w.files.set('x.lock-2-bb', ''); }; // between looking and clearing
  const { readFileSync, readdirSync } = w.fs;
  w.fs.readFileSync = (f, ...rest) => { const got = readFileSync(f, ...rest); if (f === 'x.lock') taken(); return got; };
  w.fs.readdirSync = (...args) => { const got = readdirSync(...args); taken(); return got; };
  await w.vault.update(put('a', '1')).catch(() => {});
  assert.equal(w.files.get('x.lock'), '2');
  assert.equal(w.files.has('x.lock-2-bb'), true);
  assert.equal(w.files.has('x.lock-3-aa'), false);
});

test('two vaults on one file take turns', async () => {
  const a = setup();
  let inside = 0;
  const slow = { isAsyncEncryptionAvailable: async () => true, decryptStringAsync: async (b) => ({ result: String(b).slice(4), shouldReEncrypt: false }),
    encryptStringAsync: async (t) => { assert.equal(++inside, 1, 'one at a time'); for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); inside--; return Buffer.from(`enc:${t}`); } };
  const make = (pid) => createVault({ file: () => 'x', storage: slow, fs: a.fs, empty: {}, encode: JSON.stringify, decode: JSON.parse, pid, running: () => true, sleep: async (ms) => { for (let i = 0; i < ms; i++) await new Promise((r) => setImmediate(r)); } });
  const all = [make(1), make(1), make(2)]; // two in one process, one in another
  await Promise.all(all.flatMap((v, i) => [0, 1, 2, 3].map((n) => v.update(put(`${i}-${n}`, 'x')))));
  assert.equal(Object.keys(JSON.parse(a.disk.slice(4))).length, 12);
});

test('a disk error is not "nothing saved" (S44)', async () => {
  for (const code of ['EIO', 'EPERM', 'EACCES', 'EBUSY']) {
    const w = setup();
    w.disk = 'enc:{"speech-api":"OLD"}';
    w.readError = code;
    await w.vault.refresh();
    assert.equal(w.vault.known(), false, code);
    assert.equal(mustAsk({ saved: 'http://a.test', next: 'http://b.test', hasSaved: w.vault.value()['speech-api'], known: w.vault.known(), typed: false }), true);
    await assert.rejects(w.vault.update(put('hub', 'T')));
    assert.equal(w.disk, 'enc:{"speech-api":"OLD"}');
  }
});

test('real processes saving at once, with abandoned locks in the way, lose nothing', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai01-vault-'));
  const script = `
    const { createVault } = require(${JSON.stringify(require.resolve('../src/core/vault.js'))});
    const fs = require('fs'); const file = ${JSON.stringify(path.join(dir, 'keys.bin'))};
    const pause = () => new Promise((r) => setImmediate(r));
    const storage = { isAsyncEncryptionAvailable: async () => true,
      encryptStringAsync: async (t) => { await pause(); return Buffer.from(t); },
      decryptStringAsync: async (b) => { await pause(); return { result: String(b), shouldReEncrypt: false }; } };
    const vault = createVault({ file: () => file, storage, fs, empty: {}, encode: JSON.stringify, decode: JSON.parse, waitMs: 30000 });
    // what a process that was stopped leaves behind (the first name is S43's)
    const left = () => { for (const name of ['.lock', '.lock-1073741820-' + Math.random()]) try { fs.writeFileSync(file + name, '1073741820', { flag: 'wx' }); } catch {} };
    (async () => { for (let i = 0; i < 25; i++) { left(); await vault.update((v) => ({ ...v, [process.argv[1] + i]: 'x' })); } })().catch((e) => { console.error(e); process.exit(1); });
  `;
  try {
    await Promise.all(['a', 'b', 'c'].map((name) => new Promise((resolve, reject) => {
      execFile(process.execPath, ['-e', script, name], (error, _out, err) => (error ? reject(new Error(err)) : resolve()));
    })));
    assert.equal(Object.keys(JSON.parse(fs.readFileSync(path.join(dir, 'keys.bin'), 'utf8'))).length, 75);
    assert.deepEqual(fs.readdirSync(dir).filter((f) => f !== 'keys.bin.lock' && !f.includes('1073741820')), ['keys.bin']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// ---- S45: the minor findings from the review of S44 ----
const refuse = (code) => { throw Object.assign(new Error(code), { code }); };
const isClaim = (f) => f.includes('.lock-');

test('a retry for the lock uses a new name: Windows may still refuse the old one (S45)', async () => {
  const w = setup();
  const used = new Set();
  const { writeFileSync } = w.fs;
  w.fs.writeFileSync = (f, b) => { if (isClaim(f)) { if (used.has(f)) refuse('EPERM'); used.add(f); if (used.size < 3) w.files.set('x.lock-2-aa', ''); } writeFileSync(f, b); };
  w.onSleep = () => w.files.delete('x.lock-2-aa'); // another process claims at the same moment, twice
  await w.vault.update(put('a', '1'));
  assert.equal(w.disk, 'enc:{"a":"1"}');
  assert.equal(used.size, 3);
});

test('a new secret is in use only when its save is over (S45)', async () => {
  for (const save of [(v) => v.update(put('a', 'NEW')), (v) => v.replace({ a: 'NEW' })]) {
    const w = setup();
    await w.vault.update(put('a', 'OLD'));
    const seen = [];
    const look = () => seen.push(w.vault.value().a);
    const { rmSync } = w.fs;
    let refusals = 3;
    w.fs.rmSync = (f) => { look(); if (isClaim(f) && refusals-- > 0) refuse('EPERM'); rmSync(f); };
    w.onSleep = look;
    await save(w.vault);
    assert.ok(seen.length);
    assert.deepEqual([...new Set(seen)], ['OLD']);
    assert.equal(w.vault.value().a, 'NEW');
  }
});

test('a claim that cannot be deleted is tried again until it is gone, and holds up nothing here (S45)', async () => {
  const jobs = [];
  const w = setup({ later: (job) => jobs.push(job) });
  const { rmSync } = w.fs;
  let open = true;
  w.fs.rmSync = (f) => { if (isClaim(f) && open) refuse('EPERM'); rmSync(f); };
  await w.vault.update(put('a', '1'));
  await w.vault.update(put('b', '2'));
  assert.equal(w.disk, 'enc:{"a":"1","b":"2"}');
  assert.ok([...w.files.keys()].some(isClaim));
  for (const job of jobs.splice(0)) job(); // still open: each asks for another turn
  assert.ok(jobs.length);
  open = false;
  for (const job of jobs.splice(0)) job();
  assert.deepEqual([...w.files.keys()], ['x']);
  assert.equal(jobs.length, 0);
});

test('deleting the file is tried again while another program has it open (S45)', async () => {
  const w = setup();
  await w.vault.replace({ a: '1' });
  const { rmSync } = w.fs;
  let refusals = 3;
  w.fs.rmSync = (f) => { if (f === 'x' && refusals-- > 0) refuse('EBUSY'); rmSync(f); };
  await w.vault.replace(null);
  assert.equal(w.disk, null);
  assert.deepEqual(w.vault.value(), {});
});

// ---- S46: what the review of S45 left ----
test('another process does not wait for a lock that is let go but cannot be deleted (S46)', async () => {
  const w = setup({ later: () => {} });
  const { rmSync } = w.fs;
  w.fs.rmSync = (f) => { if (f.startsWith('x.lock-1-')) refuse('EPERM'); rmSync(f); };
  await w.vault.update(put('a', '1'));
  assert.ok([...w.files.keys()].some(isClaim));
  const other = setup({ pid: 2, running: () => true, waitMs: 100 }); // the doctor, on the same disk
  for (const name of ['readFileSync', 'writeFileSync', 'readdirSync', 'renameSync', 'rmSync', 'unlinkSync']) other.fs[name] = w.fs[name];
  await other.vault.update(put('b', '2'));
  assert.equal(w.disk, 'enc:{"a":"1","b":"2"}');
  assert.equal(other.slept, undefined);
});

test('a claim in use holds, whatever markers of other claims say (S46)', async () => {
  const w = setup({ waitMs: 100 });
  w.files.set('x.lock-2-aa', '');
  w.files.set('x.free-2-bb', ''); // its claim is gone: cleared
  await assert.rejects(w.vault.update(put('a', '1')), /Another Ai-01/);
  assert.deepEqual([...w.files.keys()], ['x.lock-2-aa']);
  w.files.set('x.free-2-aa', '');
  await w.vault.update(put('a', '1'));
  await w.vault.update(put('a', '2'));
  assert.deepEqual([...w.files.keys()], ['x']);
});

test('a save that waits in vain leaves no files and no timers (S46)', async () => {
  const jobs = [];
  const w = setup({ waitMs: 500, later: (job) => jobs.push(job) });
  const { rmSync } = w.fs;
  w.fs.rmSync = (f) => { if (isClaim(f)) refuse('EPERM'); rmSync(f); };
  w.files.set('x.lock-2-aa', '');
  await assert.rejects(w.vault.update(put('a', '1')), /Another Ai-01/);
  assert.deepEqual([...w.files.keys()], ['x.lock-2-aa']);
  assert.equal(jobs.length, 0);
});

test('all that cannot be deleted shares one timer, which slows down (S46)', async () => {
  const jobs = [];
  const waits = [];
  const w = setup({ later: (job, ms) => { jobs.push(job); waits.push(ms); } });
  const { rmSync } = w.fs;
  let open = true;
  w.fs.rmSync = (f) => { if (isClaim(f) && open) refuse('EACCES'); rmSync(f); };
  for (const id of ['a', 'b', 'c']) await w.vault.update(put(id, '1'));
  assert.equal(jobs.length, 1);
  for (let i = 0; i < 9; i++) jobs.shift()();
  assert.deepEqual(waits, [250, 500, 1000, 2000, 4000, 8000, 10000, 10000, 10000, 10000]);
  open = false;
  jobs.shift()();
  assert.equal(jobs.length, 0);
  assert.deepEqual([...w.files.keys()], ['x']);
});
