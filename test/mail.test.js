const { test } = require('node:test');
const assert = require('node:assert/strict');
const Mail = require('../src/mail.js');

const SETTINGS = { host: 'smtp.example.com', port: 465, mode: 'ssl', login: 'me@example.com', from: 'me@example.com', fromName: 'Ai-01', stamp: 's1' };
const CONTACTS = [{ id: 'c1', name: 'Test', address: 'test@example.org' }];
const PASSWORD = 'hunter2-secret';

// A fake nodemailer: records what it was given; sendMail does what `outcome` says.
function fakeTransport(outcome = () => ({ messageId: '<x@example.com>', response: '250 OK queued as 12345 for test@example.org' })) {
  const calls = { options: [], messages: [], closed: 0 };
  const createTransport = (options) => {
    calls.options.push(options);
    return {
      sendMail: async (message) => {
        calls.messages.push(message);
        const r = outcome(message);
        if (r instanceof Error) throw r;
        return r;
      },
      close: () => { calls.closed++; },
    };
  };
  return { calls, createTransport };
}
const err = (props, message = 'Invalid login: 535 5.7.8 Authentication failed for me@example.com with hunter2-secret') => Object.assign(new Error(message), props);

function sender(t, over = {}) {
  const logs = [];
  const s = Mail.createSender({
    createTransport: t.createTransport,
    getSettings: () => over.settings || SETTINGS,
    getPassword: () => (over.password === undefined ? PASSWORD : over.password),
    getContacts: () => over.contacts || CONTACTS,
    log: (line) => logs.push(line),
  });
  return { send: s.send, logs };
}

test('E2 settings: empty on a fresh install, except port 465 and the From name Ai-01', () => {
  assert.deepEqual(Mail.normalizeSettings(undefined), { host: '', port: 465, mode: 'ssl', login: '', from: '', fromName: 'Ai-01', stamp: '', verified: '' });
  const n = Mail.normalizeSettings({ host: ' SMTP.Example.com ', port: '587', mode: 'starttls', login: ' me ', from: 'Me@Example.COM', fromName: '  Me\nYou ', stamp: 's1', verified: 'v' });
  assert.deepEqual(n, { host: 'smtp.example.com', port: 587, mode: 'starttls', login: 'me', from: 'Me@example.com', fromName: 'Me You', stamp: 's1', verified: 'v' });
  assert.equal(Mail.normalizeSettings({ mode: 'plain' }).mode, 'ssl'); // there is no plain mode
  assert.equal(Mail.normalizeSettings({ mode: 'none' }).mode, 'ssl');
  assert.equal(Mail.normalizeSettings({ port: 0 }).port, 465);
  assert.equal(Mail.normalizeSettings({ port: 70000 }).port, 465);
  assert.equal(Mail.normalizeSettings({ from: 'not an address' }).from, '');
  assert.equal(Mail.normalizeSettings({ host: 'bad host/x' }).host, '');
  assert.equal(Mail.normalizeSettings({ fromName: '' }).fromName, 'Ai-01');
  assert.equal(Mail.normalizeSettings({ fromName: 'x'.repeat(80) }).fromName.length, 60);
  assert.equal(Mail.normalizeSettings({ fromName: '"Me" <a@b.c>' }).fromName, 'Me a@b.c'); // no quotes or brackets in a display name
});

test('E2 complete, verified, ready: email is off until the fields are filled and a test send passed with them', () => {
  assert.equal(Mail.complete(Mail.normalizeSettings({})), false);
  assert.equal(Mail.complete(SETTINGS), true);
  for (const k of ['host', 'login', 'from']) assert.equal(Mail.complete({ ...SETTINGS, [k]: '' }), false, k);
  const verified = { ...SETTINGS, verified: Mail.fingerprint(SETTINGS) };
  assert.equal(Mail.ready(verified, true), true);
  assert.equal(Mail.ready(verified, false), false); // no password saved
  assert.equal(Mail.ready(SETTINGS, true), false); // never tested
  for (const [k, v] of [['host', 'smtp2.example.com'], ['port', 587], ['mode', 'starttls'], ['login', 'x'], ['from', 'x@example.com'], ['stamp', 's2']]) {
    assert.equal(Mail.ready({ ...verified, [k]: v }, true), false, k); // any change, a new password included, needs a new test
  }
  assert.equal(Mail.ready({ ...verified, fromName: 'Other' }, true), true); // the display name alone does not
});

test('E2 transport: always encrypted, certificates always checked', () => {
  for (const mode of ['ssl', 'starttls']) {
    const o = Mail.transportOptions({ ...SETTINGS, mode, port: mode === 'ssl' ? 465 : 587 }, PASSWORD);
    assert.ok(o.secure === true || o.requireTLS === true, mode);
    assert.equal(o.ignoreTLS, undefined);
    assert.notEqual(o.tls?.rejectUnauthorized, false);
    assert.ok(!JSON.stringify(o).includes('rejectUnauthorized'), mode);
    assert.equal(o.tls.minVersion, 'TLSv1.2');
    assert.equal(o.host, 'smtp.example.com');
    assert.deepEqual(o.auth, { user: 'me@example.com', pass: PASSWORD });
    assert.equal(o.logger, false);
    assert.equal(o.debug, false);
    assert.equal(o.disableFileAccess, true);
    assert.equal(o.disableUrlAccess, true);
  }
  assert.equal(Mail.transportOptions(SETTINGS, PASSWORD).secure, true);
  const st = Mail.transportOptions({ ...SETTINGS, mode: 'starttls', port: 587 }, PASSWORD);
  assert.equal(st.secure, false);
  assert.equal(st.requireTLS, true);
  assert.equal(Mail.transportOptions({ ...SETTINGS, mode: 'plain' }, PASSWORD).secure, true); // anything else is SSL/TLS
});

test('E2 the password is kept only where the system really encrypts it', () => {
  assert.equal(Mail.passwordStorable({ available: true, platform: 'win32' }), true);
  assert.equal(Mail.passwordStorable({ available: true, platform: 'darwin' }), true);
  assert.equal(Mail.passwordStorable({ available: false, platform: 'win32' }), false);
  for (const backend of ['gnome_libsecret', 'kwallet', 'kwallet5', 'kwallet6']) {
    assert.equal(Mail.passwordStorable({ available: true, platform: 'linux', backend }), true, backend);
  }
  for (const backend of ['basic_text', 'unknown', undefined, '', 'something new']) {
    assert.equal(Mail.passwordStorable({ available: true, platform: 'linux', backend }), false, String(backend));
  }
  assert.equal(Mail.passwordStorable({ available: false, platform: 'linux', backend: 'gnome_libsecret' }), false);
  assert.equal(Mail.passwordStorable({ available: true, platform: 'freebsd' }), false);
  assert.equal(Mail.SAY.noSafeStorage, "I can't keep a mail password safely on this computer.");
});

test('E2 classify: a result class from the error code, never its text', () => {
  const cases = [
    [{ code: 'EAUTH', responseCode: 535 }, 'auth'], [{ code: 'ENOAUTH' }, 'auth'],
    [{ code: 'ECONNECTION' }, 'network'], [{ code: 'ETIMEDOUT' }, 'network'], [{ code: 'EDNS' }, 'network'],
    [{ code: 'ECONNREFUSED' }, 'network'], [{ code: 'ENOTFOUND' }, 'network'], [{ code: 'ECONNRESET' }, 'network'], [{ code: 'ESOCKET' }, 'network'],
    [{ code: 'ETLS' }, 'tls'], [{ code: 'CERT_HAS_EXPIRED' }, 'tls'], [{ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' }, 'tls'],
    [{ code: 'SELF_SIGNED_CERT_IN_CHAIN' }, 'tls'], [{ code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' }, 'tls'], [{ code: 'ERR_TLS_CERT_ALTNAME_INVALID' }, 'tls'],
    [{ code: 'EENVELOPE', responseCode: 550 }, 'refused'], [{ code: 'EMESSAGE' }, 'refused'], [{ responseCode: 554 }, 'refused'],
    [{}, 'network'], [null, 'network'],
  ];
  // nodemailer: every socket error is ESOCKET; the cause is only in the message
  assert.equal(Mail.classify(err({ code: 'ESOCKET' }, 'self-signed certificate; if the root CA is installed locally...')), 'tls');
  assert.equal(Mail.classify(err({ code: 'ESOCKET', reason: 'wrong version number' }, 'SSL routines:wrong version number')), 'tls');
  assert.equal(Mail.classify(err({ code: 'ESOCKET' }, 'connect ECONNREFUSED 127.0.0.1:465')), 'network');
  for (const [props, want] of cases) assert.equal(Mail.classify(props && err(props)), want, JSON.stringify(props));
});

test('E2 send: by contact id only, as plain text, From with its name', async () => {
  const t = fakeTransport();
  const { send, logs } = sender(t);
  const r = await send({ to: 'c1', subject: 'Build', text: 'It is up.' });
  assert.deepEqual(r, { ok: true, class: 'sent', say: 'Sent to Test.' });
  assert.equal(t.calls.messages.length, 1);
  const m = t.calls.messages[0];
  assert.deepEqual(m.from, { name: 'Ai-01', address: 'me@example.com' });
  assert.deepEqual(m.to, [{ name: 'Test', address: 'test@example.org' }]);
  assert.equal(m.subject, 'Build');
  assert.equal(m.text, 'It is up.');
  assert.equal(m.html, undefined);
  assert.equal(m.cc, undefined);
  assert.equal(m.bcc, undefined);
  assert.equal(t.calls.closed, 1);
  assert.deepEqual(logs, ['[mail] sent c1']);
});

test('E2 send refuses anything but a known contact id, before any connection', async () => {
  for (const to of ['test@example.org', 'Test', 'c9', '', null, undefined, ['c1'], { id: 'c1' }, 'c1,c2', 'c1 ']) {
    const t = fakeTransport();
    const { send, logs } = sender(t);
    const r = await send({ to, subject: 's', text: 't' });
    assert.equal(r.ok, false, String(to));
    assert.equal(r.class, 'refused');
    assert.equal(r.say, "I couldn't send it: that contact isn't on the list.");
    assert.equal(t.calls.options.length, 0, String(to));
    assert.ok(!logs.join(' ').includes('@'), String(to));
  }
});

test('E2 send without settings or a password: nothing goes out', async () => {
  for (const over of [{ settings: Mail.normalizeSettings({}) }, { password: '' }, { password: null }]) {
    const t = fakeTransport();
    const { send } = sender(t, over);
    const r = await send({ to: 'c1', subject: 's', text: 't' });
    assert.deepEqual(r, { ok: false, class: 'setup', say: "Email isn't set up yet: tray > Email > Email settings." });
    assert.equal(t.calls.options.length, 0);
  }
});

test('E2 a failed send: a fixed sentence, no password, address or server reply in the result or the log', async () => {
  const failures = [
    [err({ code: 'EAUTH', responseCode: 535, response: '535 5.7.8 auth failed hunter2-secret me@example.com' }), 'auth', 'the mail login was refused'],
    [err({ code: 'ECONNECTION' }, 'connect ECONNREFUSED smtp.example.com:465'), 'network', "the mail server couldn't be reached"],
    [err({ code: 'CERT_HAS_EXPIRED' }, 'certificate has expired for smtp.example.com'), 'tls', "the connection wasn't secure"],
    [err({ code: 'EENVELOPE', responseCode: 550, response: '550 5.1.1 <test@example.org>: Recipient address rejected' }), 'refused', 'the mail server refused it'],
  ];
  for (const [e, cls, words] of failures) {
    const t = fakeTransport(() => e);
    const { send, logs } = sender(t);
    const r = await send({ to: 'c1', subject: 's', text: 't' });
    assert.equal(r.ok, false);
    assert.equal(r.class, cls);
    assert.equal(r.say, `I couldn't send it: ${words}.`);
    const out = JSON.stringify(r) + logs.join('\n');
    for (const secret of ['hunter2', '@', 'smtp.example.com', '535', '550', 'Recipient']) assert.ok(!out.includes(secret), `${cls}: ${secret}`);
    assert.deepEqual(logs, [`[mail] ${cls} c1`]);
    assert.equal(t.calls.closed, 1);
  }
  // a transport that throws while being made, or a send that never settles into an object
  const broken = { createTransport: () => { throw err({}, 'bad options hunter2-secret'); } };
  const { send, logs } = sender(broken);
  const r = await send({ to: 'c1', subject: 's', text: 't' });
  assert.equal(r.class, 'network');
  assert.ok(!(JSON.stringify(r) + logs.join()).includes('hunter2'));
});

test('E2 a subject is one line; attachments go through without file or web access', async () => {
  const t = fakeTransport();
  const { send } = sender(t);
  await send({ to: 'c1', subject: 'a\r\nBcc: x@example.com', text: 'body', attachments: [
    { filename: 'snap.jpg', content: Buffer.from([1, 2]), contentType: 'image/jpeg', path: 'C:\\secret.txt', href: 'http://example.com/x' },
    'junk',
  ] });
  const m = t.calls.messages[0];
  assert.equal(m.subject, 'a Bcc: x@example.com');
  assert.deepEqual(m.attachments, [{ filename: 'snap.jpg', content: Buffer.from([1, 2]), contentType: 'image/jpeg' }]);
});

test('E2 the test email: a fixed message', () => {
  assert.equal(Mail.TEST.subject, 'Ai-01 test email');
  assert.match(Mail.TEST.text, /test email from Ai-01/);
  assert.ok(!Mail.TEST.text.includes('@'));
});
