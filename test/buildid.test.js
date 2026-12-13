const test = require('node:test');
const assert = require('node:assert/strict');
const { make, clean, describe } = require('../src/core/buildid.js');

test('a stamp is made from git output', () => {
  const now = new Date('2026-12-13T12:00:00Z');
  assert.deepEqual(make('850b8b8\n', '', now), { commit: '850b8b8', dirty: false, built: '2026-12-13T12:00:00.000Z' });
  assert.deepEqual(make('850B8B8', ' M src/main.js\n', now), { commit: '850b8b8', dirty: true, built: '2026-12-13T12:00:00.000Z' });
  assert.equal(make('fatal: not a git repository', ''), null);
  assert.equal(make('', ''), null);
  assert.equal(make(undefined, undefined), null);
});

test('a stamp read from a file is checked before it is shown', () => {
  assert.deepEqual(clean({ commit: '850b8b8', dirty: false, built: 'x' }), { commit: '850b8b8', dirty: false, built: 'x' });
  assert.deepEqual(clean({ commit: '850b8b8' }), { commit: '850b8b8', dirty: false, built: '' });
  for (const bad of [null, undefined, 'x', 7, {}, { commit: 'zzzzzzz' }, { commit: '<b>850b8b8</b>' }, { commit: '85' }]) assert.equal(clean(bad), null);
});

test('the build is described with its version and commit', () => {
  assert.equal(describe('0.9.0', { commit: '850b8b8', dirty: false }), '0.9.0, commit 850b8b8');
  assert.equal(describe('0.9.0', { commit: '850b8b8', dirty: true }), '0.9.0, commit 850b8b8 with uncommitted changes');
  assert.equal(describe('0.9.0', null), '0.9.0, commit unknown');
  assert.equal(describe('0.9.0', { commit: 'not a commit' }), '0.9.0, commit unknown');
});
