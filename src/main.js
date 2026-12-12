const { app, BrowserWindow, Tray, Menu, clipboard, globalShortcut, ipcMain, nativeImage, powerMonitor, screen, safeStorage, session, shell, systemPreferences, utilityProcess } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Sprite = require('./sprite.js');
const brain = require('./brain.js');
const doctor = require('./doctor.js');
const Presence = require('./core/presence.js');
const Commands = require('./core/commands.js');
const Activity = require('./core/activity.js');
const Voices = require('./core/voices.js');
const Kokoro = require('./voice/kokoro.js');
const SpeechApi = require('./voice/speech-api.js');

const HOTKEY_SUMMON = 'Control+Alt+N';
const HOTKEY_TALK = 'Control+Alt+T';
const HOTKEY_LISTEN = 'Control+Alt+L';

// AI01_SELFTEST=<png path>: run beside an installed copy with a throwaway profile.
if (process.env.AI01_SELFTEST) app.setPath('userData', path.join(os.tmpdir(), 'ai01-selftest'));
// AI01_PROFILE=<dir>: keep settings and keys in that folder instead (try a first run, or a second profile).
if (process.env.AI01_PROFILE) app.setPath('userData', path.resolve(process.env.AI01_PROFILE));
// electron . --doctor: print the setup check and exit (1 if anything failed).
const DOCTOR_CLI = process.argv.includes('--doctor');

const MAC = process.platform === 'darwin';
// AI01_DEBUG_SPEECH=1: log speech timings from the overlay to this console.
const DEBUG_SPEECH = process.env.AI01_DEBUG_SPEECH === '1';

let overlay = null;
let settingsWin = null;
let doctorWin = null;
let setupWin = null;
let activityWin = null;
let voiceWin = null;
let tray = null;
let listener = null; // speech-recognition child process while the microphone is on
let present = false; // is Ai-01 on screen (or on the way in)?

// What Ai-01 is allowed to do. Microphone and camera start off and are only
// ever switched on from the tray menu or the listen hotkey.
const prefs = { alive: true, voice: true, listen: false, camera: false };

// ---- brain configuration (saved between runs) ----
const brainFile = () => path.join(app.getPath('userData'), 'brain.json');
const keyFile = () => path.join(app.getPath('userData'), 'keys.bin');
// idle: the brain for ticks and welcome-backs, { id, model }; null = the main brain (S11).
const brainCfg = { active: 'ollama', idle: null, providers: {} };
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
    if (saved.idle && brain.PRESETS[saved.idle.id]) brainCfg.idle = { id: saved.idle.id, model: String(saved.idle.model || '') };
    Object.assign(brainCfg.providers, saved.providers);
  } catch { /* first run: keep the defaults */ }
}

// ---- voice settings (S12), saved between runs in voice.json ----
const voiceFile = () => path.join(app.getPath('userData'), 'voice.json');
let voiceCfg = { ...Voices.DEFAULTS };
// The system language: what "Automatic" means for the voice and for the model.
const systemLang = () => (app.getPreferredSystemLanguages()[0] || app.getLocale() || 'en-US');

function loadVoiceCfg() {
  try {
    voiceCfg = Voices.normalize(JSON.parse(fs.readFileSync(voiceFile(), 'utf8')));
  } catch { /* no voice.json yet: the defaults */ }
  applyLanguage();
}

// The model answers in the voice's language: the chosen one, or the system's.
function applyLanguage() {
  brain.setLanguage(Voices.languageLine(voiceCfg.lang || systemLang()));
}

function saveVoiceCfg(form) {
  voiceCfg = Voices.normalize(form);
  fs.writeFileSync(voiceFile(), JSON.stringify(voiceCfg, null, 2));
  applyLanguage();
  pushPrefs();
  return voiceCfg;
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

// Everything brain.js needs to talk to one provider. who: a provider id, or a role:
// 'main' (the active brain) or 'idle' (the idle brain, or the main one when it's "same").
// The idle brain uses its provider's saved address and key; only the model can differ.
function runtime(who = 'main', override = {}) {
  let id = who;
  if (who === 'main' || who === 'idle') {
    const role = Activity.resolveRole(brainCfg, who, (pid) => Boolean(brain.PRESETS[pid]));
    id = role.id;
    if (role.model && !brain.PRESETS[id].fixedModel) override = { model: role.model, ...override };
  }
  return { id, kind: brain.PRESETS[id].kind, ...providerCfg(id), apiKey: loadKeys()[id] || null, ...override };
}

// Two runtimes that would send the same request to the same place.
const sameBrain = (a, b) => a.id === b.id && a.model === b.model && a.baseUrl === b.baseUrl;

// Load the local models now: the main brain, and the idle one when it's a different one.
function warmUpBrains() {
  const main = runtime('main');
  const idle = runtime('idle');
  brain.warmUp(main);
  if (!sameBrain(main, idle)) brain.warmUp(idle);
}

// Writing brain.json also ends the first run (see firstRunCheck).
function saveBrainCfg() {
  fs.writeFileSync(brainFile(), JSON.stringify(brainCfg, null, 2));
}

function useBrain(id, change) {
  brainCfg.active = id;
  if (change) brainCfg.providers[id] = { ...brainCfg.providers[id], ...change };
  saveBrainCfg();
  closeSetup(true); // a brain was chosen: the first-run window has done its job
  resetConversation(); // a different mind starts with a clean memory
  warmUpBrains();
  refreshTray();
}

// The idle brain shares the conversation, so changing it keeps the memory (no forget()).
function useIdleBrain(idle) {
  brainCfg.idle = idle && brain.PRESETS[idle.id] ? { id: idle.id, model: String(idle.model || '') } : null;
  saveBrainCfg();
  warmUpBrains();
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
  pushPrefs(); // the scope light on Ai-01's head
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
    pushPrefs();
    send('note', problem || "I can't hear anything: speech recognition didn't start. Check that a microphone is connected.");
    refreshTray();
  });
}

function stopListening() {
  if (!listener) return;
  const child = listener;
  listener = null;
  child.kill();
  pushPrefs();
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
    width: 540, height: 860, resizable: false, minimizable: false, maximizable: false,
    title: 'Ai-01 - Brain settings', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  settingsWin.loadFile(path.join(__dirname, 'renderer', 'settings.html'));
  settingsWin.on('closed', () => { settingsWin = null; });
}

function openVoice() {
  if (voiceWin) return voiceWin.focus();
  voiceWin = new BrowserWindow({
    width: 520, height: 820, resizable: true, minimizable: false, maximizable: false,
    title: 'Ai-01 - Voice settings', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  voiceWin.loadFile(path.join(__dirname, 'renderer', 'voice.html'));
  voiceWin.on('closed', () => { voiceWin = null; });
}

function openActivity() {
  if (activityWin) return activityWin.focus();
  activityWin = new BrowserWindow({
    width: 760, height: 620, minimizable: false, maximizable: false,
    title: 'Ai-01 - Activity', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  activityWin.loadFile(path.join(__dirname, 'renderer', 'activity.html'));
  activityWin.on('closed', () => { activityWin = null; });
}

function openDoctor() {
  if (doctorWin) return doctorWin.focus();
  doctorWin = new BrowserWindow({
    width: 620, height: 700, minimizable: false, maximizable: false,
    title: 'Ai-01 - Check my setup', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  doctorWin.loadFile(path.join(__dirname, 'renderer', 'doctor.html'));
  doctorWin.on('closed', () => { doctorWin = null; });
}

// ---- first run: no brain.json yet ----
// If the brain doesn't answer, offer to set one up instead of only saying
// "I can't reach my local model". brain.json is written once a choice works.
let setupDone = false;

function openSetup() {
  if (setupWin) return setupWin.focus();
  setupDone = false;
  setupWin = new BrowserWindow({
    width: 560, height: 680, resizable: false, minimizable: false, maximizable: false,
    title: 'Ai-01 - Give Ai-01 a brain', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  setupWin.loadFile(path.join(__dirname, 'renderer', 'setup.html'));
  setupWin.on('closed', () => {
    setupWin = null;
    if (!setupDone) send('note', 'When you want to give me a brain, open my tray menu and choose Check my setup, or Brain settings.');
  });
}

function closeSetup(done) {
  if (done) setupDone = true;
  if (setupWin) setupWin.close();
}

async function firstRunCheck() {
  const { results } = await doctor.brainChecks(doctorCtx());
  if (fs.existsSync(brainFile())) return; // chosen meanwhile, from the tray
  if (doctor.brainWorks(results)) saveBrainCfg();
  else openSetup();
}

// ---- the setup check ----
let hotkeyState = null; // { all, failed } once the hotkeys have been registered

// How many speech voices the system offers, asked from a hidden page.
async function voiceCount() {
  const probe = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } });
  try {
    await probe.loadURL('about:blank');
    return await probe.webContents.executeJavaScript(`new Promise((resolve) => {
      const count = () => speechSynthesis.getVoices().length;
      if (count() > 0) return resolve(count());
      speechSynthesis.addEventListener('voiceschanged', () => resolve(count()), { once: true });
      setTimeout(() => resolve(count()), 2000);
    })`);
  } catch {
    return null;
  } finally {
    probe.destroy();
  }
}

// Windows: can the built-in recogniser start, and is there a microphone for it?
const SPEECH_PROBE = `
try { Add-Type -AssemblyName System.Speech } catch { '#unavailable'; exit }
try { $engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine } catch { '#norecognizer'; exit }
try { $engine.SetInputToDefaultAudioDevice(); '#ok' } catch { '#nomicrophone' }
`;

function speechProbe() {
  if (MAC) return Promise.resolve(canListen() ? 'ok' : 'unavailable');
  return new Promise((resolve) => {
    const encoded = Buffer.from(SPEECH_PROBE, 'utf16le').toString('base64');
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { windowsHide: true });
    let out = '';
    const timer = setTimeout(() => { child.kill(); resolve('error'); }, 20000);
    child.stdout.on('data', (chunk) => { out += chunk; });
    child.on('error', () => { clearTimeout(timer); resolve('error'); });
    child.on('close', () => {
      clearTimeout(timer);
      const code = (out.match(/#(\w+)/) || [])[1];
      resolve(['ok', 'nomicrophone', 'norecognizer', 'unavailable'].includes(code) ? code : 'error');
    });
  });
}

function doctorCtx(rt = runtime()) {
  const preset = brain.PRESETS[rt.id];
  const osChecks = process.platform === 'win32' || MAC;
  return {
    rt, brain, label: preset.label, needsKey: preset.needsKey,
    camera: prefs.camera, platform: process.platform,
    voiceCount,
    speechProbe: osChecks ? speechProbe : undefined,
    mediaAccess: osChecks ? (type) => systemPreferences.getMediaAccessStatus(type) : undefined,
    hotkeys: hotkeyState,
  };
}

async function runDoctor() {
  const ctx = doctorCtx();
  const results = await doctor.runChecks(ctx);
  const text = doctor.report(results, {
    version: app.getVersion(), platform: process.platform, arch: process.arch,
    brain: `${ctx.label}, ${ctx.rt.model || 'no model chosen'}`, secret: ctx.rt.apiKey,
  });
  return { results, report: text, brainWorks: doctor.brainWorks(results) };
}

// Register the hotkeys and remember which ones another app already holds.
function registerHotkeys(keys) {
  const failed = keys.filter(([combo, fn]) => !globalShortcut.register(combo, fn)).map(([combo]) => combo);
  hotkeyState = { all: keys.map(([combo]) => combo), failed };
  return failed;
}

// ---- summon / dismiss ----
function send(channel, arg) {
  if (overlay) overlay.webContents.send(`npc:${channel}`, arg);
}

function pushPrefs() {
  // listen: the microphone is really running (not just ticked), for the light on its head
  send('prefs', { alive: prefs.alive, voice: prefs.voice, camera: prefs.camera, listen: Boolean(listener), mac: MAC, debugSpeech: DEBUG_SPEECH, voiceCfg, systemLang: systemLang() });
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

// Tray "Look now": the text box opens with /look already typed.
function lookNow() {
  if (!present) summon();
  send('look');
}

// ---- tray ----
// sensing: the microphone or camera is on, shown by the scope light (S10).
function trayIcon(sensing = false) {
  const rgba = Sprite.draw({ dir: 'front', status: { sensing, t: Sprite.STEPS / 2 } });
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

// /look: one picture even while See is off. The overlay may open the camera once,
// within LOOK_WINDOW ms; the allowance clears itself after one request or on expiry.
const LOOK_WINDOW = 5000;
let lookUntil = 0;
const lookAllowed = () => Date.now() < lookUntil;
function mediaAllowed(consume) {
  if (prefs.camera) return true;
  if (!lookAllowed()) return false;
  if (consume) lookUntil = 0;
  return true;
}

function brainMenu() {
  const P = brain.PRESETS;
  const current = providerCfg('ollama').model;
  const local = ollamaModels.includes(current) ? ollamaModels : [current, ...ollamaModels];
  const others = Object.keys(P).filter((id) => id !== 'ollama' && providerCfg(id).model);
  const active = providerCfg(brainCfg.active);
  return {
    label: `Brain: ${active.model || P[brainCfg.active].label} · Idle: ${idleLabel()}`,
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

// "same", or the idle brain's model (with its provider when that differs from the main one).
function idleLabel() {
  if (!brainCfg.idle) return 'same';
  const rt = runtime('idle');
  const model = rt.model || brain.PRESETS[rt.id].label;
  return rt.id === brainCfg.active || rt.id === 'ollama' ? model : `${brain.PRESETS[rt.id].label}: ${model}`;
}

// The brain's health as the overlay last reported it: { ok, code }.
let brainHealth = { ok: true, code: null };
const BRAIN_TROUBLE = { auth: 'key not accepted', model: 'model not found' };

function brainRetryItem() {
  if (brainHealth.ok) return [];
  const what = BRAIN_TROUBLE[brainHealth.code] || 'not responding';
  return [{ label: `Brain: ${what} (Retry now)`, click: () => send('retry') }];
}

// Mic or camera live: the camera counts only while Ai-01 is here (it closes on leaving).
const sensing = () => Boolean(listener) || (prefs.camera && present);
let traySensing = false;

function refreshTray() {
  if (!tray) return;
  if (sensing() !== traySensing) {
    traySensing = sensing();
    tray.setImage(trayIcon(traySensing));
  }
  const flag = (name) => (item) => { prefs[name] = item.checked; pushPrefs(); };
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: present ? 'Send Ai-01 away' : 'Call Ai-01', accelerator: HOTKEY_SUMMON, click: toggle },
    { label: 'Type to Ai-01', accelerator: HOTKEY_TALK, click: talk },
    { label: 'Look now (one picture)', click: lookNow },
    { type: 'separator' },
    { label: 'Alive (the model decides what it does)', type: 'checkbox', checked: prefs.alive, click: flag('alive') },
    { label: 'Speak aloud', type: 'checkbox', checked: prefs.voice, click: flag('voice') },
    { label: 'Sound effects', type: 'checkbox', checked: voiceCfg.sfx, click: (item) => saveVoiceCfg({ ...voiceCfg, sfx: item.checked }) },
    { label: 'Voice settings...', click: openVoice },
    { label: canListen() ? 'Listen (microphone)' : 'Listen (not available in this build)', type: 'checkbox', checked: prefs.listen, enabled: canListen(), accelerator: HOTKEY_LISTEN, click: (item) => setListening(item.checked) },
    { label: 'See (camera)', type: 'checkbox', checked: prefs.camera, click: (item) => setCamera(item.checked) },
    { type: 'separator' },
    brainMenu(),
    ...brainRetryItem(),
    { label: 'Activity...', click: openActivity },
    { label: 'Check my setup...', click: openDoctor },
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

// The last turns, metadata only (S11): never what was said, typed, heard or seen.
const activity = Activity.createLog();

// One line in the activity log for a finished turn.
function logTurn(event, role, rt, started, result) {
  const code = result.aborted ? 'cancelled' : result.stale ? 'stale' : result.error?.code;
  activity.add({
    at: started, kind: event.kind, role, provider: rt.id, model: rt.model,
    ms: Date.now() - started, ok: result.ok, code,
    image: result.image, clip: event.shared === 'clipboard',
    inTokens: result.usage?.inTokens, outTokens: result.usage?.outTokens,
  });
}

ipcMain.handle('npc:chat', async (_e, event, body, requestId) => {
  const controller = new AbortController();
  controllers.set(requestId, controller);
  const role = Activity.roleFor(event.kind); // ticks and welcome-backs: the idle brain
  const rt = runtime(role);
  const started = Date.now();
  try {
    const result = await brain.think(event, body, rt, true, controller.signal);
    if (result.error) console.warn(`[brain] ${new Date().toISOString().slice(11, 19)} ${event.kind} (${role}) failed: ${result.error.code}`);
    logTurn(event, role, rt, started, result);
    delete result.usage; // the overlay doesn't need these
    delete result.image;
    return result;
  } catch (error) {
    logTurn(event, role, rt, started, { ok: false, error: { code: 'error' } });
    throw error;
  } finally {
    if (controllers.get(requestId) === controller) controllers.delete(requestId);
  }
});

// /look: may the overlay take one picture? { ok } or { ok: false, say }.
ipcMain.handle('npc:look-once', async () => {
  if (!(await brain.canSee(runtime()))) {
    return { ok: false, say: "My brain can't see pictures. Choose a model with vision in Brain settings, then try /look again." };
  }
  if (!prefs.camera && MAC && !(await systemPreferences.askForMediaAccess('camera'))) {
    return { ok: false, say: "I'm not allowed to use the camera. Allow Ai-01 under Camera in System Settings, Privacy & Security." };
  }
  lookUntil = Date.now() + LOOK_WINDOW;
  console.log('[camera] one picture allowed for /look');
  return { ok: true };
});

// /clip: the overlay has no clipboard of its own. Capped, with a secret check, for the preview.
ipcMain.handle('npc:clipboard', async () => Commands.clip(await clipboard.readText())); // a Promise in Electron 45

ipcMain.on('npc:cancel', (_e, id) => controllers.get(id)?.abort());

// Forget the conversation: nothing already asked may answer into the new one.
function resetConversation() {
  for (const controller of controllers.values()) controller.abort();
  controllers.clear();
  brain.forget();
  send('reset');
}

// ---- Voice settings window ----
ipcMain.handle('voice:get', () => ({ cfg: voiceCfg, defaults: Voices.DEFAULTS, systemLang: systemLang() }));
ipcMain.handle('voice:save', (_e, form) => {
  // The speech-service key goes to safeStorage, never into voice.json.
  if (form && form.apiKey !== undefined) saveKey('speech-api', String(form.apiKey).trim());
  // Sound effects on/off belongs to the tray; the window never changes it.
  return saveVoiceCfg({ ...form, sfx: voiceCfg.sfx });
});

// ---- Voice engines (S13): Kokoro on this computer, or a speech API ----
let kokoro = null;
const getKokoro = () => kokoro || (kokoro = Kokoro.createKokoro({
  userData: app.getPath('userData'),
  utilityProcess,
  workerPath: path.join(__dirname, 'voice', 'kokoro-worker.js'),
  log: (what, extra) => console.log(`[voice] ${what}`, extra ? JSON.stringify(extra) : ''),
}));
let lastVoiceError = ''; // shown in the voice window
const voiceJobs = new Map(); // overlay request id -> AbortController

function engineStatus() {
  return { kokoro: getKokoro().status(), apiKey: Boolean(loadKeys()['speech-api']), lastError: lastVoiceError };
}
const toVoiceWin = (channel, arg) => { if (voiceWin && !voiceWin.isDestroyed()) voiceWin.webContents.send(`npc:${channel}`, arg); };

// One sentence -> audio. Engine and settings come from the saved voiceCfg unless the voice
// window previews unsaved ones. Returns { pcm, sampleRate } (Kokoro) or { bytes } (API).
async function synthesize(text, cfg, signal) {
  const c = Voices.normalize(cfg || voiceCfg);
  if (c.engine === 'kokoro') return getKokoro().synth(text, c.kokoroVoice, c.rate, signal);
  if (c.engine === 'speech-api') return SpeechApi.synth(text, c.api, (cfg && cfg.apiKey) || loadKeys()['speech-api'], c.rate, signal);
  throw new Error('the system voice speaks in the overlay');
}

ipcMain.handle('voice:synth', async (_e, text, requestId, cfg) => {
  const controller = new AbortController();
  voiceJobs.set(requestId, controller);
  try {
    return { ok: true, audio: await synthesize(text, cfg, controller.signal) };
  } catch (error) {
    if (controller.signal.aborted) return { ok: false, aborted: true };
    lastVoiceError = `${new Date().toLocaleTimeString()}: ${error.message}`;
    console.warn('[voice] falling back to the system voice:', error.message);
    toVoiceWin('voice-status', engineStatus());
    return { ok: false, error: error.message };
  } finally {
    voiceJobs.delete(requestId);
  }
});
ipcMain.on('voice:cancel', (_e, requestId) => {
  const c = voiceJobs.get(requestId);
  if (c) c.abort();
});
ipcMain.handle('voice:status', () => engineStatus());
ipcMain.handle('voice:install', async (e) => {
  try {
    // progress goes to the window that asked
    await getKokoro().install((st) => { if (!e.sender.isDestroyed()) e.sender.send('npc:voice-progress', st); });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: getKokoro().status().lastError || error.message };
  }
});
ipcMain.handle('voice:install-cancel', () => getKokoro().cancelInstall());
ipcMain.handle('voice:remove', () => { getKokoro().remove(); return engineStatus(); });

// ---- Brain settings window ----
ipcMain.handle('brain:get', () => {
  const keys = loadKeys();
  const providers = {};
  for (const [id, preset] of Object.entries(brain.PRESETS)) {
    providers[id] = { ...preset, ...providerCfg(id), hasKey: Boolean(keys[id]) };
  }
  return { active: brainCfg.active, idle: brainCfg.idle, providers };
});

// Brain for idle moments. form: { same: true } or { id, model }.
ipcMain.handle('brain:save-idle', (_e, form) => {
  try {
    if (form?.same) useIdleBrain(null);
    else {
      if (!brain.PRESETS[form?.id]) throw new Error('Unknown provider.');
      const model = brain.PRESETS[form.id].fixedModel ? '' : String(form.model || '').trim();
      if (!brain.PRESETS[form.id].fixedModel && !model) throw new Error('Choose a model first.');
      useIdleBrain({ id: form.id, model });
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error.message };
  }
});

// Test the idle choice with the provider's saved address and key. form: { same } or { id, model }.
ipcMain.handle('brain:test-idle', async (_e, form) => {
  const rt = form?.same ? runtime('main') : runtime(form.id, brain.PRESETS[form.id]?.fixedModel ? {} : { model: String(form.model || '').trim() });
  const result = await brain.think({ kind: 'tick', text: '60' }, { x: 0.5, depth: 0 }, rt, false);
  return { ok: result.ok, say: result.say, actions: result.actions.map((a) => a.type) };
});

// The Activity window: the list, totals, presence and which brains are in use.
ipcMain.handle('activity:get', () => {
  const main = runtime('main');
  const idle = runtime('idle');
  return {
    entries: activity.list(),
    totals: activity.totals(),
    presence: presence.state,
    brains: {
      main: `${brain.PRESETS[main.id].label}: ${main.model || '(no model)'}`,
      idle: brainCfg.idle ? `${brain.PRESETS[idle.id].label}: ${idle.model || '(no model)'}` : 'same as the main brain',
    },
  };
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

// ---- setup check and first-run windows ----
ipcMain.handle('doctor:run', () => runDoctor());
ipcMain.on('doctor:setup', openSetup);
ipcMain.on('app:copy', (_e, text) => clipboard.writeText(String(text).slice(0, 20000)));
ipcMain.on('setup:ollama-site', () => shell.openExternal('https://ollama.com/download'));
ipcMain.on('setup:cloud', openSettings);
ipcMain.on('setup:later', () => closeSetup(false));
// "Check again": does Ollama on this computer answer now? If it does, use it.
ipcMain.handle('setup:check', async () => {
  const { results } = await doctor.brainChecks(doctorCtx(runtime('ollama')));
  const ok = doctor.brainWorks(results);
  if (ok) {
    useBrain('ollama'); // saves brain.json and closes this window
    send('retry');
    send('note', 'I have a brain now. Thank you!');
  }
  return { ok, results, model: providerCfg('ollama').model };
});
ipcMain.handle('setup:get', () => ({ model: providerCfg('ollama').model }));

// ---- presence: pause when nobody's there (S08) ----
// Locked, asleep or idle 20 minutes: away, and the overlay stops thinking; idle 10
// minutes: slow. Idle time counts only keyboard and mouse, so a long video looks idle.
const presence = Presence.create();

function applyPresence(change) {
  if (!change) return;
  console.warn(`[presence] ${new Date().toISOString().slice(11, 19)} ${change.state} (${change.reason}, away ${change.awaySeconds}s${change.back ? ', back' : ''})`);
  send('presence', change);
}

// true when the session is locked; Windows and macOS report it, elsewhere only "locked" is trusted.
function screenLocked() {
  const state = powerMonitor.getSystemIdleState(1);
  if (state === 'locked') return true;
  return MAC || process.platform === 'win32' ? false : undefined;
}

function watchPresence() {
  powerMonitor.on('lock-screen', () => applyPresence(presence.lock()));
  powerMonitor.on('unlock-screen', () => applyPresence(presence.unlock()));
  powerMonitor.on('suspend', () => applyPresence(presence.suspend()));
  // Windows often locks on waking: wait a moment, so Ai-01 doesn't greet a lock screen.
  powerMonitor.on('resume', () => setTimeout(() => {
    if (screenLocked()) applyPresence(presence.lock());
    applyPresence(presence.resume());
  }, 3000));
  setInterval(() => applyPresence(presence.idle(powerMonitor.getSystemIdleTime(), screenLocked())), Presence.POLL_SECONDS * 1000);
}

// ---- electron . --doctor ----
async function doctorCli(alone) {
  loadBrainCfg();
  if (alone) {
    registerHotkeys([[HOTKEY_SUMMON, () => {}], [HOTKEY_TALK, () => {}], [HOTKEY_LISTEN, () => {}]]);
    globalShortcut.unregisterAll();
  }
  const { results, report } = await runDoctor();
  process.stdout.write(`${report}\n`);
  app.exit(results.some((r) => r.status === 'fail') ? 1 : 0);
}

// ---- lifecycle ----
if (DOCTOR_CLI) {
  // A running Ai-01 holds the hotkeys, so they are only checked when it isn't running.
  const alone = app.requestSingleInstanceLock({ doctor: true });
  app.on('window-all-closed', () => { /* the voice probe window closing must not quit early */ });
  app.whenReady().then(() => doctorCli(alone));
} else if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, _argv, _cwd, data) => { if (!data?.doctor) summon(); });

  app.whenReady().then(() => {
    // The only web content is our own local pages; the one permission they may
    // use is the camera, and only while "See (camera)" is ticked, or once for /look.
    session.defaultSession.setPermissionRequestHandler((_wc, permission, allow) => allow(permission === 'media' && mediaAllowed(true)));
    session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media' && mediaAllowed(false));

    if (MAC) app.dock.hide(); // a menu-bar app: no Dock icon
    const firstRun = !fs.existsSync(brainFile());
    loadBrainCfg();
    brain.setLocale(app.getSystemLocale()); // the clock in each event's note
    loadVoiceCfg();
    warmUpBrains();
    createOverlay();
    watchPresence();
    tray = new Tray(trayIcon());
    tray.setToolTip('Ai-01');
    if (!MAC) tray.on('click', toggle); // on the Mac a click opens the menu instead
    refreshTray();
    refreshOllamaModels();

    const failed = registerHotkeys([[HOTKEY_SUMMON, toggle], [HOTKEY_TALK, talk], [HOTKEY_LISTEN, () => setListening(!prefs.listen)]]);
    if (failed.length) console.warn('Could not register hotkeys (in use by another app):', failed.join(', '));

    screen.on('display-metrics-changed', fitOverlayToDisplay);
    overlay.webContents.once('did-finish-load', () => {
      pushPrefs();
      summon();
      if (firstRun && !process.env.AI01_SELFTEST) firstRunCheck();
    });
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

  app.on('will-quit', () => { globalShortcut.unregisterAll(); stopListening(); if (kokoro) kokoro.stop(); });
  app.on('window-all-closed', () => { /* keep running in the tray */ });
}
