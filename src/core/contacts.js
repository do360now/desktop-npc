// Email contacts (E1): the people Ai-01 may mail, kept in contacts.json in userData. Pure
// logic, no Electron: main.js hands in what touches the disk. Loads with require() and
// with a <script> tag (after courier.js and desk.js).
//
// The promises it keeps:
// - Only text the user typed or said can add, rename or remove a contact: every other
//   event kind gives null.
// - Nothing changes without a yes to an echo that shows the name and the address. The
//   echo is an offer of its own kind (ids k1, k2...): it holds no draft and approves no send.
// - An address is a plain local@domain.tld: no spaces, no commas, no display name.
// - A refusal is a fixed sentence and never carries an address back.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./courier.js'), require('./desk.js'));
  else root.NpcContacts = factory(root.NpcCourier, root.NpcDesk);
})(typeof self !== 'undefined' ? self : this, function (Courier, Desk) {
  const MAX = 50;
  const NAME_MAX = 40;
  const ADDRESS_MAX = 254;
  const LOCAL_MAX = 64;

  const clean = (s) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  const key = (s) => clean(s).toLowerCase();

  // ---- addresses ----
  const LOCAL = /^[A-Za-z0-9_%+'-]+(?:\.[A-Za-z0-9_%+'-]+)*$/;
  const LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/;
  function isAddress(s) {
    if (typeof s !== 'string' || s.length > ADDRESS_MAX || s !== s.trim()) return false;
    const at = s.indexOf('@');
    if (at < 1 || at !== s.lastIndexOf('@')) return false;
    const local = s.slice(0, at);
    const labels = s.slice(at + 1).split('.');
    if (local.length > LOCAL_MAX || !LOCAL.test(local) || labels.length < 2) return false;
    if (!labels.every((l) => l.length <= 63 && LABEL.test(l))) return false;
    return /^[A-Za-z]{2,}$/.test(labels[labels.length - 1]);
  }
  // The address as kept: trimmed, the domain in lower case (the local part can matter).
  function cleanAddress(s) {
    const t = typeof s === 'string' ? s.trim() : '';
    if (!isAddress(t)) return '';
    const at = t.indexOf('@');
    return `${t.slice(0, at)}@${t.slice(at + 1).toLowerCase()}`;
  }

  // ---- names ----
  const isWord = (n) => Desk.isAnswer(n) || Courier.isSendWord(n);
  // { name } or { error }: one line, 1 to 40 characters, a letter or digit, no @ or comma,
  // and not a word that answers an offer.
  function checkName(name) {
    const n = clean(name);
    if (!n || n.length > NAME_MAX || !/[\p{L}\p{N}]/u.test(n)) return { error: 'That needs a name of 1 to 40 characters.' };
    if (n.includes('@')) return { error: "A name can't have an @ in it." };
    if (n.includes(',')) return { error: "A name can't have a comma in it." };
    if (isWord(n)) return { error: `"${n}" is what you say to answer me, so it cannot be a name.` };
    return { name: n };
  }

  // contacts.json as read from disk (it can be edited by hand): { contacts } with what is
  // usable, at most MAX, names and addresses unique without case. Anything else loads empty.
  function normalize(data) {
    const list = data && typeof data === 'object' && Array.isArray(data.contacts) ? data.contacts : [];
    const contacts = [];
    const names = new Set();
    const addresses = new Set();
    const ids = new Set();
    const wanted = list.map((c) => (c && typeof c === 'object' && typeof c.id === 'string' && /^c\d{1,4}$/.test(c.id) ? c.id : ''));
    for (const [i, c] of list.entries()) {
      if (contacts.length >= MAX) break;
      if (!c || typeof c !== 'object') continue;
      const { name } = checkName(c.name);
      const address = cleanAddress(c.address);
      if (!name || !address || names.has(key(name)) || addresses.has(address.toLowerCase())) continue;
      let id = wanted[i] && !ids.has(wanted[i]) ? wanted[i] : '';
      for (let n = 1; !id; n++) if (!ids.has(`c${n}`) && !wanted.includes(`c${n}`)) id = `c${n}`;
      ids.add(id);
      names.add(key(name));
      addresses.add(address.toLowerCase());
      contacts.push({ id, name, address });
    }
    return { contacts };
  }

  function find(name, contacts) {
    const want = key(name);
    if (!want) return null;
    return (Array.isArray(contacts) ? contacts : []).find((c) => c && key(c.name) === want) || null;
  }

  // ---- the changes: each gives { contacts } (and the contact) or { error } ----
  function add(data, { name, address } = {}) {
    const { contacts } = normalize(data);
    if (contacts.length >= MAX) return { error: `I keep ${MAX} contacts at most. Remove one first.` };
    const checked = checkName(name);
    if (checked.error) return checked;
    const a = cleanAddress(address);
    if (!a) return { error: "That isn't an address I can use: write it as name@example.com." };
    if (find(checked.name, contacts)) return { error: `There is already someone called ${checked.name}.` };
    const same = contacts.find((c) => c.address.toLowerCase() === a.toLowerCase());
    if (same) return { error: `That address is already saved as ${same.name}.` };
    let n = 1;
    while (contacts.some((c) => c.id === `c${n}`)) n++;
    const contact = { id: `c${n}`, name: checked.name, address: a };
    return { contacts: [...contacts, contact], contact };
  }
  function rename(data, id, name) {
    const { contacts } = normalize(data);
    const contact = contacts.find((c) => c.id === id);
    if (!contact) return { error: 'That one is not on the list any more.' };
    const checked = checkName(name);
    if (checked.error) return checked;
    const other = find(checked.name, contacts);
    if (other && other !== contact) return { error: `There is already someone called ${checked.name}.` };
    return { contacts: contacts.map((c) => (c === contact ? { ...c, name: checked.name } : c)) };
  }
  function remove(data, id) {
    const { contacts } = normalize(data);
    return { contacts: contacts.filter((c) => c.id !== id) };
  }

  // ---- what the user said ----
  // One line; "please" and one end mark (. or !) may go round it. Gives
  // { op: 'add', name, address } | { op: 'rename', name, to } | { op: 'remove', name } | null.
  // An add is any "add/save ... <something with @>": a bad address is refused by add(), so
  // the line, address and all, never goes on to the brain.
  const ADD = /^(?:add|save)\s+(?:(?:a\s+)?(?:new\s+)?contact:?\s+)?(.+?)(?:\s+to\s+(?:my\s+)?contacts)?\s*[,:]?\s+(\S*@\S*)$/i;
  const ADD_AS = /^(?:add|save)\s+(\S*@\S*)\s+as\s+(.+)$/i;
  const RENAME = /^rename\s+(?:contact\s+)?(.+?)\s+to\s+(.+)$/i;
  const REMOVE = [
    /^(?:remove|delete)\s+(.+?)\s+from\s+(?:my\s+)?contacts$/i,
    /^(?:remove|delete|forget)\s+contact\s+(.+)$/i,
    /^forget\s+(.+?)['’]s\s+address$/i,
  ];
  function parse(event) {
    if (!event || (event.kind !== 'typed' && event.kind !== 'heard')) return null;
    const raw = typeof event.text === 'string' ? event.text : '';
    if (/[\r\n]/.test(raw)) return null;
    const t = raw.trim().replace(/^please\s+/i, '').replace(/^\/contact\s+/i, '').replace(/[.!]$/, '').trim();
    const named = (s) => {
      const n = clean(s);
      return n && /[\p{L}\p{N}]/u.test(n) && !n.includes('@') ? n : '';
    };
    let m = ADD_AS.exec(t);
    if (m && named(m[2])) return { op: 'add', name: named(m[2]), address: m[1] };
    m = ADD.exec(t);
    if (m) return named(m[1]) ? { op: 'add', name: named(m[1]), address: m[2] } : null;
    m = RENAME.exec(t);
    if (m && named(m[1]) && named(m[2])) return { op: 'rename', name: named(m[1]), to: named(m[2]) };
    for (const re of REMOVE) {
      m = re.exec(t);
      if (m && named(m[1])) return { op: 'remove', name: named(m[1]) };
    }
    return null;
  }

  // ---- the echo ----
  const SAY = { '.': 'dot', '@': 'at', '-': 'dash', _: 'underscore', '+': 'plus', "'": 'apostrophe', '%': 'percent' };
  // "t e, dot, s t, at, e x a m p l e, dot, c o m": every letter on its own, for the voice.
  function spell(address) {
    const parts = [];
    let run = '';
    for (const ch of String(address || '')) {
      if (SAY[ch]) {
        if (run) parts.push(run.split('').join(' '));
        run = '';
        parts.push(SAY[ch]);
      } else run += ch.toLowerCase();
    }
    if (run) parts.push(run.split('').join(' '));
    return parts.join(', ');
  }
  function offerText(o) {
    if (o.op === 'rename') return `Rename ${o.name} (${o.address}) to ${o.to}?`;
    if (o.op === 'remove') return `Remove ${o.name} (${o.address}) from contacts?`;
    return `Save ${o.name} as ${o.address}?`;
  }
  // Aloud: never an address, except an add's spell-out with a voice on this computer.
  function offerSpoken(o, { cloud = true } = {}) {
    if (o.op === 'rename') return `Rename ${o.name} to ${o.to}?`;
    if (o.op === 'remove') return `Remove ${o.name} from contacts?`;
    return cloud ? `Save ${o.name}? Check the address on the screen.` : `Save ${o.name} as ${spell(o.address)}?`;
  }

  // One contact offer at a time, 30 s, taken once, ids k1, k2...
  const keep = (o) => ({
    op: String(o.op), contactId: o.contactId ? String(o.contactId) : '', name: String(o.name),
    address: String(o.address || ''), to: o.to ? String(o.to) : '',
  });
  const createConfirm = (options = {}) => Courier.createConfirm({ ...options, prefix: 'k', keep });

  // The yes: what it does to the list as it is now. { contacts, say } or { say } alone when
  // nothing changed. A rename or remove happens only to the contact that was shown.
  function apply(data, o) {
    const { contacts } = normalize(data);
    if (o.op === 'add') {
      const r = add({ contacts }, o);
      return r.error ? { say: r.error } : { contacts: r.contacts, say: `Saved ${r.contact.name}.` };
    }
    const c = contacts.find((x) => x.id === o.contactId);
    if (!c || c.address !== o.address) return { say: `I didn't change ${o.name}: it was changed or removed after I asked.` };
    if (o.op === 'remove') return { contacts: remove({ contacts }, c.id).contacts, say: `Removed ${c.name}.` };
    const r = rename({ contacts }, c.id, o.to);
    return r.error ? { say: r.error } : { contacts: r.contacts, say: `Renamed ${c.name} to ${clean(o.to)}.` };
  }

  return {
    MAX, NAME_MAX, ADDRESS_MAX,
    isAddress, cleanAddress, checkName, normalize, find, add, rename, remove,
    parse, spell, offerText, offerSpoken, createConfirm, apply,
  };
});
