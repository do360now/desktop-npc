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
