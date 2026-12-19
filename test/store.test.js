const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { writeJson } = require('../src/store.js');

// A real folder; disk is the real fs with some steps replaced.
function withFile(run) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai01-store-'));
  const file = path.join(dir, 'brain.json');
  try {
    fs.writeFileSync(file, '{"old":true}');
    run(file, () => JSON.parse(fs.readFileSync(file, 'utf8')), () => fs.readdirSync(dir));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const refuse = (code) => { throw Object.assign(new Error(code), { code }); };

test('settings are written whole, with nothing left beside them', () => withFile((file, read, names) => {
  writeJson(file, { a: 1 });
  assert.deepEqual(read(), { a: 1 });
  assert.deepEqual(names(), ['brain.json']);
}));

test('a full disk leaves the old settings whole, and throws (S46)', () => withFile((file, read, names) => {
  const disk = { ...fs, writeFileSync: (f, text) => { fs.writeFileSync(f, text.slice(0, 3)); refuse('ENOSPC'); } };
  assert.throws(() => writeJson(file, { a: 1 }, disk), /ENOSPC/);
  assert.deepEqual(read(), { old: true });
  assert.deepEqual(names(), ['brain.json']);
}));

test('a swap Windows refuses still saves the settings (S46)', () => withFile((file, read, names) => {
  writeJson(file, { a: 1 }, { ...fs, renameSync: () => refuse('EPERM') });
  assert.deepEqual(read(), { a: 1 });
  assert.deepEqual(names(), ['brain.json']);
}));

test('voice.json and brain.json are written this way (S46)', () => {
  const main = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
  for (const name of ['voiceFile', 'brainFile']) {
    assert.ok(main.includes(`writeJson(${name}(), cfg)`));
    assert.ok(!main.includes(`writeFileSync(${name}()`));
  }
});
