const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { WINDOWS, allowed, create } = require('../src/core/ipcguard.js');

const SRC = path.join(__dirname, '..', 'src');
const read = (...p) => fs.readFileSync(path.join(SRC, ...p), 'utf8');

function setup() {
  const handlers = {};
  const register = (channel, fn) => { handlers[channel] = fn; };
  const win = (gone = false) => ({ webContents: {}, isDestroyed: () => gone });
  const windows = { overlay: win(), hub: win(), voice: win() };
  const refused = [];
  const ipc = create({ ipcMain: { handle: register, on: register }, windowOf: (name) => windows[name] || null, log: (...a) => refused.push(a) });
  return { handlers, windows, refused, ipc, win };
}

test('a command runs for its own window, with its arguments and answer', () => {
  const { handlers, windows, refused, ipc } = setup();
  ipc.handle('hub:rooms', (e, form) => [e.sender === windows.hub.webContents, form.url]);
  assert.deepEqual(handlers['hub:rooms']({ sender: windows.hub.webContents }, { url: 'u' }), [true, 'u']);
  assert.deepEqual(refused, []);
});

test('another window is refused before the handler runs, and only the channel is logged', () => {
  const { handlers, windows, refused, ipc } = setup();
  let ran = 0;
  ipc.handle('hub:rooms', () => { ran++; });
  ipc.on('npc:gone', () => { ran++; });
  assert.throws(() => handlers['hub:rooms']({ sender: windows.overlay.webContents }, { token: 'secret' }), /Not available/);
  handlers['npc:gone']({ sender: windows.hub.webContents });
  assert.equal(ran, 0);
  assert.deepEqual(refused, [['hub:rooms'], ['npc:gone']]);
});

test('a closed or destroyed window, or no sender at all, is refused', () => {
  const { handlers, windows, ipc, win } = setup();
  ipc.handle('hub:get', () => 'data');
  const old = windows.hub.webContents;
  windows.hub = null;
  assert.throws(() => handlers['hub:get']({ sender: old }));
  assert.throws(() => handlers['hub:get']({}));
  assert.throws(() => handlers['hub:get'](undefined));
  windows.hub = win(true);
  assert.throws(() => handlers['hub:get']({ sender: windows.hub.webContents }));
  windows.hub = win(); // opened again: the new window, not the old one
  assert.equal(handlers['hub:get']({ sender: windows.hub.webContents }), 'data');
  assert.throws(() => handlers['hub:get']({ sender: old }));
});

test('a shared command runs for each window listed, and no other', () => {
  const { handlers, windows, ipc } = setup();
  ipc.handle('voice:synth', () => 'audio');
  assert.equal(handlers['voice:synth']({ sender: windows.overlay.webContents }), 'audio');
  assert.equal(handlers['voice:synth']({ sender: windows.voice.webContents }), 'audio');
  assert.throws(() => handlers['voice:synth']({ sender: windows.hub.webContents }));
});

test('a channel nobody listed cannot be registered', () => {
  const { ipc } = setup();
  assert.throws(() => ipc.handle('new:thing', () => {}), /No window is listed for new:thing/);
  assert.throws(() => ipc.on('new:thing', () => {}), /No window is listed/);
});

// The table against the code: what each page calls through preload.js, scripts included.
test('the table lists exactly what each window uses', () => {
  const channels = {}; // preload method -> channel
  for (const m of read('preload.js').matchAll(/^\s*(\w+): \([^)]*\) => ipcRenderer\.(?:send|invoke)\('([^']+)'/gm)) channels[m[1]] = m[2];
  assert.equal(Object.keys(channels).length, (read('preload.js').match(/ipcRenderer\.(send|invoke)\(/g) || []).length, 'every preload method was read');
  const used = {};
  for (const file of fs.readdirSync(path.join(SRC, 'renderer')).filter((f) => f.endsWith('.html'))) {
    const html = read('renderer', file);
    const code = [html, ...[...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => read('renderer', m[1]))].join('\n');
    const name = file === 'index.html' ? 'overlay' : file.replace('.html', '');
    used[name] = [...new Set([...code.matchAll(/\b(?:api|npc)\??\.(\w+)/g)].map((m) => channels[m[1]]).filter(Boolean))].sort();
  }
  const table = Object.fromEntries(Object.entries(WINDOWS).map(([name, list]) => [name, [...list].sort()]));
  assert.deepEqual(table, used);
});

test('main.js registers every listed channel once, all through the guard', () => {
  const main = read('main.js');
  assert.equal(/ipcMain\s*\.\s*(on|once|handle|handleOnce)\b/.test(main), false, 'ipcMain is used directly');
  const registered = [...main.matchAll(/\bipc\.(?:on|handle)\('([^']+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(registered, [...new Set(Object.values(WINDOWS).flat())].sort());
  assert.deepEqual(allowed('hub:rooms'), ['hub']);
});
