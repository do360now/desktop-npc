// Desk verbs (S26): "open notes" for an app, a file or a folder the user added and ticked
// under Desk in the tray. Pure logic, no Electron: main.js hands in what touches the disk
// and the shell. Loads with require() and with a <script> tag (after courier.js).
//
// The promises it keeps:
// - The path comes from desk.json only: match() gives back a stored entry or nothing, and
//   open() passes that entry's path, and nothing else, to the one function that opens.
// - Only text the user typed or said can match: every other event kind gives null.
// - One action, open, with no arguments: no command line, no URL, no network share.
// - A refusal is a fixed sentence. It never carries the path or what the system answered.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./courier.js'));
  else root.NpcDesk = factory(root.NpcCourier);
})(typeof self !== 'undefined' ? self : this, function (Courier) {
  const MAX = 20;
  const NAME_MAX = 40;
  const KINDS = ['app', 'file', 'folder'];
  // What "open a file" must never start: programs, scripts, shortcuts, installers and
  // files that only hold a web address. A list like this is never complete: it is there to
  // catch a mistake in the user's own pick, not to make an unknown file safe.
  const REFUSED = ['.exe', '.lnk', '.url', '.bat', '.cmd', '.ps1', '.vbs', '.vbe', '.js', '.jse', '.wsf', '.wsh', '.ws',
    '.hta', '.msi', '.msp', '.scr', '.com', '.pif', '.reg', '.scf', '.application', '.appref-ms', '.msc', '.cpl',
    '.py', '.pyw', '.jar', '.sh', '.command',
    // added in review: web-address files, launchers, packages and more scripts
    '.webloc', '.inetloc', '.website', '.desktop', '.settingcontent-ms', '.appinstaller', '.msix', '.appx',
    '.pyc', '.pyz', '.sct', '.wsc', '.gadget', '.jnlp', '.terminal', '.tool', '.workflow', '.scpt',
    '.msixbundle', '.appxbundle', '.psm1', '.diagcab', '.chm', '.pkg', '.appimage', '.bash', '.zsh'];

  const WHY = Object.freeze({
    gone: "it's not there any more",
    kind: 'that kind of file is not allowed',
    notLocal: 'only a file, folder or app on this computer can be opened, not a network share or a web address',
    notApp: 'an app is an .exe or a shortcut on Windows and an .app on a Mac',
    linuxApp: 'opening apps is not supported on Linux yet; a file or a folder works',
    shortcut: 'that shortcut could not be read',
    shortcutArgs: 'that shortcut starts its app with extra arguments, and I only open things as they are',
    shortcutTarget: 'that shortcut does not point to an app on this computer',
    program: 'that file is marked as a program',
    notFolder: 'that is not a folder',
    notFile: 'that is a folder, not a file',
    failed: 'the system could not open it',
  });

  const clean = (s) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  const key = (s) => clean(s).toLowerCase();

  // ---- yes and no ----
  // "post it" belongs to a post offer and "open it" to an open offer; a plain yes or no
  // answers whichever is showing. which: 'post' | 'open' | 'contact' (E1: saving, renaming
  // or removing an email contact). Returns 'yes', 'no' or null. "send it" answers none of
  // them (E1): it is an email's word. 'screen' (S30: a picture of the front window) is the
  // one exception: there "send it" is the yes, and "send the email" still is not.
  const POST_ONLY = /^(?:post|post it)(?:,? please)?[.!]*$|^(?:don't post(?: it)?|don't send(?: it)?)[.!]*$/i;
  const OPEN_YES = /^open it(?:,? please)?[.!]*$/i;
  const OPEN_NO = /^don't open(?: it)?[.!]*$/i;
  const SCREEN_YES = /^send(?: it)?(?:,? please)?[.!]*$/i;
  const SCREEN_NO = /^don't send(?: it)?[.!]*$/i;
  function answer(text, which) {
    const t = String(text || '').trim();
    if (which === 'screen') {
      if (SCREEN_YES.test(t)) return 'yes';
      if (SCREEN_NO.test(t)) return 'no';
    }
    if (Courier.isSendWord(t)) return null;
    if (which === 'open') {
      if (OPEN_YES.test(t)) return 'yes';
      if (OPEN_NO.test(t)) return 'no';
      if (POST_ONLY.test(t)) return null;
    } else if (which === 'contact' || which === 'private' || which === 'screen') { // rsi-ai01: a plain yes or no keeps or drops a private note
      if (POST_ONLY.test(t) || OPEN_YES.test(t) || OPEN_NO.test(t)) return null;
    } else if (which !== 'post') return null;
    if (Courier.isYes(t)) return 'yes';
    if (Courier.isNo(t)) return 'no';
    return null;
  }
  const isAnswer = (text) => answer(text, 'post') !== null || answer(text, 'open') !== null;

  // ---- the list ----
  // A name as kept: one line, 1 to 40 characters, not a yes or a no. '' when it can't be one.
  function cleanName(name) {
    const n = clean(name);
    return n && n.length <= NAME_MAX && !isAnswer(n) ? n : '';
  }

  // desk.json as read from disk (it can be edited by hand): { entries } with what is
  // usable, at most MAX, names unique without case. Anything else loads as empty.
  function normalize(data) {
    const list = data && typeof data === 'object' && Array.isArray(data.entries) ? data.entries : [];
    const entries = [];
    const names = new Set();
    const ids = new Set();
    for (const e of list) {
      if (entries.length >= MAX) break;
      if (!e || typeof e !== 'object') continue;
      const name = cleanName(e.name);
      const path = typeof e.path === 'string' ? e.path : '';
      if (!name || names.has(key(name)) || !KINDS.includes(e.kind) || !path || /[\u0000-\u001f]/.test(path)) continue;
      let id = typeof e.id === 'string' && /^[\w-]{1,40}$/.test(e.id) && !ids.has(e.id) ? e.id : '';
      for (let n = 1; !id; n++) if (!ids.has(`d${n}`)) id = `d${n}`;
      ids.add(id);
      names.add(key(name));
      entries.push({ id, name, kind: e.kind, path, on: e.on === true });
    }
    return { entries };
  }

  // The last part of a path, without trailing dots and spaces (Windows drops them).
  function baseName(path) {
    const parts = String(path || '').replace(/[\\/]+$/, '').split(/[\\/]/);
    return parts[parts.length - 1].replace(/[. ]+$/, '');
  }
  function extension(path) {
    const base = baseName(path);
    const dot = base.lastIndexOf('.');
    return dot > 0 ? base.slice(dot).toLowerCase() : '';
  }

  // A name for a new entry: the file's name without its extension, made unique.
  function suggestName(path, entries) {
    const base = baseName(path);
    const dot = base.lastIndexOf('.');
    const stem = clean(dot > 0 ? base.slice(0, dot) : base).slice(0, NAME_MAX - 3) || 'item';
    const taken = new Set((entries || []).map((e) => key(e.name)));
    for (let n = 1; n <= MAX + 1; n++) {
      const name = cleanName(n === 1 ? stem : `${stem} ${n}`);
      if (name && !taken.has(key(name))) return name;
    }
    return '';
  }

  // The changes the Desk window and the tray make. Each gives { entries } or { error }.
  function add(data, { kind, path, name }) {
    const { entries } = normalize(data);
    if (entries.length >= MAX) return { error: `The desk holds ${MAX} things at most. Remove one first.` };
    if (!KINDS.includes(kind) || typeof path !== 'string' || !path) return { error: 'That cannot be added.' };
    const n = cleanName(name) || suggestName(path, entries);
    if (!n) return { error: 'That needs a name of 1 to 40 characters.' };
    if (entries.some((e) => key(e.name) === key(n))) return { error: `There is already something called ${n}.` };
    let num = 1;
    while (entries.some((e) => e.id === `d${num}`)) num++;
    return { entries: [...entries, { id: `d${num}`, name: n, kind, path, on: false }] };
  }
  function rename(data, id, name) {
    const { entries } = normalize(data);
    const entry = entries.find((e) => e.id === id);
    if (!entry) return { error: 'That one is not on the desk any more.' };
    const n = clean(name);
    if (!n || n.length > NAME_MAX) return { error: 'A name has 1 to 40 characters.' };
    if (isAnswer(n)) return { error: `"${n}" is what you say to answer me, so it cannot be a name.` };
    if (entries.some((e) => e !== entry && key(e.name) === key(n))) return { error: `There is already something called ${n}.` };
    return { entries: entries.map((e) => (e === entry ? { ...e, name: n } : e)) };
  }
  function remove(data, id) {
    const { entries } = normalize(data);
    return { entries: entries.filter((e) => e.id !== id) };
  }
  function tick(data, id, on) {
    const { entries } = normalize(data);
    return { entries: entries.map((e) => (e.id === id ? { ...e, on: on === true } : e)) };
  }

  // ---- what the user asked for ----
  // "open notes", "/open notes", "please open notes", "Open Notes." -> the ticked entry
  // with that name, or null. One line, nothing after the name but one ., ! or ?.
  const ASK = /^(?:please\s+)?\/?open\s+(\S.*)$/i;
  function asks(text) {
    const t = String(text == null ? '' : text);
    if (/[\r\n]/.test(t)) return null;
    const m = ASK.exec(t.trim());
    return m ? m[1] : null;
  }
  function match(event, entries) {
    if (!event || (event.kind !== 'typed' && event.kind !== 'heard')) return null;
    const rest = asks(event.text);
    if (rest === null) return null;
    const ticked = (Array.isArray(entries) ? entries : []).filter((e) => e && e.on === true);
    const find = (name) => ticked.find((e) => key(e.name) === name) || null;
    const said = [...new Set([key(rest), key(rest.trim().replace(/[.!?]$/, ''))])].filter(Boolean);
    for (const name of said) { // the full name first: "my notes" is "my notes" when that is ticked
      const entry = find(name);
      if (entry) return entry;
    }
    for (const name of said) {
      const m = /^(?:the|my) (.+)$/.exec(name);
      const entry = m ? find(m[1]) : null;
      if (entry) return entry;
    }
    return null;
  }

  // ---- what may be opened ----
  // A full path on this computer: a drive letter on Windows, / elsewhere. Not a network
  // share (\\server\...), not a device path (\\?\...), not a URI, not a relative path.
  function isLocal(path, platform) {
    const p = typeof path === 'string' ? path : '';
    if (!p || /[\u0000-\u001f]/.test(p)) return false;
    if (platform === 'win32') return /^[A-Za-z]:[\\/]/.test(p) && !p.slice(2).includes(':'); // no second colon: no data stream
    if (platform !== 'darwin' && platform !== 'linux') return false; // an unknown platform: nothing is known to be local
    return p[0] === '/' && p[1] !== '/';
  }

  // shortcut: for a .lnk, what the system read from it ({ target, args }), or null when it
  // could not be read. Gives { ok: true } or { ok: false, why } with a sentence.
  function allowed(kind, path, platform, shortcut) {
    const no = (why) => ({ ok: false, why });
    if (!KINDS.includes(kind)) return no(WHY.kind);
    if (!isLocal(path, platform)) return no(WHY.notLocal);
    const ext = extension(path);
    if (kind === 'folder') return { ok: true };
    if (kind === 'file') return REFUSED.includes(ext) ? no(WHY.kind) : { ok: true };
    if (platform === 'darwin') return ext === '.app' ? { ok: true } : no(WHY.notApp);
    if (platform !== 'win32') return no(WHY.linuxApp);
    if (ext === '.exe') return { ok: true };
    if (ext !== '.lnk') return no(WHY.notApp);
    if (!shortcut || typeof shortcut !== 'object') return no(WHY.shortcut);
    if (String(shortcut.args || '').trim()) return no(WHY.shortcutArgs);
    if (!isLocal(shortcut.target, platform) || extension(shortcut.target) !== '.exe') return no(WHY.shortcutTarget);
    return { ok: true };
  }

  const isShortcut = (kind, path, platform) => kind === 'app' && platform === 'win32' && extension(path) === '.lnk';

  // Is the entry still what was offered? A yes opens only that.
  function stillTicked(offer, entry) {
    return Boolean(offer && entry && entry.id === offer.entryId && entry.on === true
      && entry.path === offer.path && entry.kind === offer.kind);
  }

  // Everything that must hold before an entry is added or opened; it opens nothing.
  // stat(path) -> { isDirectory() }, rejecting when it isn't there; readShortcut(path) ->
  // { target, args }; realpath(path), optional -> where the path really leads (a mapped
  // network drive or a link to one is refused). Gives { ok: true } or { ok: false, why }.
  async function check(entry, { stat, readShortcut, realpath, platform } = {}) {
    const no = (why) => ({ ok: false, why });
    if (!entry || !KINDS.includes(entry.kind)) return no(WHY.kind);
    const { kind, path } = entry;
    if (!isLocal(path, platform)) return no(WHY.notLocal); // before anything touches the path
    let info;
    try { info = await stat(path); } catch { return no(WHY.gone); }
    let shortcut;
    if (isShortcut(kind, path, platform)) {
      try { shortcut = await readShortcut(path); } catch { shortcut = null; }
    }
    const verdict = allowed(kind, path, platform, shortcut);
    if (!verdict.ok) return verdict;
    const dir = Boolean(info && typeof info.isDirectory === 'function' && info.isDirectory());
    if (kind === 'folder' && !dir) return no(WHY.notFolder);
    if (kind === 'file' && dir) return no(WHY.notFile);
    if (kind === 'app' && dir !== (platform === 'darwin')) return no(WHY.notApp); // an .app is a folder, an .exe is not
    // Off Windows a file with no extension and an execute bit is a program: on a Mac,
    // opening one runs it in Terminal. (With an extension it opens in its own app.)
    if (kind === 'file' && platform !== 'win32' && !extension(path) && (Number(info && info.mode) & 0o111)) return no(WHY.program);
    if (realpath) {
      let real;
      try { real = await realpath(path); } catch { return no(WHY.gone); }
      if (!isLocal(real, platform)) return no(WHY.notLocal);
      if (shortcut) { // and where the shortcut really leads: its target can sit on a mapped drive
        try { real = await realpath(shortcut.target); } catch { return no(WHY.gone); }
        if (!isLocal(real, platform)) return no(WHY.shortcutTarget);
      }
    }
    return { ok: true };
  }

  // Check everything again, then open: openPath gets the stored path and nothing else.
  // openPath(path) -> '' on success (Electron's shell.openPath); anything else, or a
  // rejection, is a failure, and what it said is not passed on.
  async function open(entry, deps = {}) {
    const no = (why) => ({ ok: false, why });
    const verdict = await check(entry, deps);
    if (!verdict.ok) return verdict;
    const { path } = entry;
    const { openPath } = deps;
    let result;
    try { result = await openPath(path); } catch { return no(WHY.failed); }
    return result === '' ? { ok: true } : no(WHY.failed);
  }

  // ---- the offer ----
  // One open offer at a time, 30 s, taken once: the same rules as a post offer, with ids
  // of its own (o1, o2...), so an id for one can never take the other.
  const keep = (e) => ({ entryId: String(e.id), name: String(e.name), kind: String(e.kind), path: String(e.path) });
  const createConfirm = (options = {}) => Courier.createConfirm({ ...options, prefix: 'o', keep });

  // The bubble shows what would open, path included: it is the user's own screen.
  const offerText = (offer) => `Open ${offer.name}? (${offer.kind}: ${offer.path})`;
  const offerSpoken = (offer) => `Open ${offer.name}?`; // never the path aloud

  return {
    MAX, NAME_MAX, KINDS, REFUSED, WHY,
    answer, isAnswer, cleanName, normalize, suggestName, add, rename, remove, tick,
    asks, match, isLocal, extension, allowed, isShortcut, stillTicked, check, open,
    createConfirm, offerText, offerSpoken,
  };
});
