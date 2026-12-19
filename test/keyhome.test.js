const test = require('node:test');
const assert = require('node:assert');
const { server, sameServer, mustAsk, say, saveBoth } = require('../src/core/keyhome');

test('keyhome: another path, case, default port or ws for http is the same server', () => {
  assert.ok(sameServer('https://api.x.ai/v1', ' https://API.x.ai:443/v2/ '));
  assert.ok(sameServer('http://192.168.1.71:3300', 'ws://192.168.1.71:3300/ws'));
  assert.ok(sameServer('', ''));
});

test('keyhome: another host, port or scheme is another server', () => {
  const saved = 'https://api.openai.com/v1';
  for (const next of ['https://api.openai.com.evil.test/v1', 'https://api.openai.com@evil.test/v1',
    'http://api.openai.com/v1', 'https://api.openai.com:8443/v1',
    'https://api-openai.com/v1']) {
    assert.equal(sameServer(saved, next), false, next);
  }
});

test('keyhome: an address that cannot be read never matches another one', () => {
  for (const bad of ['http:', 'http://', 'localhost:8080/v1', 'file:///c:/x', 'nonsense', '']) {
    assert.equal(server(bad), null, bad);
    assert.equal(sameServer('http://localhost:8080/v1', bad), false, bad);
    assert.equal(sameServer(bad, 'http://localhost:8080/v1'), false, bad);
  }
  assert.equal(sameServer('http:', 'http://'), false);
});

test('keyhome: the key is asked for only when one is saved, none is typed and the server changed', () => {
  const moved = { saved: 'http://a.test', next: 'http://b.test' };
  assert.equal(mustAsk({ ...moved, hasSaved: true, typed: false }), true);
  assert.equal(mustAsk({ ...moved, hasSaved: true, typed: true }), false);
  assert.equal(mustAsk({ ...moved, hasSaved: false, typed: false }), false);
  assert.equal(mustAsk({ saved: 'http://a.test', next: 'http://a.test/v1', hasSaved: true, typed: false }), false);
});

test('keyhome: what it says names the secret, and removing it only where that is possible', () => {
  assert.match(say('token'), /Type the token again\.$/);
  assert.match(say('key', true), /Type the key again, or remove the saved one first\.$/);
});

// S45: the address and its secret are saved together or not at all.
const pair = (over = {}) => {
  const d = { address: 'old', secret: 'old', steps: [] };
  const step = (name, act) => () => { d.steps.push(name); return act(); };
  d.run = () => saveBoth({
    settings: step('settings', over.settings || (() => { d.address = 'new'; })),
    secret: step('secret', over.secret || (async () => { d.secret = 'new'; })),
    undo: step('undo', over.undo || (() => { d.address = 'old'; })),
  });
  return d;
};

test('keyhome: the settings are written before the secret (S45)', async () => {
  const d = pair();
  await d.run();
  assert.deepEqual(d, { ...d, address: 'new', secret: 'new', steps: ['settings', 'secret'] });
});

test('keyhome: settings that cannot be written leave the secret alone (S45)', async () => {
  for (const settings of [() => false, () => { throw new Error('EBUSY'); }]) {
    const d = pair({ settings });
    await assert.rejects(d.run(), /nothing was changed/);
    assert.deepEqual(d, { ...d, address: 'old', secret: 'old', steps: ['settings', 'undo'] });
  }
});

test('keyhome: a secret that cannot be saved puts the old settings back, and says so when it cannot (S45)', async () => {
  const secret = async () => { throw new Error('LOCKED'); };
  const d = pair({ secret });
  await assert.rejects(d.run(), /^Error: LOCKED$/);
  assert.equal(d.address, 'old');
  await assert.rejects(pair({ secret, undo: () => false }).run(), /LOCKED.*put back/);
});
