// Email on demand (E3): what an email request looks like, who it is for, what the drafting
// brain may see, and what a draft must be. Pure logic, no Electron. Loads with require()
// and with a <script> tag.
//
// The promises it keeps:
// - Only text the user typed or said can ask for an email: every other event kind gives null.
// - The recipient is a contact from the list, found before any model is called. A name not
//   on the list is refused with a fixed sentence that never repeats an address.
// - The drafting brain gets the contact's name and the request, with every email address
//   replaced by [address]. Nothing from the model is read for an address.
// - A draft is a one-line subject (at most 120 characters) and a plain body (at most 4000),
//   with the sign-off added here, never by the model.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcEmail = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const SUBJECT_MAX = 120;
  const BODY_MAX = 4000;
  const BAD_DRAFT = 'My draft came out wrong. Ask me again?';

  const SAY = Object.freeze({
    off: "Email isn't set up yet: tray > Email > Email settings.",
    what: (name) => `What should the email to ${name} say? For example: "email ${name} that the build is up".`,
    ready: (name) => `Draft ready for ${name}.`,
  });

  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const key = (s) => clean(s).toLowerCase();

  // ---- the request ----
  const MAIL = '(?:e-?mail|mail)';
  const PLAIN = new RegExp(`^(?:/email|${MAIL})\\s+(\\S[\\s\\S]*)$`, 'i'); // email Ann that ...
  const TO = new RegExp(`^(?:send|write)\\s+an?\\s+${MAIL}\\s+to\\s+(\\S[\\s\\S]*)$`, 'i'); // send an email to Ann ...
  const OBJ = new RegExp(`^send\\s+(\\S.*?)\\s+an?\\s+${MAIL}\\b[,:]?\\s*([\\s\\S]*)$`, 'i'); // send Ann an email ...
  const CONNECTOR = /^(?:that|about|saying|to say|to tell|telling|re|regarding|and say)\b|^[,:]/i;

  // Has the line the shape of an email request? { rest, explicit } (the name comes first in
  // rest) or { name, what } (send <name> an email ...); null otherwise.
  function asks(text) {
    const raw = typeof text === 'string' ? text : '';
    if (!raw.trim() || /[\r\n]/.test(raw.trim())) return null;
    const t = raw.trim().replace(/^please\s+/i, '');
    let m = OBJ.exec(t);
    if (m) return { name: clean(m[1]), what: m[2].trim() };
    m = TO.exec(t);
    if (m) return { rest: m[1].trim(), explicit: true };
    m = PLAIN.exec(t);
    if (m) return { rest: m[1].trim(), explicit: false };
    return null;
  }

  const strip = (what) => what.replace(/^[,:]\s*/, '').trim();

  // { contact, what } for a contact on the list, { unknown: name } ('' when the "name" was an
  // address) for someone who isn't, or null for an ordinary sentence.
  function match(event, contacts) {
    if (!event || (event.kind !== 'typed' && event.kind !== 'heard')) return null;
    const a = asks(event.text);
    if (!a) return null;
    const list = (Array.isArray(contacts) ? contacts : []).filter((c) => c && typeof c.name === 'string');
    if (a.name !== undefined) {
      const c = list.find((x) => key(x.name) === key(a.name));
      if (c) return { contact: c, what: strip(a.what) };
      return { unknown: a.name.includes('@') ? '' : a.name };
    }
    const rest = a.rest;
    const lower = rest.toLowerCase();
    const found = list
      .filter((c) => { const n = key(c.name); return lower.startsWith(n) && (lower.length === n.length || /[\s,:]/.test(lower[n.length])); })
      .sort((x, y) => y.name.length - x.name.length)[0];
    if (found) return { contact: found, what: strip(rest.slice(key(found.name).length)) };
    const [first, ...words] = rest.split(/\s+/);
    const name = first.replace(/[,:]+$/, '');
    const after = rest.slice(first.length).trim();
    if (name.includes('@')) return { unknown: '' };
    // "email is down today" is an ordinary sentence: an unknown name needs a request after it
    if (a.explicit || /[,:]$/.test(first) || (words.length && CONNECTOR.test(after))) return { unknown: name };
    return null;
  }

  function unknownSay(name) {
    return name
      ? `I don't have ${name} in my contacts. To add them, say "add ${name}, name@example.com", then ask me again.`
      : 'I only email people in my contacts. Add them first ("add <name>, name@example.com"), then ask me again.';
  }

  // ---- what the model sees ----
  const ADDRESS = /(?:mailto:)?<?[^\s<>]*@[^\s<>,;]*>?/gi;
  const stripAddresses = (text) => String(text == null ? '' : text).replace(ADDRESS, '[address]').replace(/\[address\],(?=\s*\[address\])/g, '[address]');

  // The text the drafting brain gets: the contact's name and the request, never an address.
  function draftPrompt({ name, what, edits, previous } = {}) {
    const lines = [`Write an email to ${clean(name)}.`, `What it should say: ${clean(what) || '(the user gave no details; write a short, friendly note)'}`];
    if (previous) {
      lines.push('', 'Your previous draft:', `Subject: ${clean(previous.subject)}`, '', String(previous.body || '').trim());
      const asked = (Array.isArray(edits) ? edits : []).map(clean).filter(Boolean);
      if (asked.length) lines.push('', 'Changes asked for:', ...asked.map((e) => `- ${e}`), 'Write the whole email again with these changes.');
    }
    return stripAddresses(lines.join('\n'));
  }

  // ---- what the model gives back ----
  function checkDraft(raw) {
    const bad = { error: BAD_DRAFT };
    if (typeof raw !== 'string') return bad;
    const from = raw.indexOf('{');
    const to = raw.lastIndexOf('}');
    if (from < 0 || to < from) return bad;
    let d;
    try { d = JSON.parse(raw.slice(from, to + 1)); } catch { return bad; }
    if (!d || typeof d !== 'object' || Array.isArray(d) || typeof d.subject !== 'string' || typeof d.body !== 'string') return bad;
    const subject = clean(d.subject);
    const body = d.body.replace(/\r\n?/g, '\n').trim();
    if (!subject || subject.length > SUBJECT_MAX || !body || body.length > BODY_MAX) return bad;
    return { subject, body };
  }

  function signOff(fromName) {
    const n = clean(fromName);
    return !n || n.toLowerCase() === 'ai-01' ? '— Ai-01' : `— Ai-01, for ${n}`;
  }
  const finish = ({ subject, body }, fromName) => ({ subject, body: `${body}\n\n${signOff(fromName)}` });

  // ---- while a draft is showing (E4) ----
  // An edit phrase redrafts; anything else is ordinary chat. "add" with an address is a
  // contact line, not an edit.
  const EDIT = /^(?:please\s+)?(?:change it\b|make it\s+\S|say\s+.+\s+instead[.!]?$|add\s+\S|(?:don't|do not)\s+mention\s+\S)/i;
  function isEdit(text) {
    const t = typeof text === 'string' ? text.trim() : '';
    if (!t || /[\r\n]/.test(t)) return false;
    if (/^(?:please\s+)?(?:add|save)\b/i.test(t) && t.includes('@')) return false;
    return EDIT.test(t);
  }

  return { SUBJECT_MAX, BODY_MAX, SAY, asks, match, unknownSay, stripAddresses, draftPrompt, checkDraft, signOff, finish, isEdit };
});
