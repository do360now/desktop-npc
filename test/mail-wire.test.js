// E2: the real nodemailer against local servers on 127.0.0.1, never a real mailbox. The
// certificate in fixtures/tls is a self-signed one made for these tests (CN=localhost):
// it must be refused, since certificates are always checked.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const tls = require('node:tls');
const path = require('node:path');
const nodemailer = require('nodemailer');
const Mail = require('../src/mail.js');

const PASSWORD = 'wire-test-password-9f3k';
const CONTACTS = [{ id: 'c1', name: 'Test', address: 'test@example.org' }];
const fixture = (f) => fs.readFileSync(path.join(__dirname, 'fixtures', 'tls', f));

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

async function sendVia(port, mode) {
  const logs = [];
  const { send } = Mail.createSender({
    createTransport: nodemailer.createTransport,
    getSettings: () => ({ host: 'localhost', port, mode, login: 'me@example.com', from: 'me@example.com', fromName: 'Ai-01', stamp: 's1' }),
    getPassword: () => PASSWORD,
    getContacts: () => CONTACTS,
    log: (line) => logs.push(line),
  });
  const r = await send({ to: 'c1', subject: 'hello', text: 'body' });
  return { r, logs };
}

test('E2 wire: a self-signed certificate is refused as not secure, before any login', async () => {
  const seen = [];
  const server = tls.createServer({ key: fixture('selfsigned-key.pem'), cert: fixture('selfsigned-cert.pem') }, (socket) => {
    socket.on('data', (d) => seen.push(String(d)));
    socket.on('error', () => {});
    socket.write('220 localhost ESMTP\r\n');
  });
  server.on('tlsClientError', () => {});
  const port = await listen(server);
  try {
    const { r, logs } = await sendVia(port, 'ssl');
    assert.equal(r.ok, false);
    assert.equal(r.class, 'tls');
    assert.equal(r.say, "I couldn't send it: the connection wasn't secure.");
    assert.deepEqual(logs, ['[mail] tls c1']);
    assert.ok(!seen.join('').includes(PASSWORD));
  } finally {
    server.close();
  }
});

test('E2 wire: STARTTLS mode never logs in over a server that offers no STARTTLS', async () => {
  const seen = [];
  const server = net.createServer((socket) => {
    socket.on('error', () => {});
    socket.write('220 localhost ESMTP\r\n');
    socket.on('data', (d) => {
      const line = String(d);
      seen.push(line);
      if (/^EHLO/i.test(line)) socket.write('250-localhost\r\n250 AUTH PLAIN LOGIN\r\n');
      else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n');
      else socket.write('250 OK\r\n');
    });
  });
  const port = await listen(server);
  try {
    const { r } = await sendVia(port, 'starttls');
    assert.equal(r.ok, false);
    assert.equal(r.class, 'tls');
    const all = seen.join('');
    assert.ok(!/AUTH/i.test(all), all);
    assert.ok(!all.includes(PASSWORD));
    assert.ok(!all.includes(Buffer.from(PASSWORD).toString('base64')));
  } finally {
    server.close();
  }
});

test('E2 wire: SSL/TLS mode against a plain server sends no password in the clear', async () => {
  const seen = [];
  const server = net.createServer((socket) => {
    socket.on('error', () => {});
    socket.on('data', (d) => seen.push(d));
    socket.write('220 localhost ESMTP\r\n');
  });
  const port = await listen(server);
  try {
    const { r } = await sendVia(port, 'ssl');
    assert.equal(r.ok, false);
    assert.ok(['tls', 'network'].includes(r.class), r.class);
    assert.ok(!Buffer.concat(seen).toString('latin1').includes(PASSWORD));
  } finally {
    server.close();
  }
});

test('E2 wire: nothing listening is "couldn\'t be reached"', async () => {
  const server = net.createServer();
  const port = await listen(server);
  await new Promise((resolve) => server.close(resolve)); // the port is free again: nobody answers
  const { r, logs } = await sendVia(port, 'ssl');
  assert.equal(r.class, 'network');
  assert.equal(r.say, "I couldn't send it: the mail server couldn't be reached.");
  assert.deepEqual(logs, ['[mail] network c1']);
});
