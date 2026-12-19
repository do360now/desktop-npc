const test = require('node:test');
const assert = require('node:assert/strict');
const { createVault } = require('../src/core/vault.js');

// A fake safeStorage ("enc:" + text) and a one-file disk.
function setup(over = {}) {
  const w = { disk: null, available: true, again: false, failEncrypt: false, lines: [], copies: [] };
  const tick = () => new Promise((r) => setImmediate(r));
  const storage = {
    isAsyncEncryptionAvailable: async () => { await tick(); return w.available; },
    encryptStringAsync: async (t) => { await tick(); if (w.failEncrypt) throw new Error('no'); return Buffer.from(`enc:${t}`); },
    decryptStringAsync: async (b) => {
      await tick();
      if (!String(b).startsWith('enc:')) throw new Error('bad');
      return { result: String(b).slice(4), shouldReEncrypt: w.again };
    },
  };
  const fs = { existsSync: () => w.disk !== null, readFileSync: () => Buffer.from(w.disk), writeFileSync: (_f, b) => { w.disk = String(b); w.writes = (w.writes || 0) + 1; }, rmSync: () => { w.disk = null; },
    copyFileSync: (_f, to) => { if (w.failCopy) throw new Error('full'); w.copies.push([to, w.disk]); } };
  w.vault = createVault({ file: () => 'x', storage, fs, empty: {}, encode: JSON.stringify, decode: JSON.parse, log: (l) => w.lines.push(l), now: () => 7, ...over });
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
  await w.vault.update(() => null);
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

test('a file that was never read is copied before a save replaces it', async () => {
  const w = setup();
  w.disk = 'garbage';
  await w.vault.refresh();
  await w.vault.update(put('hub', 'T'));
  assert.deepEqual(w.copies, [['x.unreadable-7', 'garbage']]);
  assert.equal(w.disk, 'enc:{"hub":"T"}');
  await w.vault.update(put('a', '1')); // the new file is readable: no second copy
  assert.equal(w.copies.length, 1);
});

test('without that copy the save fails and the file stays', async () => {
  const w = setup();
  w.disk = 'garbage';
  w.failCopy = true;
  await assert.rejects(w.vault.update(put('hub', 'T')));
  assert.equal(w.disk, 'garbage');
  assert.deepEqual(w.vault.value(), {});
  w.failCopy = false;
  w.failEncrypt = true;
  await assert.rejects(w.vault.update(put('hub', 'T')));
  assert.deepEqual(w.copies, []);
});

test('no copy when the values were read earlier, or when the file is deleted on request', async () => {
  const w = setup();
  await w.vault.update(put('a', '1'));
  w.disk = 'garbage';
  await w.vault.update(put('b', '2'));
  assert.equal(w.disk, 'enc:{"a":"1","b":"2"}');
  const unread = setup();
  unread.disk = 'garbage';
  await unread.vault.update(() => null);
  assert.equal(unread.disk, null);
  assert.deepEqual([...w.copies, ...unread.copies], []);
});
