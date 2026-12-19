// The privacy rules must run in the ordinary Node suite without loading Electron.
const test = require('node:test');
const assert = require('node:assert/strict');
const { draft, secret, login, sensitive, sensitiveDiagnostic } = require('../scripts/smoke-email-fixture.cjs');

test('email smoke rejects subject and body leaks independently, including excerpts', () => {
  for (let i = 1; i <= 4; i++) {
    const { subject, body } = draft(i);
    assert.ok(sensitiveDiagnostic('subject: ' + subject));
    assert.ok(sensitiveDiagnostic(JSON.stringify({ text: body })));
    assert.ok(sensitiveDiagnostic('Build ' + i));
  }
  for (const fragment of ['ai01-smoke-subject', 'ai01-smoke-body', 'Hello Ann', 'The build is ready']) {
    assert.ok(sensitiveDiagnostic(fragment));
  }
});

test('email smoke allows the redacted instruction only in the mock request', () => {
  const prompt = 'Write an email to Ann. Tell her the build is ready, ask [address]';
  assert.equal(sensitive(prompt), false);
  assert.equal(sensitiveDiagnostic(prompt), true);
  for (const value of ['ann@example.invalid', secret, login]) {
    assert.ok(sensitive(value));
    assert.ok(sensitiveDiagnostic(value));
  }
});

test('email smoke accepts draft and transport metadata in diagnostics', () => {
  const log = '[email] draft e3 for c1\n[mail] sent c1\n[bus] email {"ok":true,"class":"sent"}';
  assert.equal(sensitiveDiagnostic(log), false);
  assert.equal(sensitiveDiagnostic('OS build 26100'), false);
});
