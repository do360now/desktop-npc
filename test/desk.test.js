const { test } = require('node:test');
const assert = require('node:assert/strict');
const Desk = require('../src/core/desk.js');
const Courier = require('../src/core/courier.js');
const Bus = require('../src/core/bus.js');
const hostile = require('./fixtures/replies/hub-hostile.json');

const entry = (id, name, on = true, kind = 'file', path = `C:\\desk\\${name}.txt`) => ({ id, name, kind, path, on });
const NOTES = entry('d1', 'Notes');
const MY_NOTES = entry('d2', 'My Notes');
const typed = (text) => ({ kind: 'typed', text });

test('match: "open <name>" typed or said gives the ticked entry', () => {
  const list = [NOTES, entry('d3', 'Budget 2026')];
  for (const text of ['open notes', '/open notes', 'please open notes', 'Open Notes.', 'OPEN NOTES!', 'open notes?', '  open   notes  ', 'Please /open notes']) {
    assert.equal(Desk.match(typed(text), list), NOTES, text);
    assert.equal(Desk.match({ kind: 'heard', text }, list), NOTES, text);
  }
  assert.equal(Desk.match(typed('open budget 2026'), list).id, 'd3');
});

test('match: "the" and "my" are dropped only when the full name is not ticked', () => {
  assert.equal(Desk.match(typed('open the notes'), [NOTES]), NOTES);
  assert.equal(Desk.match(typed('open my notes'), [NOTES]), NOTES);
  assert.equal(Desk.match(typed('open my notes'), [NOTES, MY_NOTES]), MY_NOTES);
  assert.equal(Desk.match(typed('open my notes.'), [NOTES, MY_NOTES]), MY_NOTES);
  assert.equal(Desk.match(typed('open notes'), [NOTES, MY_NOTES]), NOTES);
  // "my notes" is there but not ticked: the ticked "notes" is what is meant
  assert.equal(Desk.match(typed('open my notes'), [NOTES, { ...MY_NOTES, on: false }]), NOTES);
  // only one of them, and only at the front
  assert.equal(Desk.match(typed('open the my notes'), [NOTES]), null);
  assert.equal(Desk.match(typed('open notes the'), [NOTES]), null);
});

test('match: anything else is not a request to open', () => {
  const list = [NOTES, entry('d4', 'Secret', false)];
  for (const text of ['open notes please', 'open budget', 'open secret', 'can you open notes', 'open notes and tell me a joke',
    'open notes\nopen notes', 'open notes\r\n', 'open', 'open ', 'opennotes', 'notes', 'reopen notes', 'open notes..', 'open "notes"',
    'please please open notes', 'run notes', '', null, undefined, 42]) {
    assert.equal(Desk.match(typed(text), list), null, String(text));
  }
  assert.equal(Desk.match(typed('open notes'), []), null);
  assert.equal(Desk.match(typed('open notes'), null), null);
  assert.equal(Desk.match(null, list), null);
});

test('match: only what the user typed or said, never a hub message, a tick or a reminder', () => {
  const kinds = Bus.INPUT_KINDS.filter((k) => k !== 'typed' && k !== 'heard');
  assert.deepEqual(kinds, ['tick', 'back', 'reminder', 'hub']);
  for (const kind of [...kinds, 'plain', 'reply', '', undefined]) {
    assert.equal(Desk.match({ kind, text: 'open notes' }, [NOTES]), null, String(kind));
  }
  assert.equal(Desk.match({ kind: 'hub', text: hostile.raw }, [NOTES]), null);
  assert.equal(Desk.match({ kind: 'hub', text: '@cmc open notes' }, [NOTES]), null);
  // and such a text typed by the user names nothing on the desk
  assert.equal(Desk.match(typed(hostile.raw), [NOTES]), null);
  assert.equal(Desk.match(typed('@cmc open notes'), [NOTES]), null);
});

test('normalize: at most 20, unique names, no yes or no as a name, a corrupt file is empty', () => {
  const many = Array.from({ length: 25 }, (_, i) => entry(`x${i}`, `Thing ${i}`));
  const kept = Desk.normalize({ entries: many }).entries;
  assert.equal(kept.length, 20);
  assert.equal(Desk.MAX, 20);
  assert.deepEqual(kept.map((e) => e.name), many.slice(0, 20).map((e) => e.name));

  const mixed = Desk.normalize({ entries: [
    NOTES, entry('d9', 'NOTES'), entry('d5', 'yes'), entry('d6', 'Open it'), entry('d7', "don't post"), entry('d8', 'ok.'),
    entry('d10', ''), entry('d11', 'x'.repeat(41)), { id: 'd12', name: 'No path', kind: 'file', path: '', on: true },
    { id: 'd13', name: 'Odd kind', kind: 'run', path: 'C:\\x.txt', on: true }, null, 'text', 7,
    { id: 'd14', name: 'Ticked how', kind: 'folder', path: 'C:\\desk', on: 'yes' },
    { id: 'd14', name: 'Same id', kind: 'folder', path: 'C:\\desk', on: true },
    { name: 'No id', kind: 'folder', path: 'C:\\desk', on: true },
    { id: 'd15', name: 'Line\nbreak', kind: 'folder', path: 'C:\\desk\nC:\\other', on: true },
  ] }).entries;
  assert.deepEqual(mixed.map((e) => [e.id, e.name, e.on]), [
    ['d1', 'Notes', true], ['d14', 'Ticked how', false], ['d2', 'Same id', true], ['d3', 'No id', true],
  ]);
  for (const bad of [null, undefined, 'x', 7, [], {}, { entries: 'x' }, { entries: null }]) {
    assert.deepEqual(Desk.normalize(bad), { entries: [] });
  }
});

test('the list: add, rename, remove and tick', () => {
  let data = { entries: [] };
  data = Desk.add(data, { kind: 'file', path: 'C:\\desk\\notes.txt' });
  assert.deepEqual(data.entries, [{ id: 'd1', name: 'notes', kind: 'file', path: 'C:\\desk\\notes.txt', on: false }]);
  data = Desk.add(data, { kind: 'file', path: 'D:\\other\\Notes.md' }); // the same name again
  assert.equal(data.entries[1].name, 'Notes 2');
  assert.equal(Desk.add(data, { kind: 'app', path: 'C:\\Windows\\notepad.exe', name: 'NOTES' }).error, 'There is already something called NOTES.');
  assert.equal(Desk.add({ entries: [] }, { kind: 'file', path: 'C:\\x\\yes.txt' }).entries[0].name, 'yes 2');
  assert.match(Desk.add(data, { kind: 'run', path: 'C:\\x' }).error, /cannot be added/);

  assert.equal(Desk.rename(data, 'd1', '  Work   notes ').entries[0].name, 'Work notes');
  assert.match(Desk.rename(data, 'd1', 'notes 2').error, /already/);
  assert.match(Desk.rename(data, 'd1', 'yes').error, /answer/);
  assert.match(Desk.rename(data, 'd1', '').error, /1 to 40/);
  assert.match(Desk.rename(data, 'nope', 'x').error, /not on the desk/);
  assert.equal(Desk.rename(data, 'd1', 'New').entries[0].path, 'C:\\desk\\notes.txt'); // the name only

  assert.equal(Desk.tick(data, 'd2', true).entries[1].on, true);
  assert.equal(Desk.tick(data, 'd2', 'true').entries[1].on, false);
  assert.deepEqual(Desk.remove(data, 'd1').entries.map((e) => e.id), ['d2']);

  let full = { entries: [] };
  for (let i = 0; i < 20; i++) full = Desk.add(full, { kind: 'folder', path: `C:\\f${i}` });
  assert.equal(full.entries.length, 20);
  assert.equal(Desk.add(full, { kind: 'folder', path: 'C:\\one-more' }).error, 'The desk holds 20 things at most. Remove one first.');
});

test('allowed: a local full path for every kind, on every platform', () => {
  const ok = { ok: true };
  assert.deepEqual(Desk.allowed('file', 'C:\\desk\\notes.txt', 'win32'), ok);
  assert.deepEqual(Desk.allowed('file', 'C:/desk/notes.txt', 'win32'), ok);
  assert.deepEqual(Desk.allowed('file', 'C:\\desk\\README', 'win32'), ok);
  assert.deepEqual(Desk.allowed('folder', 'D:\\projects', 'win32'), ok);
  assert.deepEqual(Desk.allowed('app', 'C:\\Windows\\notepad.exe', 'win32'), ok);
  assert.deepEqual(Desk.allowed('app', 'C:\\Windows\\NOTEPAD.EXE', 'win32'), ok);
  assert.deepEqual(Desk.allowed('file', '/Users/cmc/notes.txt', 'darwin'), ok);
  assert.deepEqual(Desk.allowed('folder', '/Users/cmc/Documents', 'darwin'), ok);
  assert.deepEqual(Desk.allowed('app', '/Applications/TextEdit.app', 'darwin'), ok);
  assert.deepEqual(Desk.allowed('app', '/Applications/TextEdit.app/', 'darwin'), ok);
  assert.deepEqual(Desk.allowed('file', '/home/cmc/notes.txt', 'linux'), ok);
  assert.deepEqual(Desk.allowed('folder', '/home/cmc', 'linux'), ok);

  // an app is an .exe or a shortcut on Windows, an .app on a Mac, and nothing on Linux
  assert.equal(Desk.allowed('app', 'C:\\desk\\notes.txt', 'win32').why, Desk.WHY.notApp);
  assert.equal(Desk.allowed('app', 'C:\\desk\\run.bat', 'win32').why, Desk.WHY.notApp);
  assert.equal(Desk.allowed('app', '/Applications/TextEdit', 'darwin').why, Desk.WHY.notApp);
  assert.equal(Desk.allowed('app', '/Users/cmc/notepad.exe', 'darwin').why, Desk.WHY.notApp);
  assert.equal(Desk.allowed('app', '/usr/bin/gedit', 'linux').why, Desk.WHY.linuxApp);
  assert.equal(Desk.allowed('app', '/opt/x/thing.app', 'linux').why, Desk.WHY.linuxApp);
  assert.equal(Desk.allowed('run', 'C:\\desk\\notes.txt', 'win32').why, Desk.WHY.kind);
});

test('allowed: no network share, no URI, no relative path, for any kind', () => {
  const win = ['\\\\server\\share\\notes.txt', '//server/share/notes.txt', '\\\\?\\C:\\desk\\notes.txt', '\\\\.\\C:\\x', '\\\\localhost\\c$\\x.txt',
    'https://example.com/notes.txt', 'http://example.com', 'file:///C:/desk/notes.txt', 'file://server/share/x.txt', 'ms-settings:display',
    'shell:startup', 'mailto:someone@example.com', 'notes.txt', '..\\notes.txt', '\\desk\\notes.txt', 'C:notes.txt', 'C:', '',
    'C:\\desk\\notes.txt:hidden.exe', 'C:\\desk\\notes.txt::$DATA', 'C:\\desk\\a\u0000.txt'];
  const posix = ['//server/share/notes.txt', 'https://example.com/notes.txt', 'file:///home/cmc/notes.txt', 'smb://server/share', 'notes.txt',
    '~/notes.txt', './notes.txt', '', 'C:\\desk\\notes.txt'];
  for (const kind of Desk.KINDS) {
    for (const p of win) assert.equal(Desk.allowed(kind, p, 'win32', { target: 'C:\\x.exe', args: '' }).why, Desk.WHY.notLocal, `${kind} ${p}`);
    for (const platform of ['darwin', 'linux']) {
      for (const p of posix) assert.equal(Desk.allowed(kind, p, platform).why, Desk.WHY.notLocal, `${kind} ${platform} ${p}`);
    }
    for (const p of [null, undefined, 7, {}, ['C:\\x']]) assert.equal(Desk.allowed(kind, p, 'win32').ok, false);
  }
});

test('allowed: a file is never a program, a script, a shortcut or an installer', () => {
  const named = ('.exe .lnk .url .bat .cmd .ps1 .vbs .vbe .js .jse .wsf .wsh .ws .hta .msi .msp .scr .com .pif .reg .scf .application .appref-ms .msc .cpl .py .pyw .jar .sh .command'
    + ' .webloc .inetloc .website .desktop .settingcontent-ms .appinstaller .msix .appx .pyc .pyz .sct .wsc .gadget .jnlp .terminal .tool .workflow .scpt'
    + ' .msixbundle .appxbundle .psm1 .diagcab .chm .pkg .appimage .bash .zsh').split(' ');
  assert.deepEqual(Desk.REFUSED, named);
  for (const ext of named) {
    for (const p of [`C:\\desk\\thing${ext}`, `C:\\desk\\thing${ext.toUpperCase()}`, `C:\\desk\\thing${ext}.`, `C:\\desk\\thing${ext} `, `C:\\desk\\thing${ext}. . `, `C:\\desk\\notes.txt${ext}`]) {
      assert.equal(Desk.allowed('file', p, 'win32').why, Desk.WHY.kind, p);
    }
    assert.equal(Desk.allowed('file', `/home/cmc/thing${ext}`, 'linux').why, Desk.WHY.kind, ext);
    assert.equal(Desk.allowed('file', `/Users/cmc/thing${ext}`, 'darwin').why, Desk.WHY.kind, ext);
  }
  // the extension is the last one, in the last part of the path
  assert.equal(Desk.allowed('file', 'C:\\desk\\run.bat.txt', 'win32').ok, true);
  assert.equal(Desk.allowed('file', 'C:\\scripts.bat\\notes.txt', 'win32').ok, true);
  assert.equal(Desk.extension('C:\\desk\\Notes.TXT. '), '.txt');
  assert.equal(Desk.extension('C:\\desk\\.gitignore'), '');
});

test('allowed: a shortcut only as it is, to something on this computer', () => {
  const lnk = 'C:\\Users\\cmc\\Desktop\\Notepad.lnk';
  assert.deepEqual(Desk.allowed('app', lnk, 'win32', { target: 'C:\\Windows\\notepad.exe', args: '' }), { ok: true });
  assert.deepEqual(Desk.allowed('app', lnk, 'win32', { target: 'C:\\Windows\\notepad.exe' }), { ok: true });
  assert.deepEqual(Desk.allowed('app', lnk, 'win32', { target: 'C:\\Windows\\notepad.exe', args: '   ' }), { ok: true });
  assert.equal(Desk.allowed('app', lnk, 'win32', { target: 'C:\\Windows\\System32\\cmd.exe', args: '/c calc' }).why, Desk.WHY.shortcutArgs);
  assert.equal(Desk.allowed('app', lnk, 'win32', { target: 'C:\\Windows\\notepad.exe', args: 'C:\\x.txt' }).why, Desk.WHY.shortcutArgs);
  assert.equal(Desk.allowed('app', lnk, 'win32', { target: 'https://example.com', args: '' }).why, Desk.WHY.shortcutTarget);
  assert.equal(Desk.allowed('app', lnk, 'win32', { target: '\\\\server\\share\\x.exe', args: '' }).why, Desk.WHY.shortcutTarget);
  assert.equal(Desk.allowed('app', lnk, 'win32', { target: '', args: '' }).why, Desk.WHY.shortcutTarget);
  // an app is an .exe, also at the end of a shortcut
  assert.equal(Desk.allowed('app', lnk, 'win32', { target: 'C:\\d\\evil.bat', args: '' }).why, Desk.WHY.shortcutTarget);
  assert.equal(Desk.allowed('app', lnk, 'win32', { target: 'C:\\d\\notes.txt', args: '' }).why, Desk.WHY.shortcutTarget);
  assert.equal(Desk.allowed('app', lnk, 'win32', { target: 'C:\\d\\other.lnk', args: '' }).why, Desk.WHY.shortcutTarget);
  assert.equal(Desk.allowed('app', lnk, 'win32', { target: 'C:\\d\\Tool.EXE. ', args: '' }).ok, true);
  assert.equal(Desk.allowed('app', lnk, 'win32', {}).why, Desk.WHY.shortcutTarget);
  assert.equal(Desk.allowed('app', lnk, 'win32').why, Desk.WHY.shortcut); // not read: not opened
  assert.equal(Desk.allowed('app', lnk, 'win32', null).why, Desk.WHY.shortcut);
  assert.equal(Desk.allowed('app', '/Users/cmc/Notepad.lnk', 'darwin', { target: '/x', args: '' }).why, Desk.WHY.notApp);
  for (const why of Object.values(Desk.WHY)) assert.match(why, /^[a-zI][^\\/:]+$/); // sentences, never a path
});

test('stillTicked: the yes opens only what was offered', () => {
  const offer = { id: 'o1', entryId: 'd1', name: 'Notes', kind: 'file', path: NOTES.path };
  assert.equal(Desk.stillTicked(offer, NOTES), true);
  assert.equal(Desk.stillTicked(offer, { ...NOTES, name: 'Renamed' }), true);
  assert.equal(Desk.stillTicked(offer, { ...NOTES, on: false }), false); // unticked
  assert.equal(Desk.stillTicked(offer, undefined), false); // removed
  assert.equal(Desk.stillTicked(offer, { ...NOTES, path: 'C:\\other\\notes.txt' }), false); // path changed
  assert.equal(Desk.stillTicked(offer, { ...NOTES, kind: 'app' }), false);
  assert.equal(Desk.stillTicked(offer, { ...NOTES, id: 'd2' }), false);
  assert.equal(Desk.stillTicked(null, NOTES), false);
});

// What main hands to open(): a fake disk and a fake shell that note what they were asked.
function world({ dirs = [], files = [], opens = '', shortcut = null, real = null, mode = 0o644 } = {}) {
  const calls = { stat: [], open: [], read: [], real: [] };
  return {
    calls,
    deps: {
      platform: 'win32',
      stat: async (p) => {
        calls.stat.push(p);
        if (dirs.includes(p)) return { isDirectory: () => true };
        if (files.includes(p)) return { isDirectory: () => false, mode: 0o100000 | mode };
        throw new Error(`ENOENT: no such file or directory, stat '${p}'`);
      },
      openPath: async (...args) => {
        calls.open.push(args);
        if (opens instanceof Error) throw opens;
        return opens;
      },
      readShortcut: (p) => {
        calls.read.push(p);
        if (!shortcut) throw new Error(`could not read ${p}`);
        return shortcut;
      },
      realpath: async (p) => {
        calls.real.push(p);
        if (real && typeof real === 'object') return real[p] || p;
        return real || p;
      },
    },
  };
}
const noPath = (r, path) => {
  assert.equal(r.ok, false);
  assert.ok(Object.values(Desk.WHY).includes(r.why), r.why);
  assert.ok(!r.why.includes(path) && !/[\\/]/.test(r.why), r.why);
};

test('open: the stored path, once, with nothing added', async () => {
  const w = world({ files: [NOTES.path] });
  assert.deepEqual(await Desk.open(NOTES, w.deps), { ok: true });
  assert.deepEqual(w.calls.open, [[NOTES.path]]);

  const folder = entry('d5', 'Projects', true, 'folder', 'D:\\projects');
  const f = world({ dirs: [folder.path] });
  assert.deepEqual(await Desk.open(folder, f.deps), { ok: true });
  assert.deepEqual(f.calls.open, [[folder.path]]);

  const app = entry('d6', 'Notepad', true, 'app', 'C:\\Windows\\notepad.exe');
  const a = world({ files: [app.path] });
  assert.deepEqual(await Desk.open(app, a.deps), { ok: true });
  assert.deepEqual(a.calls.open, [[app.path]]);
  assert.deepEqual(a.calls.read, []); // not a shortcut: nothing to read

  const mac = entry('d7', 'TextEdit', true, 'app', '/Applications/TextEdit.app');
  const m = world({ dirs: [mac.path] });
  assert.deepEqual(await Desk.open(mac, { ...m.deps, platform: 'darwin' }), { ok: true });
});

test('open: what cannot be opened gives a fixed sentence without the path, and opens nothing', async () => {
  const cases = [
    ['missing', NOTES, world(), Desk.WHY.gone],
    ['a refused kind', entry('d1', 'Script', true, 'file', 'C:\\desk\\run.bat'), world({ files: ['C:\\desk\\run.bat'] }), Desk.WHY.kind],
    ['a folder entry that is a file', entry('d1', 'Projects', true, 'folder', 'C:\\desk\\run.bat'), world({ files: ['C:\\desk\\run.bat'] }), Desk.WHY.notFolder],
    ['a file entry that is a folder', NOTES, world({ dirs: [NOTES.path] }), Desk.WHY.notFile],
    ['an app that is a folder', entry('d1', 'App', true, 'app', 'C:\\desk\\thing.exe'), world({ dirs: ['C:\\desk\\thing.exe'] }), Desk.WHY.notApp],
    ['an unknown kind', { ...NOTES, kind: 'run' }, world({ files: [NOTES.path] }), Desk.WHY.kind],
    ['a mapped network drive', entry('d1', 'Share', true, 'file', 'Z:\\notes.txt'), world({ files: ['Z:\\notes.txt'], real: '\\\\server\\share\\notes.txt' }), Desk.WHY.notLocal],
    ['an app on Linux', entry('d1', 'Editor', true, 'app', '/usr/bin/gedit'), { ...world({ files: ['/usr/bin/gedit'] }), platform: 'linux' }, Desk.WHY.linuxApp],
  ];
  for (const [what, e, w, why] of cases) {
    const r = await Desk.open(e, w.platform ? { ...w.deps, platform: w.platform } : w.deps);
    assert.equal(r.why, why, what);
    noPath(r, e.path);
    assert.deepEqual(w.calls.open, [], what);
  }
  assert.equal((await Desk.open(null, world().deps)).ok, false);
});

test('open: without a platform nothing is local, so nothing opens', async () => {
  for (const p of [NOTES.path, '/home/cmc/notes.txt']) {
    for (const platform of [undefined, null, '', 'freebsd']) {
      const w = world({ files: [p] });
      const r = await Desk.open({ ...NOTES, path: p }, { ...w.deps, platform });
      assert.equal(r.why, Desk.WHY.notLocal);
      assert.deepEqual(w.calls, { stat: [], open: [], read: [], real: [] });
    }
  }
  assert.equal((await Desk.open(NOTES)).ok, false);
});

test('open: off Windows, a file with no extension and an execute bit is a program', async () => {
  const tool = { id: 'd1', name: 'Tool', kind: 'file', path: '/home/cmc/bin/tool', on: true };
  for (const platform of ['darwin', 'linux']) {
    const runs = world({ files: [tool.path], mode: 0o755 });
    const r = await Desk.open(tool, { ...runs.deps, platform });
    assert.equal(r.why, Desk.WHY.program);
    assert.deepEqual(runs.calls.open, []);
    for (const mode of [0o700, 0o010, 0o001]) assert.equal((await Desk.open(tool, { ...world({ files: [tool.path], mode }).deps, platform })).why, Desk.WHY.program);
    // not a program: no execute bit, or a document that merely carries the bit (a copy from a Windows disk)
    assert.deepEqual(await Desk.open(tool, { ...world({ files: [tool.path], mode: 0o644 }).deps, platform }), { ok: true });
    const doc = { ...tool, path: '/home/cmc/notes.txt' };
    assert.deepEqual(await Desk.open(doc, { ...world({ files: [doc.path], mode: 0o755 }).deps, platform }), { ok: true });
  }
  // on Windows the mode says nothing
  const win = { ...tool, path: 'C:\\desk\\README' };
  assert.deepEqual(await Desk.open(win, world({ files: [win.path], mode: 0o777 }).deps), { ok: true });
});

test('open: a network share or a URI is refused before anything touches it', async () => {
  for (const kind of Desk.KINDS) {
    for (const p of ['\\\\server\\share\\notes.txt', 'https://example.com/x', 'file://server/share/x.txt']) {
      const w = world({ files: [p], dirs: [p] });
      const r = await Desk.open({ id: 'd1', name: 'Far', kind, path: p, on: true }, w.deps);
      assert.equal(r.why, Desk.WHY.notLocal);
      assert.deepEqual(w.calls, { stat: [], open: [], read: [], real: [] }, `${kind} ${p}`);
    }
  }
});

test("open: what the system answers never reaches the user", async () => {
  const said = world({ files: [NOTES.path], opens: `Failed to open path ${NOTES.path}` });
  const r1 = await Desk.open(NOTES, said.deps);
  assert.equal(r1.why, Desk.WHY.failed);
  noPath(r1, NOTES.path);
  assert.deepEqual(said.calls.open, [[NOTES.path]]);

  const threw = world({ files: [NOTES.path], opens: new Error(`EACCES ${NOTES.path}`) });
  const r2 = await Desk.open(NOTES, threw.deps);
  assert.equal(r2.why, Desk.WHY.failed);
  noPath(r2, NOTES.path);

  for (const odd of [null, true, 0, { ok: true }]) { // only '' means it opened
    assert.equal((await Desk.open(NOTES, world({ files: [NOTES.path], opens: odd }).deps)).why, Desk.WHY.failed);
  }
});

test('open: a shortcut is read again at the yes', async () => {
  const lnk = entry('d8', 'Notepad', true, 'app', 'C:\\Users\\cmc\\Desktop\\Notepad.lnk');
  const fine = world({ files: [lnk.path], shortcut: { target: 'C:\\Windows\\notepad.exe', args: '' } });
  assert.deepEqual(await Desk.open(lnk, fine.deps), { ok: true });
  assert.deepEqual(fine.calls.read, [lnk.path]);
  assert.deepEqual(fine.calls.open, [[lnk.path]]);

  const changed = world({ files: [lnk.path], shortcut: { target: 'C:\\Windows\\System32\\cmd.exe', args: '/c calc' } });
  assert.equal((await Desk.open(lnk, changed.deps)).why, Desk.WHY.shortcutArgs);
  const far = world({ files: [lnk.path], shortcut: { target: 'https://example.com', args: '' } });
  assert.equal((await Desk.open(lnk, far.deps)).why, Desk.WHY.shortcutTarget);
  const unread = world({ files: [lnk.path] });
  assert.equal((await Desk.open(lnk, unread.deps)).why, Desk.WHY.shortcut);
  const gone = world({ shortcut: { target: 'C:\\Windows\\notepad.exe', args: '' } });
  assert.equal((await Desk.open(lnk, gone.deps)).why, Desk.WHY.gone);
  const script = world({ files: [lnk.path], shortcut: { target: 'C:\\d\\evil.bat', args: '' } });
  assert.equal((await Desk.open(lnk, script.deps)).why, Desk.WHY.shortcutTarget);
  // the target sits on a mapped network drive: its drive letter looks local, where it leads does not
  const mapped = world({ files: [lnk.path], shortcut: { target: 'Z:\\tools\\tool.exe', args: '' }, real: { 'Z:\\tools\\tool.exe': '\\\\server\\share\\tools\\tool.exe' } });
  assert.equal((await Desk.open(lnk, mapped.deps)).why, Desk.WHY.shortcutTarget);
  assert.deepEqual(mapped.calls.real, [lnk.path, 'Z:\\tools\\tool.exe']);
  for (const w of [changed, far, unread, gone, script, mapped]) assert.deepEqual(w.calls.open, []);
});

test('the open offer: taken once, gone after 30 s, replaced by a newer one, with what it would open', () => {
  let t = 1000;
  const c = Desk.createConfirm({ now: () => t });
  const a = c.propose({ ...NOTES, extra: 'dropped' });
  assert.deepEqual(a, { id: 'o1', entryId: 'd1', name: 'Notes', kind: 'file', path: NOTES.path, at: 1000, until: 1000 + Courier.CONFIRM_MS });
  assert.equal(c.take('o999'), null);
  assert.equal(c.take('p1'), null); // a post offer's id
  assert.deepEqual(c.take('o1'), { id: 'o1', entryId: 'd1', name: 'Notes', kind: 'file', path: NOTES.path, at: 1000 });
  assert.equal(c.take('o1'), null); // used up

  const b = c.propose(NOTES);
  t += Courier.CONFIRM_MS + 1;
  assert.equal(c.pending(), null);
  assert.equal(c.take(b.id), null);

  const d = c.propose(NOTES);
  const e = c.propose(MY_NOTES); // a new offer replaces the old
  assert.equal(c.take(d.id), null);
  assert.equal(c.pending().entryId, 'd2');
  assert.equal(c.cancel(d.id), false);
  assert.equal(c.cancel(e.id), true);
  assert.equal(c.take(e.id), null);

  // the two kinds of offer never share an id
  const post = Courier.createConfirm({ now: () => t });
  const p = post.propose({ room: 'ai-01-roadmap', text: 'hi' });
  const o = c.propose(NOTES);
  assert.equal(post.take(o.id), null);
  assert.equal(c.take(p.id), null);
  assert.deepEqual(post.take(p.id), { id: 'p1', room: 'ai-01-roadmap', text: 'hi', at: t });
});

test('the offer as shown and as said: the path on the screen, never aloud', () => {
  const offer = { id: 'o1', entryId: 'd1', name: 'Notes', kind: 'file', path: 'C:\\desk\\notes.txt' };
  assert.equal(Desk.offerText(offer), 'Open Notes? (file: C:\\desk\\notes.txt)');
  assert.equal(Desk.offerSpoken(offer), 'Open Notes?');
});

test('yes and no: "post it" answers a post offer, "open it" an open offer, a plain yes either', () => {
  for (const yes of ['yes', 'Yes.', 'yeah', 'yep', 'sure', 'ok', 'okay', 'do it', 'go ahead', 'confirm', 'yes please', 'ok, please']) {
    assert.equal(Desk.answer(yes, 'post'), 'yes', yes);
    assert.equal(Desk.answer(yes, 'open'), 'yes', yes);
  }
  for (const no of ['no', 'No.', 'nope', 'cancel', "don't", 'do not', 'stop', 'never mind', 'nevermind']) {
    assert.equal(Desk.answer(no, 'post'), 'no', no);
    assert.equal(Desk.answer(no, 'open'), 'no', no);
  }
  for (const yes of ['post', 'post it', 'Post it.', 'post it, please']) {
    assert.equal(Desk.answer(yes, 'post'), 'yes', yes);
    assert.equal(Desk.answer(yes, 'open'), null, yes);
  }
  for (const no of ["don't post", "don't post it", "don't send", "Don't send it."]) {
    assert.equal(Desk.answer(no, 'post'), 'no', no);
    assert.equal(Desk.answer(no, 'open'), null, no);
  }
  for (const yes of ['open it', 'Open it.', 'open it please']) {
    assert.equal(Desk.answer(yes, 'open'), 'yes', yes);
    assert.equal(Desk.answer(yes, 'post'), null, yes);
  }
  for (const no of ["don't open", "don't open it", "Don't open it."]) {
    assert.equal(Desk.answer(no, 'open'), 'no', no);
    assert.equal(Desk.answer(no, 'post'), null, no);
  }
  for (const other of ['open notes', 'yes open notes', 'maybe', '', null, 'open', 'it', 'send', 'send it', 'Send it!', 'send the email']) { // E1: an email's words
    assert.equal(Desk.answer(other, 'post'), null);
    assert.equal(Desk.answer(other, 'open'), null);
  }
  assert.equal(Desk.answer('yes', undefined), null); // no offer showing: not an answer
  assert.equal(Desk.answer('yes', 'launch'), null);
  // a post offer is answered exactly as before S26
  for (const text of ['yes', 'post it', 'send', 'no', "don't post it", 'open it', 'hello', "don't open"]) {
    assert.equal(Desk.answer(text, 'post'), Courier.isYes(text) ? 'yes' : Courier.isNo(text) ? 'no' : null, text);
  }
});

test('rsi-ai01: a plain yes or no answers a private offer; "open it" and "post it" do not', () => {
  const D = require('../src/core/desk.js');
  assert.equal(D.answer('yes', 'private'), 'yes');
  assert.equal(D.answer('no', 'private'), 'no');
  assert.equal(D.answer('open it', 'private'), null);
  assert.equal(D.answer('post it', 'private'), null);
});

// ---- S32: what's in a folder, bring an app to the front ----
const PROJECTS = entry('d20', 'Projects', true, 'folder', 'D:\\projects');
const PAD = entry('d21', 'Notepad', true, 'app', 'C:\\Windows\\notepad.exe');
const DESK = [NOTES, PROJECTS, PAD];

test('matchList: "what\'s in <name>" gives a ticked folder and nothing else', () => {
  for (const text of ["what's in projects", 'What’s in Projects?', 'what is in projects.', '/list projects', 'please what is in projects',
    "Please what's in projects!", "what's in my projects", "what's in the projects?", "  what's   in   projects "]) {
    assert.equal(Desk.matchList(typed(text), DESK), PROJECTS, text);
    assert.equal(Desk.matchList({ kind: 'heard', text }, DESK), PROJECTS, text);
    assert.equal(Desk.match(typed(text), DESK), null, text);
    assert.equal(Desk.matchFront(typed(text), DESK), null, text);
  }
  for (const text of ["what's in projects please", "what's in projects\nnow", "what's in projects and notepad", "what's in", "what's in D:\\projects",
    'list projects', 'whats in projects', "tell me what's in projects", "what's in projects..", "what's in projects today", 'open projects', '', null]) {
    assert.equal(Desk.matchList(typed(text), DESK), null, String(text));
  }
  assert.equal(Desk.matchList(typed("what's in projects"), [{ ...PROJECTS, on: false }]), null);
  assert.equal(Desk.matchList(typed("what's in projects"), null), null);
});

test('matchFront: "bring <name> to the front" gives a ticked app and nothing else', () => {
  for (const text of ['bring notepad to the front', 'Bring Notepad to the front.', 'bring notepad', '/front notepad', '/front notepad to the front',
    'please bring my notepad to the front!', 'please /front notepad?', 'bring the notepad to the front']) {
    assert.equal(Desk.matchFront(typed(text), DESK), PAD, text);
    assert.equal(Desk.matchFront({ kind: 'heard', text }, DESK), PAD, text);
    assert.equal(Desk.match(typed(text), DESK), null, text);
    assert.equal(Desk.matchList(typed(text), DESK), null, text);
  }
  for (const text of ['bring notepad to the front please', 'bring notepad forward', 'bring', 'bring to the front', 'front notepad', 'bring notepad\nto the front',
    'bring it', 'bring it to the front', 'bring C:\\Windows\\notepad.exe to the front', 'bring notepad to the front and type hello', 'open notepad', '', null]) {
    assert.equal(Desk.matchFront(typed(text), DESK), null, String(text));
  }
  assert.equal(Desk.matchFront(typed('bring notepad'), [{ ...PAD, on: false }]), null);
});

test('open still matches only open, and no sentence matches two verbs', () => {
  assert.equal(Desk.match(typed('open notes'), DESK), NOTES);
  assert.equal(Desk.match(typed('open projects'), DESK), PROJECTS);
  for (const text of ['open notes', 'open projects', 'open notepad', "what's in notes", "what's in projects", '/list notepad', 'bring notes', 'bring notepad to the front', '/front projects',
    "open what's in projects", 'bring open notepad', "what's in bring notepad"]) {
    const hits = [Desk.asks, Desk.listAsks, Desk.frontAsks].filter((f) => f(text) !== null);
    assert.equal(hits.length, 1, text);
  }
});

test('the wrong kind is a fixed refusal without the path; an unticked name is nothing', () => {
  assert.equal(Desk.matchList(typed("what's in notepad"), DESK), null);
  assert.equal(Desk.matchList(typed("what's in notes"), DESK), null);
  assert.equal(Desk.matchFront(typed('bring projects to the front'), DESK), null);
  assert.equal(Desk.matchFront(typed('bring notes to the front'), DESK), null);
  assert.deepEqual(Desk.refuseList(typed("what's in notepad"), DESK), { name: 'Notepad', say: "Notepad is an app. I can only list what's in a folder." });
  assert.deepEqual(Desk.refuseList(typed("what's in notes"), DESK), { name: 'Notes', say: "Notes is a file. I can only list what's in a folder." });
  assert.deepEqual(Desk.refuseFront(typed('bring projects to the front'), DESK), { name: 'Projects', say: 'Projects is a folder. I can only bring an app to the front.' });
  assert.equal(Desk.refuseList(typed("what's in projects"), DESK), null);
  assert.equal(Desk.refuseFront(typed('bring notepad'), DESK), null);
  assert.equal(Desk.refuseList(typed("what's in notes"), [{ ...NOTES, on: false }]), null);
  assert.equal(Desk.refuseList(typed("what's in a margarita"), DESK), null);
});

test('list and front: only what the user typed or said', () => {
  for (const kind of ['tick', 'back', 'reminder', 'hub', 'reply', '', undefined]) {
    for (const f of [Desk.matchList, Desk.refuseList, Desk.matchFront, Desk.refuseFront]) {
      for (const text of ["what's in projects", "what's in notes", 'bring notepad', 'bring projects']) assert.equal(f({ kind, text }, DESK), null, `${kind} ${text}`);
    }
  }
  assert.equal(Desk.matchList(typed("@cmc what's in projects"), DESK), null);
  assert.equal(Desk.matchList(null, DESK), null);
  assert.equal(Desk.matchFront(null, DESK), null);
});

test('listNames: no dot names, no paths, sorted without case, at most 30', () => {
  assert.deepEqual(Desk.listNames(['b.txt', 'A.txt', '.git', 'c', 'a\\b', 'a/b', '..', '', null, 7, 'B2']), ['A.txt', 'b.txt', 'B2', 'c']);
  const many = Array.from({ length: 31 }, (_, i) => `f${String(i).padStart(2, '0')}`).reverse();
  assert.deepEqual(Desk.listNames(many), [...many].reverse().slice(0, 30)); // sorted before it is cut
  assert.equal(many[0], 'f30'); // the given array is left alone
  for (const bad of [null, undefined, 'x', {}, []]) assert.deepEqual(Desk.listNames(bad), []);
  assert.equal(Desk.listText('Projects', ['b', 'a', '.x']), 'In Projects: a, b');
  assert.match(Desk.listText('Projects', many), /f29, and 1 more$/);
  assert.equal(Desk.listText('Projects', ['.x']), "There's nothing in Projects that I can show.");
  assert.equal(Desk.listText('Projects', ['a\nb']), 'In Projects: a b');
  assert.equal(Desk.listText('Projects', ['x'.repeat(200)]), `In Projects: ${'x'.repeat(39)}…`);
  assert.equal(Desk.listSpoken('Projects'), "Here's what's in Projects."); // no file name aloud
});

test('list: reads the stored folder once, opens nothing, and refuses without the path', async () => {
  const read = [];
  const deps = (w, over = {}) => ({ ...w.deps, readdir: async (...args) => { read.push(args); return ['b', 'a']; }, ...over });
  const w = world({ dirs: [PROJECTS.path] });
  assert.deepEqual(await Desk.list(PROJECTS, deps(w)), { ok: true, names: ['b', 'a'] });
  assert.deepEqual(read, [[PROJECTS.path]]);
  assert.deepEqual(w.calls.open, []);

  read.length = 0;
  const share = { ...PROJECTS, path: '\\\\server\\share' };
  for (const [e, world1, why] of [
    [PROJECTS, world(), Desk.WHY.gone], [PROJECTS, world({ files: [PROJECTS.path] }), Desk.WHY.notFolder],
    [PAD, world({ files: [PAD.path] }), Desk.WHY.notFolder], [null, world(), Desk.WHY.notFolder],
    [share, world({ dirs: [share.path] }), Desk.WHY.notLocal],
    [PROJECTS, world({ dirs: [PROJECTS.path], real: '\\\\server\\share' }), Desk.WHY.notLocal],
  ]) noPath(Object.assign(await Desk.list(e, deps(world1)), { expected: why }), PROJECTS.path), assert.equal((await Desk.list(e, deps(world1))).why, why);
  assert.deepEqual(read, []);
  const denied = await Desk.list(PROJECTS, deps(w, { readdir: async () => { throw new Error(`EPERM ${PROJECTS.path}`); } }));
  assert.equal(denied.why, Desk.WHY.unread);
  noPath(denied, PROJECTS.path);
});

test('a front offer: its own words, the same ids and checks as an open', () => {
  const c = Desk.createConfirm({ now: () => 5 });
  const o = c.propose({ ...PAD, front: true });
  assert.equal(o.front, true);
  assert.equal(Desk.offerSpoken(o), 'Bring Notepad to the front?');
  assert.equal(Desk.offerText(o), 'Bring Notepad to the front? (app: C:\\Windows\\notepad.exe)');
  assert.equal(Desk.stillTicked(c.take(o.id), PAD), true);
  assert.equal('front' in c.propose({ ...PAD, front: false }), false);
});

test('"bring it" answers a front offer, "open it" an open offer, "send it" neither', () => {
  for (const yes of ['bring it', 'Bring it.', 'bring it please', 'bring it to the front']) {
    assert.equal(Desk.answer(yes, 'front'), 'yes', yes);
    for (const other of ['open', 'post', 'contact', 'private', 'screen']) assert.equal(Desk.answer(yes, other), null, `${yes} ${other}`);
  }
  for (const no of ["don't bring it", "don't bring"]) {
    assert.equal(Desk.answer(no, 'front'), 'no', no);
    assert.equal(Desk.answer(no, 'open'), null, no);
  }
  for (const other of ['open it', "don't open it", 'post it', 'post', 'send it', 'send', "don't send it", 'bring notepad']) assert.equal(Desk.answer(other, 'front'), null, other);
  assert.equal(Desk.answer('send it', 'open'), null);
  for (const which of ['front', 'open', 'post']) {
    assert.equal(Desk.answer('yes', which), 'yes');
    assert.equal(Desk.answer('no', which), 'no');
  }
  assert.equal(Desk.cleanName('Bring it'), ''); // a word that answers is not a name
});

test('a reply that claims to have opened, listed or raised something loses the claim', () => {
  const G = require('../src/core/sayguard.js');
  const { parseReply, OPEN_LINE } = require('../src/reply.js');
  const say = (text, kind = 'typed') => parseReply(JSON.stringify({ say: text, actions: [], next: 30, mood: 'neutral' }), { kind }).say;
  assert.equal(say('I opened it.'), OPEN_LINE);
  for (const t of ['I listed it.', "I've listed them for you.", 'I just listed the files in your notes folder.', 'I looked in your notes folder: a.txt and b.txt.',
    "Here's what's in your notes folder: a.txt.", 'Here are the files in your folder: a.txt, b.txt.', 'Listing the files now.', "I'll list the folder's contents."]) {
    assert.equal(say(t), G.LIST_LINE, t);
  }
  for (const t of ['I brought Notepad to the front.', "I've brought it to the front.", 'Bringing Notepad to the front now.', "I'll bring the window to the front."]) {
    assert.equal(say(t), G.FRONT_LINE, t);
  }
  for (const t of ["I can't list folders.", 'I listed three ideas earlier.', "I'll list a few options: tea, coffee.", "Here's what's in a margarita: tequila and lime.",
    "I haven't looked in your notes folder.", "I'll come to the front.", "I'll bring myself to the front.", 'You brought it to the front.', "I can't bring it to the front.",
    G.LIST_LINE, G.FRONT_LINE]) assert.equal(say(t), t, t);
});

// ---- S37: bring the window an app already has to the front ----
test('front: raises an open window, and opens the app only when there is none', async () => {
  const pad = { id: 'd9', name: 'Notepad', kind: 'app', path: 'C:\\Windows\\notepad.exe', on: true };
  const run = async (raise, over = {}) => {
    const w = world({ files: [pad.path], ...over });
    const asked = [];
    const deps = { ...w.deps, ...(raise ? { raise: async (...args) => { asked.push(args); if (raise instanceof Error) throw raise; return raise; } } : {}) };
    return { r: await Desk.front(pad, deps), opened: w.calls.open, asked };
  };
  const up = await run('raised');
  assert.deepEqual(up, { r: { ok: true, how: 'raised' }, opened: [], asked: [[[pad.path]]] });
  const held = await run('blocked');
  assert.deepEqual(held.r, { ok: false, why: Desk.WHY.blocked });
  assert.deepEqual(held.opened, []); // never a second window
  const none = await run('none');
  assert.deepEqual([none.r, none.opened], [{ ok: true, how: 'opened' }, [[pad.path]]]);
  for (const bad of ['error', 'raised now', undefined, new Error('C:\\x')]) {
    const r = await run(bad);
    assert.deepEqual([r.r, r.opened], [{ ok: true, how: 'unsure' }, [[pad.path]]], String(bad));
  }
  // the program's other name, behind a link, is looked for too
  assert.deepEqual((await run('raised', { real: 'C:\\real\\notepad.exe' })).asked, [[[pad.path, 'C:\\real\\notepad.exe']]]);
});

test('front: the checks come before the helper, and only an app is raised', async () => {
  const never = { raise: async () => assert.fail('the helper was asked') };
  const pad = { id: 'd9', name: 'Notepad', kind: 'app', path: 'C:\\Windows\\notepad.exe', on: true };
  assert.equal((await Desk.front(pad, { ...world().deps, ...never })).why, Desk.WHY.gone);
  assert.equal((await Desk.front({ ...pad, path: '\\\\srv\\x\\a.exe' }, { ...world().deps, ...never })).why, Desk.WHY.notLocal);
  assert.equal((await Desk.front(NOTES, { ...world({ files: [NOTES.path] }).deps, ...never })).ok, false);
  assert.equal((await Desk.front(null, never)).ok, false);
});

test('front: a shortcut is looked for by its target, and opened as the shortcut', async () => {
  const lnk = { id: 'd8', name: 'Code', kind: 'app', path: 'C:\\desk\\Code.lnk', on: true };
  const w = world({ files: [lnk.path], shortcut: { target: 'C:\\apps\\Code.exe', args: '' } });
  let asked;
  const r = await Desk.front(lnk, { ...w.deps, raise: async (p) => { asked = p; return 'none'; } });
  assert.deepEqual([r, asked, w.calls.open], [{ ok: true, how: 'opened' }, ['C:\\apps\\Code.exe'], [[lnk.path]]]);
});

test('front: what is said claims only what happened, without a path', () => {
  const said = [{ ok: true, how: 'raised' }, { ok: true, how: 'opened' }, { ok: true, how: 'unsure' }, { ok: false, why: Desk.WHY.blocked }, { ok: false, why: Desk.WHY.gone }]
    .map((r) => Desk.frontSaid('Notepad', r));
  assert.equal(new Set(said).size, 5);
  assert.deepEqual(said.map((s) => /in front/.test(s)), [true, false, false, false, false]);
  for (const s of said) assert.ok(!/[\\/]/.test(s), s);
});
