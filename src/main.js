const { app, BrowserWindow, Tray, Menu, globalShortcut, ipcMain, nativeImage, screen, safeStorage, session, systemPreferences } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Sprite = require('./sprite.js');
const brain = require('./brain.js');

const HOTKEY_SUMMON = 'Control+Alt+N';
const HOTKEY_TALK = 'Control+Alt+T';
const HOTKEY_LISTEN = 'Control+Alt+L';

// AI01_SELFTEST=<png path>: run beside an installed copy with a throwaway profile.
if (process.env.AI01_SELFTEST) app.setPath('userData', path.join(os.tmpdir(), 'ai01-selftest'));

const MAC = process.platform === 'darwin';
// AI01_DEBUG_SPEECH=1: log speech timings from the overlay to this console.
const DEBUG_SPEECH = process.env.AI01_DEBUG_SPEECH === '1';

let overlay = null;
let settingsWin = null;
let tray = null;
let listener = null; // speech-recognition child process while the microphone is on
let present = false; // is Ai-01 on screen (or on the way in)?

// What Ai-01 is allowed to do. Microphone and camera start off and are only
// ever switched on from the tray menu or the listen hotkey.
const prefs = { alive: true, voice: true, listen: false, camera: false };

// ---- brain configuration (saved between runs) ----
const brainFile = () => path.join(app.getPath('userData'), 'brain.json');
const keyFile = () => path.join(app.getPath('userData'), 'keys.bin');
const brainCfg = { active: 'ollama', providers: {} };
let ollamaModels = [];

function providerCfg(id) {
  const preset = brain.PRESETS[id];
  const saved = brainCfg.providers[id] || {};
  return {
    baseUrl: saved.baseUrl || preset.baseUrl,
    model: preset.fixedModel ? preset.model : saved.model || preset.model || '',
    vision: Boolean(saved.vision),
  };
}

function loadBrainCfg() {
  try {
    const saved = JSON.parse(fs.readFileSync(brainFile(), 'utf8'));
    if (brain.PRESETS[saved.active]) brainCfg.active = saved.active;
    Object.assign(brainCfg.providers, saved.providers);
  } catch { /* first run: keep the defaults */ }
}

// API keys, one per provider, encrypted with Windows DPAPI via safeStorage.
function loadKeys() {
  try {
    if (!safeStorage.isEncryptionAvailable() || !fs.existsSync(keyFile())) return {};
    return JSON.parse(safeStorage.decryptString(fs.readFileSync(keyFile())));
  } catch {
    return {};
  }
}

function saveKey(id, key) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows credential encryption is unavailable.');
  const keys = loadKeys();
  if (key) keys[id] = key; else delete keys[id];
  fs.writeFileSync(keyFile(), safeStorage.encryptString(JSON.stringify(keys)));
}

// Everything brain.js needs to talk to one provider.
function runtime(id = brainCfg.active, override = {}) {
  return { id, kind: brain.PRESETS[id].kind, ...providerCfg(id), apiKey: loadKeys()[id] || null, ...override };
}

function useBrain(id, change) {
  brainCfg.active = id;
  if (change) brainCfg.providers[id] = { ...brainCfg.providers[id], ...change };
  fs.writeFileSync(brainFile(), JSON.stringify(brainCfg, null, 2));
  resetConversation(); // a different mind starts with a clean memory
  brain.warmUp(runtime());
  refreshTray();
}

async function refreshOllamaModels() {
  ollamaModels = await brain.listModels(runtime('ollama'));
  refreshTray();
}

// ---- hearing ----
// A child process prints "#ready" and then one line per recognised phrase.
// Windows: the built-in offline recogniser, driven from PowerShell.
// macOS: Apple's recogniser, through a small helper shipped inside the app.
const LISTEN_SCRIPT = `
Add-Type -AssemblyName System.Speech
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine
$engine.SetInputToDefaultAudioDevice()
$engine.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
[Console]::Out.WriteLine('#ready')
while ($true) {
  $result = $engine.Recognize([TimeSpan]::FromSeconds(6))
  if ($result -and $result.Confidence -ge 0.35) { [Console]::Out.WriteLine($result.Text) }
}
`;

const macListenHelper = () => path.join(process.resourcesPath, 'ai01-listen');
const canListen = () => process.platform === 'win32' || (MAC && app.isPackaged && fs.existsSync(macListenHelper()));

function spawnListener() {
  if (MAC) return spawn(macListenHelper(), []);
  const encoded = Buffer.from(LISTEN_SCRIPT, 'utf16le').toString('base64');
  return spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { windowsHide: true });
}

const LISTEN_PROBLEMS = {
  '#denied': "I'm not allowed to listen. Allow Ai-01 under Microphone and Speech Recognition in System Settings, Privacy & Security.",
  '#nomicrophone': "I can't open a microphone. Is one connected?",
  '#unavailable': "Speech recognition isn't available on this Mac right now.",
};

function startListening() {
  if (listener || !canListen()) return;
  const child = spawnListener();
  let problem = null;
  listener = child;
  let pending = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    pending += chunk;
    const lines = pending.split(/\r?\n/);
    pending = lines.pop();
    for (const line of lines) {
      const heard = line.trim();
      if (heard === '#ready') send('note', "I'm listening.");
      else if (LISTEN_PROBLEMS[heard]) problem = LISTEN_PROBLEMS[heard];
      else if (heard.split(/\s+/).length >= 2) send('heard', heard); // single stray words are mostly noise
    }
  });
  child.on('error', (error) => console.error('[listen]', error));
  child.stderr.on('data', (d) => console.error('[listen]', String(d)));
  child.on('exit', () => {
    if (listener !== child) return; // we stopped it on purpose
    listener = null;
    prefs.listen = false;
    send('note', problem || "I can't hear anything: speech recognition didn't start. Check that a microphone is connected.");
    refreshTray();
  });
}

function stopListening() {
  if (!listener) return;
  const child = listener;
  listener = null;
  child.kill();
}

function setListening(on) {
  if (on && !canListen()) on = false;
  prefs.listen = on;
  if (on) {
    if (!present) summon();
    startListening();
  } else {
    stopListening();
  }
  refreshTray();
}

// ---- windows ----
function createOverlay() {
  const { x, y, width, height } = screen.getPrimaryDisplay().workArea;
  overlay = new BrowserWindow({
    x, y, width, height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false },
  });
  overlay.setAlwaysOnTop(true, 'screen-saver');
  if (MAC) overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); // follow the user across Spaces
  overlay.setIgnoreMouseEvents(true, { forward: true });
  overlay.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  overlay.on('blur', () => send('blur'));
  overlay.on('closed', () => { overlay = null; });
}

function fitOverlayToDisplay() {
  if (overlay) overlay.setBounds(screen.getPrimaryDisplay().workArea);
}

function openSettings() {
  if (settingsWin) return settingsWin.focus();
  settingsWin = new BrowserWindow({
    width: 540, height: 600, resizable: false, minimizable: false, maximizable: false,
    title: 'Ai-01 - Brain settings', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  settingsWin.loadFile(path.join(__dirname, 'renderer', 'settings.html'));
  settingsWin.on('closed', () => { settingsWin = null; });
}

// ---- summon / dismiss ----
function send(channel, arg) {
  if (overlay) overlay.webContents.send(`npc:${channel}`, arg);
}

function pushPrefs() {
  send('prefs', { alive: prefs.alive, voice: prefs.voice, camera: prefs.camera, mac: MAC, debugSpeech: DEBUG_SPEECH });
}

// The overlay ignores the mouse but still receives movement, so the page can tell
// when the pointer is over Ai-01 and ask for clicks. Windows can drop that
// forwarding when a window is hidden or loses its place, so it is set afresh
// (off, then on) each time Ai-01 arrives or leaves.
function armClickThrough() {
  if (!overlay) return;
  overlay.setIgnoreMouseEvents(false);
  overlay.setIgnoreMouseEvents(true, { forward: true });
  overlay.setAlwaysOnTop(true, 'screen-saver');
}

function summon() {
  if (!overlay) return;
  present = true;
  overlay.showInactive();
  armClickThrough();
  send('summon');
  refreshTray();
}

function dismiss() {
  present = false;
  send('dismiss');
  wentAway();
}

// Ai-01 is off screen: its ears go with it (the renderer releases the camera itself).
function wentAway() {
  prefs.listen = false;
  stopListening();
  refreshTray();
}

function toggle() {
  if (present) dismiss(); else summon();
}

function talk() {
  if (!present) summon();
  send('talk');
}

// ---- tray ----
function trayIcon() {
  const rgba = Sprite.draw({ dir: 'front' });
  // crop to the head and convert RGBA -> BGRA for createFromBitmap; the Mac
  // menu bar wants a double-density image, so each pixel is doubled there
  const size = 20, ox = 6, oy = 5, k = MAC ? 2 : 1;
  const out = Buffer.alloc(size * k * size * k * 4);
  for (let y = 0; y < size * k; y++) for (let x = 0; x < size * k; x++) {
    const s = ((Math.floor(y / k) + oy) * Sprite.W + Math.floor(x / k) + ox) * 4, d = (y * size * k + x) * 4;
    out[d] = rgba[s + 2]; out[d + 1] = rgba[s + 1]; out[d + 2] = rgba[s]; out[d + 3] = rgba[s + 3];
  }
  return nativeImage.createFromBitmap(out, { width: size * k, height: size * k, scaleFactor: k });
}

// The camera needs the operating system's blessing on macOS before the page may open it.
async function setCamera(on) {
  if (on && MAC && !(await systemPreferences.askForMediaAccess('camera'))) {
    on = false;
    send('note', "I'm not allowed to use the camera. Allow Ai-01 under Camera in System Settings, Privacy & Security.");
  }
  prefs.camera = on;
  pushPrefs();
  refreshTray();
}

function brainMenu() {
  const P = brain.PRESETS;
  const current = providerCfg('ollama').model;
  const local = ollamaModels.includes(current) ? ollamaModels : [current, ...ollamaModels];
  const others = Object.keys(P).filter((id) => id !== 'ollama' && providerCfg(id).model);
  const active = providerCfg(brainCfg.active);
  return {
    label: `Brain: ${active.model || P[brainCfg.active].label}`,
    submenu: [
      ...local.map((name) => ({
        label: `Local (Ollama): ${name}`, type: 'radio',
        checked: brainCfg.active === 'ollama' && current === name,
        click: () => useBrain('ollama', { model: name }),
      })),
      ...others.map((id) => ({
        label: `${P[id].label}: ${providerCfg(id).model}`, type: 'radio',
        checked: brainCfg.active === id,
        click: () => useBrain(id),
      })),
      { type: 'separator' },
      { label: 'Refresh local model list', click: refreshOllamaModels },
      { label: 'Brain settings (other models, cloud providers, API keys)...', click: openSettings },
    ],
  };
}

// The brain's health as the overlay last reported it: { ok, code }.
let brainHealth = { ok: true, code: null };
const BRAIN_TROUBLE = { auth: 'key not accepted', model: 'model not found' };

function brainRetryItem() {
  if (brainHealth.ok) return [];
  const what = BRAIN_TROUBLE[brainHealth.code] || 'not responding';
  return [{ label: `Brain: ${what} (Retry now)`, click: () => send('retry') }];
}

function refreshTray() {
  if (!tray) return;
  const flag = (name) => (item) => { prefs[name] = item.checked; pushPrefs(); };
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: present ? 'Send Ai-01 away' : 'Call Ai-01', accelerator: HOTKEY_SUMMON, click: toggle },
    { label: 'Type to Ai-01', accelerator: HOTKEY_TALK, click: talk },
    { type: 'separator' },
    { label: 'Alive (the model decides what it does)', type: 'checkbox', checked: prefs.alive, click: flag('alive') },
    { label: 'Speak aloud', type: 'checkbox', checked: prefs.voice, click: flag('voice') },
    { label: canListen() ? 'Listen (microphone)' : 'Listen (not available in this build)', type: 'checkbox', checked: prefs.listen, enabled: canListen(), accelerator: HOTKEY_LISTEN, click: (item) => setListening(item.checked) },
    { label: 'See (camera)', type: 'checkbox', checked: prefs.camera, click: (item) => setCamera(item.checked) },
    { type: 'separator' },
    brainMenu(),
    ...brainRetryItem(),
    { label: 'Show controls', click: () => { if (!present) summon(); send('controls'); } },
    { label: 'Start a fresh conversation', click: resetConversation },
    { label: MAC ? 'Start at login' : 'Start with Windows', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, enabled: app.isPackaged, click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked }) },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]));
}

// ---- IPC ----
ipcMain.on('npc:click-through', (_e, on) => {
  if (!overlay) return;
  if (on) overlay.setIgnoreMouseEvents(true, { forward: true });
  else overlay.setIgnoreMouseEvents(false);
});

ipcMain.on('npc:keyboard', (_e, on) => {
  if (!overlay) return;
  if (on) {
    overlay.setFocusable(true);
    overlay.focus();
  } else {
    overlay.blur();
    overlay.setFocusable(false);
    overlay.setAlwaysOnTop(true, 'screen-saver');
  }
});

ipcMain.on('npc:gone', () => {
  // the walk-away animation finished (or Ai-01 chose to leave)
  // The window stays up, empty and click-through: hiding it is what broke
  // clicking on Ai-01 after it came back.
  present = false;
  armClickThrough();
  wentAway();
});

ipcMain.on('npc:brain-state', (_e, state) => {
  brainHealth = { ok: Boolean(state?.ok), code: state?.code || null };
  console.warn('[brain] health', brainHealth.ok ? 'ok' : brainHealth.code);
  refreshTray();
});

ipcMain.on('npc:camera-failed', () => {
  prefs.camera = false;
  refreshTray();
});

// One AbortController per request to the model, so the overlay can cancel a turn.
const controllers = new Map();

ipcMain.handle('npc:chat', async (_e, event, body, requestId) => {
  const controller = new AbortController();
  controllers.set(requestId, controller);
  try {
    const result = await brain.think(event, body, runtime(), true, controller.signal);
    if (result.error) console.warn(`[brain] ${new Date().toISOString().slice(11, 19)} ${event.kind} failed: ${result.error.code}`);
    return result;
  } finally {
    if (controllers.get(requestId) === controller) controllers.delete(requestId);
  }
});

ipcMain.on('npc:cancel', (_e, id) => controllers.get(id)?.abort());

// Forget the conversation: nothing already asked may answer into the new one.
function resetConversation() {
  for (const controller of controllers.values()) controller.abort();
  controllers.clear();
  brain.forget();
  send('reset');
}

// ---- Brain settings window ----
ipcMain.handle('brain:get', () => {
  const keys = loadKeys();
  const providers = {};
  for (const [id, preset] of Object.entries(brain.PRESETS)) {
    providers[id] = { ...preset, ...providerCfg(id), hasKey: Boolean(keys[id]) };
  }
  return { active: brainCfg.active, providers };
});

// form: { id, baseUrl, model, vision, key } - key undefined means "keep the saved one"
const fromForm = (form) => runtime(form.id, {
  baseUrl: String(form.baseUrl || '').trim() || brain.PRESETS[form.id].baseUrl,
  model: brain.PRESETS[form.id].fixedModel ? brain.PRESETS[form.id].model : String(form.model || '').trim(),
  vision: Boolean(form.vision),
  ...(form.key ? { apiKey: String(form.key).trim() } : {}),
});

ipcMain.handle('brain:models', (_e, form) => brain.listModels(fromForm(form)));

ipcMain.handle('brain:test', async (_e, form) => {
  const result = await brain.think({ kind: 'typed', text: 'Say hello in a few words and wave.' }, { x: 0.5, depth: 0 }, fromForm(form), false);
  return { ok: result.ok, say: result.say, actions: result.actions.map((a) => a.type) };
});

ipcMain.handle('brain:save', (_e, form) => {
  try {
    const rt = fromForm(form);
    if (form.key !== undefined) saveKey(form.id, String(form.key).trim());
    if (form.keyOnly) {
      send('retry'); // a new key may be what the brain was missing
      return { ok: true };
    }
    useBrain(form.id, { baseUrl: rt.baseUrl, model: rt.model, vision: rt.vision });
    if (form.id === 'ollama') refreshOllamaModels();
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error.message };
  }
});

// ---- lifecycle ----
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', summon);

  app.whenReady().then(() => {
    // The only web content is our own local pages; the one permission they may
    // use is the camera, and only while "See (camera)" is ticked.
    session.defaultSession.setPermissionRequestHandler((_wc, permission, allow) => allow(permission === 'media' && prefs.camera));
    session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media' && prefs.camera);

    if (MAC) app.dock.hide(); // a menu-bar app: no Dock icon
    loadBrainCfg();
    brain.warmUp(runtime());
    createOverlay();
    tray = new Tray(trayIcon());
    tray.setToolTip('Ai-01');
    if (!MAC) tray.on('click', toggle); // on the Mac a click opens the menu instead
    refreshTray();
    refreshOllamaModels();

    const failed = [[HOTKEY_SUMMON, toggle], [HOTKEY_TALK, talk], [HOTKEY_LISTEN, () => setListening(!prefs.listen)]]
      .filter(([keys, fn]) => !globalShortcut.register(keys, fn))
      .map(([keys]) => keys);
    if (failed.length) console.warn('Could not register hotkeys (in use by another app):', failed.join(', '));

    screen.on('display-metrics-changed', fitOverlayToDisplay);
    overlay.webContents.once('did-finish-load', () => { pushPrefs(); summon(); });
    if (DEBUG_SPEECH) overlay.webContents.on('console-message', (e) => { if (String(e.message).startsWith('[speech]')) console.log(e.message); });

    // AI01_SELFTEST=<png path>: start silently, save a picture of the overlay after a few seconds, then quit.
    if (process.env.AI01_SELFTEST) {
      prefs.voice = false;
      overlay.webContents.on('console-message', (_e, _level, message) => console.log('[renderer]', message));
      setTimeout(async () => {
        fs.writeFileSync(process.env.AI01_SELFTEST, (await overlay.webContents.capturePage()).toPNG());
        app.quit();
      }, 6000);
    }
  });

  app.on('will-quit', () => { globalShortcut.unregisterAll(); stopListening(); });
  app.on('window-all-closed', () => { /* keep running in the tray */ });
}
