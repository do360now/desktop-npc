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
    existsSync: (f) => files.has(f),
    readFileSync: (f) => (files.has(f) ? Buffer.from(files.get(f)) : fail('ENOENT')),
    writeFileSync: (f, b, o) => { if (o?.flag === 'wx' && files.has(f)) fail('EEXIST'); files.set(f, String(b)); },
    renameSync: (from, to) => { files.set(to, files.get(from)); files.delete(from); w.writes++; },
    rmSync: (f) => { files.delete(f); },
    statSync: () => ({ mtimeMs: w.mtime ?? Date.now() }),
  };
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
  w.files.set('x.lock', '2');
  w.onSleep = () => { if (w.slept === 3) { w.disk = 'enc:{"hub":"NEW"}'; w.files.delete('x.lock'); } };
  await w.vault.update(put('chatgpt', 'C'));
  assert.equal(w.disk, 'enc:{"hub":"NEW","chatgpt":"C"}');
  assert.deepEqual([...w.files.keys()], ['x']);
});

test('a lock that is never let go fails the save; one left behind is cleared', async () => {
  const w = setup({ waitMs: 100 });
  w.files.set('x.lock', '2');
  await assert.rejects(w.vault.update(put('a', '1')), /Another Ai-01/);
  assert.equal(w.disk, null);
  assert.equal(w.files.get('x.lock'), '2');
  for (const left of ['3', '1']) { // a process that is gone, or this one
    w.files.set('x.lock', left);
    await w.vault.update(put('a', left));
    assert.equal(w.vault.value().a, left);
  }
  w.files.set('x.lock', '');
  await assert.rejects(w.vault.update(put('a', '1')), /Another Ai-01/); // perhaps just being made
  w.mtime = 0;
  await w.vault.update(put('a', '1'));
  assert.equal(w.files.has('x.lock'), false);
});

test('two real processes saving at once lose nothing', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai01-vault-'));
  const script = `
    const { createVault } = require(${JSON.stringify(require.resolve('../src/core/vault.js'))});
    const pause = () => new Promise((r) => setImmediate(r));
    const storage = { isAsyncEncryptionAvailable: async () => true,
      encryptStringAsync: async (t) => { await pause(); return Buffer.from(t); },
      decryptStringAsync: async (b) => { await pause(); return { result: String(b), shouldReEncrypt: false }; } };
    const vault = createVault({ file: () => ${JSON.stringify(path.join(dir, 'keys.bin'))}, storage, fs: require('fs'), empty: {}, encode: JSON.stringify, decode: JSON.parse, waitMs: 30000 });
    (async () => { for (let i = 0; i < 25; i++) await vault.update((v) => ({ ...v, [process.argv[1] + i]: 'x' })); })().catch((e) => { console.error(e); process.exit(1); });
  `;
  try {
    await Promise.all(['a', 'b'].map((name) => new Promise((resolve, reject) => {
      execFile(process.execPath, ['-e', script, name], (error, _out, err) => (error ? reject(new Error(err)) : resolve()));
    })));
    assert.equal(Object.keys(JSON.parse(fs.readFileSync(path.join(dir, 'keys.bin'), 'utf8'))).length, 50);
    assert.deepEqual(fs.readdirSync(dir), ['keys.bin']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
