// Which window may use which command (S39). Every window loads the same preload.js, so
// every page can name every channel; main.js registers them all through this guard, which
// refuses a call from any other window before the handler runs. Pure logic: main.js passes
// in Electron's ipcMain and its windows. test/ipcguard.test.js compares the table with what
// the pages really call.
const WINDOWS = {
  overlay: ['npc:replied', 'npc:click-through', 'npc:keyboard', 'npc:gone', 'npc:stepped-out', 'npc:brain-state',
    'npc:speech', 'npc:turn-timed', 'npc:camera-failed', 'npc:chat', 'npc:cancel', 'npc:look-once', 'npc:clipboard', 'npc:hub-done',
    'private:keep', 'private:drop', 'reminder:act', 'quiet:ask',
    'voice:synth', 'voice:cancel', 'app:copy',
    'screen:preview', 'screen:send', 'screen:place', 'screen:cancel', 'click:go', 'click:cancel',
    'hub:act', 'hub:propose', 'hub:post', 'hub:cancel',
    'desk:propose', 'desk:list', 'desk:front', 'desk:open', 'desk:cancel',
    'email:propose', 'email:send', 'email:drop', 'email:edit',
    'contacts:propose', 'contacts:answer', 'contacts:cancel'],
  settings: ['brain:get', 'brain:models', 'brain:test', 'brain:save', 'brain:save-idle', 'brain:test-idle',
    'chatgpt:sign-in', 'chatgpt:cancel', 'chatgpt:sign-out'],
  voice: ['voice:get', 'voice:save', 'voice:recognizers', 'voice:status', 'voice:install', 'voice:install-cancel',
    'voice:remove', 'voice:synth'],
  memory: ['memory:get', 'memory:delete', 'memory:clear', 'memory:enable'],
  reminders: ['reminders:get', 'reminders:cancel'],
  apps: ['apps:get', 'apps:save'],
  activity: ['activity:get', 'activity:timing'],
  doctor: ['doctor:run', 'doctor:setup', 'app:copy'],
  setup: ['setup:get', 'setup:check', 'setup:ollama-site', 'setup:cloud', 'setup:later', 'app:copy'],
  hub: ['hub:get', 'hub:rooms', 'hub:save', 'hub:forget'],
  desk: ['desk:get', 'desk:add', 'desk:rename', 'desk:remove', 'desk:tick'],
  contacts: ['contacts:get', 'contacts:add', 'contacts:rename', 'contacts:remove'],
  mail: ['mail:get', 'mail:save', 'mail:test-propose', 'mail:test-send', 'mail:test-cancel'],
};

const allowed = (channel) => Object.keys(WINDOWS).filter((name) => WINDOWS[name].includes(channel));

// ipcMain: Electron's. windowOf(name): that window now, or null while it is closed.
// log(channel): a refused call; the channel only, never what was sent.
function create({ ipcMain, windowOf, log = () => {} }) {
  function may(channel, names, event) {
    const ok = names.some((name) => {
      const win = windowOf(name);
      return Boolean(win) && !win.isDestroyed() && win.webContents === event?.sender;
    });
    if (!ok) log(channel);
    return ok;
  }
  function who(channel) {
    const names = allowed(channel);
    if (!names.length) throw new Error(`No window is listed for ${channel} (src/core/ipcguard.js).`);
    return names;
  }
  return {
    handle(channel, fn) {
      const names = who(channel);
      ipcMain.handle(channel, (event, ...args) => {
        if (!may(channel, names, event)) throw new Error('Not available in this window.');
        return fn(event, ...args);
      });
    },
    on(channel, fn) {
      const names = who(channel);
      ipcMain.on(channel, (event, ...args) => { if (may(channel, names, event)) fn(event, ...args); });
    },
  };
}

module.exports = { WINDOWS, allowed, create };
