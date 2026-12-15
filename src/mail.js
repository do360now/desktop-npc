// Email (E2): the mailbox settings, the transport options and the one send function. Node
// only, no Electron: main.js hands in nodemailer's createTransport, the settings, the
// password (from mail.bin) and the contacts, so tests run with a fake transport.
//
// The promises it keeps:
// - Everything about the mailbox is a user setting; nothing real is built in.
// - Always encrypted: SSL/TLS on connect, or STARTTLS with requireTLS. Certificates are
//   always checked (rejectUnauthorized is never set).
// - send() takes a contact id, never an address, and looks the address up itself. It holds
//   no approval rule: the chat flow (E4), and later an alert, each make their own.
// - A result is a fixed sentence and a class (sent, auth, network, tls, refused, setup). The
//   log gets the class and the contact id only: never a password, an address or what the
//   server said.
const Contacts = require('./core/contacts.js');

const MODES = ['ssl', 'starttls'];
const DEFAULT_PORT = 465;
const DEFAULT_FROM_NAME = 'Ai-01';
const FROM_NAME_MAX = 60;
const SUBJECT_MAX = 200; // E3 keeps a draft's own subject shorter

const SAY = Object.freeze({
  auth: "I couldn't send it: the mail login was refused.",
  network: "I couldn't send it: the mail server couldn't be reached.",
  tls: "I couldn't send it: the connection wasn't secure.",
  refused: "I couldn't send it: the mail server refused it.",
  contact: "I couldn't send it: that contact isn't on the list.",
  setup: "Email isn't set up yet: tray > Email > Email settings.",
  noSafeStorage: "I can't keep a mail password safely on this computer.",
});

const TEST = Object.freeze({
  subject: 'Ai-01 test email',
  text: 'This is a test email from Ai-01. If you can read it, Ai-01 can send email from this mailbox.',
});

const oneLine = (s) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();

// mail.json as read from disk. No password is ever in it.
function normalizeSettings(data) {
  const d = data && typeof data === 'object' ? data : {};
  const host = oneLine(d.host).toLowerCase();
  const port = Number(d.port);
  const name = oneLine(d.fromName).replace(/["<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, FROM_NAME_MAX).trim();
  const text = (v) => (typeof v === 'string' ? v : '');
  return {
    host: /^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/.test(host) ? host : '',
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : DEFAULT_PORT,
    mode: MODES.includes(d.mode) ? d.mode : 'ssl',
    login: oneLine(d.login).slice(0, 254),
    from: Contacts.cleanAddress(text(d.from)),
    fromName: name || DEFAULT_FROM_NAME,
    stamp: /^[\w-]{1,40}$/.test(text(d.stamp)) ? d.stamp : '', // a new one with every new password
    verified: text(d.verified).slice(0, 400), // the fingerprint a test send passed with
  };
}

const complete = (s) => Boolean(s && s.host && s.port && MODES.includes(s.mode) && s.login && s.from);
// What a test send vouches for: the server, the login, the From and the password (its stamp).
const fingerprint = (s) => JSON.stringify([s.host, s.port, s.mode, s.login, s.from, s.stamp]);
// Email is on only when every field is filled, a password is saved, and a test send passed
// with exactly these settings.
const ready = (s, hasPassword) => complete(s) && Boolean(hasPassword) && Boolean(s.stamp) && s.verified === fingerprint(s);

function transportOptions(s, password) {
  const ssl = s.mode !== 'starttls';
  return {
    host: s.host,
    port: s.port,
    secure: ssl, // TLS from the first byte
    requireTLS: !ssl, // STARTTLS or nothing: never on in the clear
    auth: { user: s.login, pass: password },
    tls: { minVersion: 'TLSv1.2', servername: s.host },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000,
    disableFileAccess: true,
    disableUrlAccess: true,
    logger: false,
    debug: false,
  };
}

// Keep the password only where the system really encrypts it: Windows (DPAPI) and the Mac
// (Keychain) when encryption is available; on Linux only with a real keyring behind it.
const LINUX_KEYRINGS = ['gnome_libsecret', 'kwallet', 'kwallet5', 'kwallet6'];
function passwordStorable({ available, backend, platform } = {}) {
  if (!available) return false;
  if (platform === 'win32' || platform === 'darwin') return true;
  if (platform === 'linux') return LINUX_KEYRINGS.includes(backend);
  return false;
}

// The class of a failure, from its code. nodemailer gives a socket error the code ESOCKET
// whatever caused it (a bad certificate included), so for that code the message is read
// too, to tell a TLS failure from an unreachable server. What the error says is never
// passed on.
const TLS_WORDS = /certificate|self[- ]signed|\bcert\b|\bssl\b|\btls\b|wrong version number|handshake|altname|unable to (?:verify|get)/i;
const NETWORK = ['ECONNECTION', 'ETIMEDOUT', 'EDNS', 'ECONNREFUSED', 'ENOTFOUND', 'ECONNRESET', 'EPIPE', 'EHOSTUNREACH', 'ENETUNREACH', 'EAI_AGAIN', 'ESOCKET', 'EPROTOCOL'];
function classify(error) {
  const code = String((error && error.code) || '');
  const response = Number(error && error.responseCode);
  if (code === 'EAUTH' || code === 'ENOAUTH') return 'auth';
  if (code === 'ETLS' || /CERT|^ERR_TLS|^ERR_SSL|SIGNATURE|^UNABLE_TO/.test(code)) return 'tls';
  if (code === 'ESOCKET' && (TLS_WORDS.test(String((error && error.message) || '')) || (error && error.reason))) return 'tls';
  if (code === 'EENVELOPE' || code === 'EMESSAGE' || (response >= 400 && response < 600 && !NETWORK.includes(code))) return 'refused';
  return 'network';
}

// Only what a picture or a file needs: no path or URL for nodemailer to read on its own.
function cleanAttachments(list) {
  if (!Array.isArray(list)) return undefined;
  const out = list
    .filter((a) => a && typeof a === 'object' && (typeof a.content === 'string' || Buffer.isBuffer(a.content)))
    .map((a) => ({
      filename: oneLine(a.filename).slice(0, 120) || 'attachment',
      content: a.content,
      ...(typeof a.contentType === 'string' && /^[\w.+-]+\/[\w.+-]+$/.test(a.contentType) ? { contentType: a.contentType } : {}),
    }));
  return out.length ? out : undefined;
}

// send({ to: contactId, subject, text, attachments? }) -> { ok, class, say }.
function createSender({ createTransport, getSettings, getPassword, getContacts, log = () => {} }) {
  async function send({ to, subject, text, attachments } = {}) {
    const id = typeof to === 'string' && /^c\d{1,4}$/.test(to) ? to : '';
    const contact = id ? (getContacts() || []).find((c) => c && c.id === id) : null;
    if (!contact || !Contacts.isAddress(contact.address)) {
      log(`[mail] refused ${id || '-'}`);
      return { ok: false, class: 'refused', say: SAY.contact };
    }
    const settings = normalizeSettings(getSettings());
    const password = getPassword();
    if (!complete(settings) || typeof password !== 'string' || !password) return { ok: false, class: 'setup', say: SAY.setup };
    let transport = null;
    let cls;
    try {
      transport = createTransport(transportOptions(settings, password));
      await transport.sendMail({
        from: { name: settings.fromName, address: settings.from },
        to: [{ name: contact.name, address: contact.address }],
        subject: oneLine(subject).slice(0, SUBJECT_MAX),
        text: String(text == null ? '' : text),
        attachments: cleanAttachments(attachments),
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      cls = 'sent';
    } catch (error) {
      cls = classify(error);
    } finally {
      try { transport?.close(); } catch { /* closing is best effort */ }
    }
    log(`[mail] ${cls} ${contact.id}`);
    return cls === 'sent' ? { ok: true, class: cls, say: `Sent to ${contact.name}.` } : { ok: false, class: cls, say: SAY[cls] };
  }
  return { send };
}

module.exports = {
  MODES, DEFAULT_PORT, DEFAULT_FROM_NAME, SAY, TEST,
  normalizeSettings, complete, fingerprint, ready, transportOptions, passwordStorable, classify, createSender,
};
