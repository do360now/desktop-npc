const { app, BrowserWindow, Tray, Menu, Notification, clipboard, desktopCapturer, dialog, globalShortcut, ipcMain, nativeImage, powerMonitor, screen, safeStorage, session, shell, systemPreferences, utilityProcess } = require('electron');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Sprite = require('./sprite.js');
const brain = require('./brain.js');
const doctor = require('./doctor.js');
const Presence = require('./core/presence.js');
const Commands = require('./core/commands.js');
const Activity = require('./core/activity.js');
const Where = require('./core/where.js');
const WinSize = require('./core/winsize.js');
const BuildId = require('./core/buildid.js');
const AwayList = require('./core/awaylist.js');
const Bus = require('./core/bus.js');
const Memory = require('./core/memory.js');
const Transcript = require('./core/transcript.js');
const { jsonStore, writeJson } = require('./store.js');
const { createReminders } = require('./reminders.js');
const Voices = require('./core/voices.js');
const Wake = require('./core/wake.js');
const Kokoro = require('./voice/kokoro.js');
const SpeechApi = require('./voice/speech-api.js');
const WinCtx = require('./core/winctx.js');
const { createWindowWatch, helperCommand, raiseWindow } = require('./windows.js');
const { clickOnce } = require('./click.js'); // S33
const Hub = require('./hub.js');
const HubLink = require('./hublink.js');
const HubPolicy = require('./core/hubpolicy.js');
const Courier = require('./core/courier.js');
const Private = require('./core/private.js');
const Desk = require('./core/desk.js');
const Point = require('./core/point.js');
const FrontShot = require('./core/screen.js'); // S30 (Electron's own `screen` is the displays)
const Click = require('./core/click.js');
const Contacts = require('./core/contacts.js');
const Mail = require('./mail.js');
const Email = require('./core/email.js');
const Drafts = require('./core/drafts.js');
const Quiet = require('./core/quiet.js');
const { createChatGPT } = require('./chatgpt.js');
const { createVault } = require('./core/vault.js');
const ClaudeLogin = require('./claude-login.js');
const IpcGuard = require('./core/ipcguard.js');
const KeyHome = require('./core/keyhome.js');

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
let memoryWin = null;
let remindersWin = null;
let appsWin = null;

// Every command a page can call is registered through this: only from its own window (S39).
const ipc = IpcGuard.create({
  ipcMain,
  windowOf: (name) => ({
    overlay, settings: settingsWin, voice: voiceWin, memory: memoryWin, reminders: remindersWin, apps: appsWin, activity: activityWin,
    doctor: doctorWin, setup: setupWin, hub: hubWin, desk: deskWin, contacts: contactsWin, mail: mailWin,
  })[name],
  log: (channel) => console.warn(`[ipc] refused ${channel}: not from its own window`),
});
let tray = null;
let listener = null; // speech-recognition child process while the microphone is on
let present = false; // is Ai-01 on screen (or on the way in)?

// The nervous system (S20): inputs, replies, state, speech and reminders pass through
// here; the activity panel (and S21/S22) subscribe. Metadata only: see src/core/bus.js.
const bus = Bus.create();
// AI01_DEBUG_BUS=1: print every bus event (metadata only) to this console.
if (process.env.AI01_DEBUG_BUS === '1') for (const type of Bus.TYPES) bus.on(type, (p) => console.log(`[bus] ${type}`, JSON.stringify(p)));

// What Ai-01 is allowed to do. Microphone and camera start off and are only
// ever switched on from the tray menu or the listen hotkey.
const prefs = { alive: true, voice: true, camera: false }; // listening: listenMode below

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
    // OpenAI only (S34): an API key, or the user's ChatGPT plan
    ...(id === 'openai' ? { auth: saved.auth === 'chatgpt' ? 'chatgpt' : 'key' } : {}),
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

const writeVoiceCfg = (cfg) => writeJson(voiceFile(), cfg);
function saveVoiceCfg(form) {
  voiceCfg = Voices.normalize(form);
  writeVoiceCfg(voiceCfg);
  applyLanguage();
  pushPrefs();
  return voiceCfg;
}

// API keys, one per provider, encrypted by the system (Windows: DPAPI) via safeStorage.
const vaultLog = (what) => (line) => console.warn(`[${what}] ${line}`);
const KEYS_UNREAD = "I can't read your saved keys right now, so I changed nothing. Restart Ai-01 and try again. If it keeps happening, move keys.bin out of Ai-01's settings folder and enter your keys again.";
const keyVault = createVault({
  unreadable: KEYS_UNREAD,
  file: keyFile, storage: safeStorage, fs, empty: Object.freeze({}), log: vaultLog('keys'),
  encode: JSON.stringify,
  decode: (text) => {
    const keys = JSON.parse(text);
    if (!keys || typeof keys !== 'object') throw new Error('not keys');
    return keys;
  },
});
const loadKeys = () => keyVault.value(); // read only: change them with saveKey

// only(what is stored now), when given: false saves nothing and throws with the code 'changed'.
const saveKey = (id, key, only) => keyVault.update((saved) => {
  if (only && !only(saved[id])) throw Object.assign(new Error('It changed in the meantime.'), { code: 'changed' });
  const keys = { ...saved };
  if (key) keys[id] = key; else delete keys[id];
  return keys;
});

// S40, S43: before an address changes. Keys that couldn't be read get another try; while they
// stay unreadable there may be one saved, so the address stays.
const readKeys = async () => { if (!keyVault.known()) await keyVault.refresh(); };
const askAgain = (what, orRemove) => (keyVault.known() ? KeyHome.say(what, orRemove) : KEYS_UNREAD);

// Both files are read before anything asks for a secret. Never throws.
const loadSecrets = () => Promise.all([keyVault.refresh(), mailVault.refresh()]);

// The settings windows save one at a time (S41): saving a secret takes a moment, and another
// save in between could pair it with an address it was not typed for (S40).
let lastSave = Promise.resolve();
const oneSave = (handler) => (...args) => {
  const run = lastSave.then(() => handler(...args));
  lastSave = run.catch(() => {});
  return run;
};

// Sign in with ChatGPT (S34). The tokens live with the API keys and are never handed to a
// page: only chatgpt.status() is.
const chatgpt = createChatGPT({
  load: () => loadKeys().chatgpt || null,
  reload: async () => { await keyVault.refresh(); return loadKeys().chatgpt || null; },
  save: (account, only) => saveKey('chatgpt', account, only),
  canSave: () => keyVault.available() && keyVault.known(),
  open: (url) => shell.openExternal(url),
});
// The provider's name in menus and windows, saying when it runs on the ChatGPT plan.
const brainLabel = (id) => brain.PRESETS[id].label + (providerCfg(id).auth === 'chatgpt' ? ' (ChatGPT plan)' : '');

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
  const rt = { id, kind: brain.PRESETS[id].kind, ...providerCfg(id), apiKey: loadKeys()[id] || null, ...override };
  // On the plan the key is not even handed over, so nothing can fall back to it.
  return rt.auth === 'chatgpt' ? { ...rt, kind: 'chatgpt', baseUrl: brain.PRESETS[id].baseUrl, apiKey: null, token: chatgpt.token } : rt;
}

// Two runtimes that would send the same request to the same place.
const sameBrain = (a, b) => a.id === b.id && a.kind === b.kind && a.model === b.model && a.baseUrl === b.baseUrl;

// Load the local models now: the main brain, and the idle one when it's a different one.
function warmUpBrains() {
  const main = runtime('main');
  const idle = runtime('idle');
  brain.warmUp(main);
  if (!sameBrain(main, idle)) brain.warmUp(idle);
}

// Writing brain.json also ends the first run (see firstRunCheck).
function saveBrainCfg(cfg = brainCfg) {
  writeJson(brainFile(), cfg);
}

const brainCfgWith = (id, change) => ({ ...brainCfg, active: id, providers: change ? { ...brainCfg.providers, [id]: { ...brainCfg.providers[id], ...change } } : brainCfg.providers });

function useBrain(id, change) {
  Object.assign(brainCfg, brainCfgWith(id, change));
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
// Listen modes (S15): off, ptt (the hotkey listens for one phrase), wake (only phrases
// starting with "Ai-01") and always. The mode always starts off; listen.json remembers
// which mode switching on picks (push to talk the first time).
const listenFile = () => path.join(app.getPath('userData'), 'listen.json');
let listenMode = 'off';
let listenLast = Wake.DEFAULT_ON;
let followUntil = 0; // wake mode: phrases without the wake word count until then (ms)
let pttTimer = null;

function loadListenCfg() {
  try {
    listenLast = Wake.normalizeOnMode(JSON.parse(fs.readFileSync(listenFile(), 'utf8')).last);
  } catch { /* no listen.json yet: push to talk */ }
}

function saveListenCfg() {
  try { fs.writeFileSync(listenFile(), JSON.stringify({ last: listenLast }, null, 2)); } catch (e) { console.error('[listen]', e.message); }
}

// The language the recogniser listens in (S15): voice window > Listening language.
const listenLang = () => Voices.listenLanguage(voiceCfg, systemLang());

// PowerShell that picks the installed recogniser for the language (exact tag, then
// the same base language) into $engine, or the default one after printing #nolanguage.
// lang is a checked language tag (Voices.listenLanguage), safe to embed.
const RECOGNIZER_PS = (lang) => `
$want = '${lang}'
$base = $want.Split('-')[0]
$all = [System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers()
$info = $all | Where-Object { $_.Culture.Name -eq $want } | Select-Object -First 1
if (-not $info) { $info = $all | Where-Object { $_.Culture.TwoLetterISOLanguageName -eq $base } | Select-Object -First 1 }
if ($info) { $engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine($info) }
else { [Console]::Out.WriteLine('#nolanguage'); $engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine }
`;

const LISTEN_SCRIPT = (lang) => `
Add-Type -AssemblyName System.Speech
[Console]::OutputEncoding = [Text.Encoding]::UTF8
${RECOGNIZER_PS(lang)}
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

function spawnListener(lang) {
  if (MAC) return spawn(macListenHelper(), ['--locale', lang]);
  const encoded = Buffer.from(LISTEN_SCRIPT(lang), 'utf16le').toString('base64');
  return spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { windowsHide: true });
}

const LISTEN_PROBLEMS = {
  '#denied': "I'm not allowed to listen. Allow Ai-01 under Microphone and Speech Recognition in System Settings, Privacy & Security.",
  '#nomicrophone': "I can't open a microphone. Is one connected?",
  '#unavailable': "Speech recognition isn't available on this Mac right now.",
};

function noLanguageNote(lang) {
  const name = Voices.languageName(lang);
  return MAC
    ? `I can't recognise ${name} on this Mac, so I'm listening in the system language.`
    : `I can't recognise ${name} yet, so I'm listening in the Windows language. Add ${name} under Windows Settings > Time & language > Speech.`;
}

// A recognised phrase, through the listen mode's filter (S15).
function onPhrase(text) {
  // S27: while quiet, Always counts as Wake word and there is no follow-up window
  const listen = Quiet.listenArgs(listenMode, quietOn(), followUntil);
  const verdict = Wake.filter(text, { mode: listen.mode, now: Date.now(), followUntil: listen.followUntil });
  // E1: a contact line holds an address: not in the log (its kind and verdict only)
  if (DEBUG_SPEECH) {
    const hidden = Contacts.parse({ kind: 'heard', text }) || Contacts.parse({ kind: 'heard', text: verdict.send });
    console.log('[heard]', hidden ? '(a contact line)' : JSON.stringify(text), hidden ? '' : JSON.stringify(verdict)); // to add mishearings to wake.js
  }
  if (listenMode === 'ptt') stopListening(); // one phrase per press
  // S28 (#7647 point 13, cmc): on Always, a heard "be quiet" starts quiet only with the name
  const always = verdict.send ? Quiet.heardAlways(verdict.send, { mode: listenMode, quiet: quietOn(), match: Wake.match }) : null;
  if (always?.note) send('note', always.note); // nothing starts, and the brain is not asked
  else if (always?.send) send('heard', always.send);
  else if (verdict.send) send('heard', verdict.send);
  else if (verdict.wake && quietOn()) send('note', "I'm being quiet: say my name and the question together.");
  else if (verdict.wake) { followUntil = Wake.followUp(Date.now()); send('note', 'Yes?'); }
}

// once: push to talk; stop after one phrase or Wake.PTT_MS of listening.
function startListening({ once = false } = {}) {
  if (listener || !canListen()) return;
  const lang = listenLang();
  const child = spawnListener(lang);
  let problem = null, langNote = null;
  listener = child;
  pushPrefs(); // the scope light on Ai-01's head
  refreshTray();
  // in case the recogniser never gets ready: give up after a while
  if (once) pttTimer = setTimeout(() => { if (listener === child) stopListening(); }, Wake.PTT_MS + 15000);
  let pending = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    pending += chunk;
    const lines = pending.split(/\r?\n/);
    pending = lines.pop();
    for (const line of lines) {
      if (listener !== child) return;
      const heard = line.trim();
      if (heard === '#ready') {
        if (once) {
          clearTimeout(pttTimer);
          pttTimer = setTimeout(() => { if (listener === child) stopListening(); }, Wake.PTT_MS);
          send('cue', 'listen'); // the chirp: speak now
        } else {
          // the missing-language note says it's listening too; push to talk skips it
          // (the voice window and the setup check show it)
          send('note', langNote || (listenMode === 'wake' ? "I'm listening for my name." : "I'm listening."));
        }
      } else if (heard === '#nolanguage') langNote = noLanguageNote(lang);
      else if (LISTEN_PROBLEMS[heard]) problem = LISTEN_PROBLEMS[heard];
      else if (heard && !heard.startsWith('#')) onPhrase(heard);
    }
  });
  child.on('error', (error) => console.error('[listen]', error));
  child.stderr.on('data', (d) => console.error('[listen]', String(d)));
  child.on('exit', () => {
    if (listener !== child) return; // we stopped it on purpose
    listener = null;
    clearTimeout(pttTimer);
    if (listenMode !== 'ptt') listenMode = 'off'; // push to talk stays armed for the next press
    pushPrefs();
    send('note', problem || "I can't hear anything: speech recognition didn't start. Check that a microphone is connected.");
    refreshTray();
  });
}

function stopListening() {
  clearTimeout(pttTimer);
  if (!listener) return;
  const child = listener;
  listener = null;
  child.kill();
  pushPrefs();
  refreshTray();
}

// Tray > Listen > mode. Off closes the microphone; push to talk only arms the hotkey.
function setListenMode(mode) {
  mode = Wake.normalizeMode(mode);
  if (mode !== 'off' && !canListen()) mode = 'off';
  stopListening();
  listenMode = mode;
  followUntil = 0;
  if (mode !== 'off' && mode !== listenLast) { listenLast = mode; saveListenCfg(); }
  if (mode === 'wake' || mode === 'always') {
    if (!present) summon();
    startListening();
  }
  refreshTray();
}

// The listen hotkey: push to talk listens for one phrase (press again to stop early);
// wake word and always switch off; off switches on in the last mode used.
function listenHotkey() {
  if (!canListen()) return;
  if (listenMode === 'off') {
    setListenMode(listenLast);
    if (listenMode !== 'ptt') return;
  } else if (listenMode !== 'ptt') {
    setListenMode('off');
    return;
  }
  if (listener) { stopListening(); return; }
  if (!present) summon();
  send('stop-talking'); // barge in: it can't hear you while it talks
  startListening({ once: true });
}

// The overlay: a reply to the user has finished; wake mode listens without the wake word a while.
ipc.on('npc:replied', () => {
  if (listenMode === 'wake') followUntil = Wake.followUp(Date.now());
});

// ---- windows ----
function createOverlay() {
  const display = startDisplay();
  overlayDisplayId = display.id;
  const { x, y, width, height } = display.workArea;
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
  watchSwallowedClicks();
}

// The display was rearranged or rescaled: fill its work area again (the overlay's own
// display, or the primary one if that one was unplugged).
function fitOverlayToDisplay() {
  if (!overlay) return;
  const display = displayById(overlayDisplayId) || screen.getPrimaryDisplay();
  overlayDisplayId = display.id;
  overlay.setBounds(display.workArea);
}

// The size for a settings window: as asked, cut to the work area of the screen the
// pointer is on (a 768 px laptop screen is shorter than the taller windows).
function fitted(width, height) {
  return WinSize.fit({ width, height }, screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workAreaSize);
}

function openSettings() {
  if (settingsWin) return settingsWin.focus();
  settingsWin = new BrowserWindow({
    ...fitted(540, 860), resizable: true, minimizable: false, maximizable: false,
    title: 'Ai-01 - Brain settings', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  settingsWin.loadFile(path.join(__dirname, 'renderer', 'settings.html'));
  settingsWin.on('closed', () => { settingsWin = null; chatgpt.cancel(); });
}

function openVoice() {
  if (voiceWin) return voiceWin.focus();
  voiceWin = new BrowserWindow({
    ...fitted(520, 820), resizable: true, minimizable: false, maximizable: false,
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

// ---- long-term memory (S17) ----
// memory.json: { enabled, notes: [{ id, text, at }] }. Fresh conversations and brain
// changes keep it; only the memory window erases it. Off: nothing is added or sent.
let memoryStore = null;
const memory = { enabled: true, notes: [] };

function loadMemory() {
  memoryStore = jsonStore(path.join(app.getPath('userData'), 'memory.json'), { enabled: true, notes: [] });
  const data = memoryStore.load();
  memory.enabled = data.enabled !== false;
  memory.notes = Memory.clean(data.notes);
  brain.useMemory(() => (memory.enabled ? Memory.promptBlock(memory.notes) : ''));
  // S22: the rooms a spoken "tell the room ..." may answer (user turns only; brain.js)
  brain.useHubRooms(() => (hubConfigured() ? { rooms: hubRoomNames(), last: hubLink.last(), me: hubCfg.me } : null));
}

function saveMemory() {
  memoryStore?.save({ enabled: memory.enabled, notes: memory.notes });
  memoryWin?.webContents.send('memory:changed');
}

function rememberNote(text) {
  if (!memory.enabled || !text) return;
  const { notes, added } = Memory.add(memory.notes, text);
  if (!added) return;
  memory.notes = notes;
  console.log('[memory] kept a note'); // never the note itself: the terminal may be shared
  saveMemory();
}

// ---- private-looking notes and reminders (rsi-ai01): kept only on the user's yes ----
const PRIVATE_MS = 60000;
const privateConfirm = Courier.createConfirm({ prefix: 'k', ms: PRIVATE_MS, keep: ({ what, text, due }) => ({ what, text, due }) }); // due, not at: the confirm stamps its own at

// held: { remember?, reminder? } -> kind, from the reply. An offer for the overlay,
// { id, what: 'remember' | 'reminder', label, text, at?, until }, or undefined. At most one:
// the reminder, which the user asked for, before a note.
function offerPrivate(held, result) {
  let what = null;
  if (held.reminder && result.reminder) what = 'reminder';
  else if (held.remember && result.remember && memory.enabled) what = 'remember';
  if (!what) return undefined;
  deskConfirm.cancel(); // one offer at a time, as with posts and opens
  clickConfirm.cancel();
  screenConfirm.cancel();
  contactConfirm.cancel();
  const text = what === 'reminder' ? result.reminder.text : result.remember;
  const due = what === 'reminder' ? Date.now() + result.reminder.seconds * 1000 : undefined;
  const offer = privateConfirm.propose({ what, text, due });
  console.log(`[private] held a ${what} for the user's yes`); // never the text itself
  return { id: offer.id, what, label: Private.LABEL[held[what]], text, at: due, until: offer.until };
}

// The yes: the note is kept, or the reminder set for the time it was asked for.
ipc.handle('private:keep', (e, id) => {
  const o = fromOverlay(e) ? privateConfirm.take(String(id)) : null;
  if (!o) return { ok: false, say: "That one isn't waiting any more, so I didn't keep it." };
  if (o.what === 'reminder') {
    const at = setReminder({ seconds: Math.max(30, Math.round((o.due - Date.now()) / 1000)), text: o.text });
    return { ok: Boolean(at), reminderAt: at };
  }
  if (!memory.enabled) return { ok: false, say: 'Memory is off, so I kept nothing.' };
  rememberNote(o.text);
  return { ok: true };
});
ipc.handle('private:drop', (e, id) => fromOverlay(e) && privateConfirm.cancel(String(id)));

function setMemoryEnabled(on) {
  memory.enabled = Boolean(on);
  saveMemory();
  refreshTray();
}

function openMemory() {
  if (memoryWin) return memoryWin.focus();
  memoryWin = new BrowserWindow({
    width: 560, height: 620, minimizable: false, maximizable: false,
    title: 'Ai-01 - What Ai-01 remembers', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  memoryWin.loadFile(path.join(__dirname, 'renderer', 'memory.html'));
  memoryWin.on('closed', () => { memoryWin = null; });
}

// ---- reminders (S18) ----
// reminders.json keeps the pending ones; one that fires leaves it and waits in delivered
// (memory only) until its Snooze or Done chip is used.
let reminders = null;
const delivered = new Map(); // id -> reminder, fired and shown, for Snooze

function loadReminders() {
  reminders = createReminders({
    store: jsonStore(path.join(app.getPath('userData'), 'reminders.json'), { reminders: [] }),
    onFire: deliverReminder,
    onChange: () => remindersWin?.webContents.send('reminders:changed'),
  });
  reminders.load();
}

// The one time Ai-01 comes back uninvited, even with Alive off.
function deliverReminder(r) {
  delivered.set(r.id, r);
  if (delivered.size > 20) delivered.delete(delivered.keys().next().value);
  console.log(`[reminders] due${r.missed ? ' (missed while off)' : ''}`); // never the text: the terminal may be shared
  bus.emit('input', { id: r.id, kind: 'reminder', at: Date.now() });
  bus.emit('reminder', { id: r.id, fired: true, missed: Boolean(r.missed) });
  if (!present) summon({ auto: true });
  send('reminder', { id: r.id, text: r.text, missed: r.missed });
  if (Notification.isSupported()) {
    new Notification({ title: r.missed ? 'Ai-01 reminder (while it was switched off)' : 'Ai-01 reminder', body: r.text, silent: quietOn() }).show(); // quiet: the toast without its sound (#7685; README promise)
  }
}

// Returns when it's due (ms), or 0 when it couldn't be set.
function setReminder({ seconds, text }) {
  const r = reminders?.add(seconds, text);
  if (r) console.log(`[reminders] set for ${new Date(r.at).toISOString().slice(0, 16)}Z`);
  else console.warn('[reminders] not set (list full)');
  return r ? r.at : 0;
}

function openReminders() {
  if (remindersWin) return remindersWin.focus();
  remindersWin = new BrowserWindow({
    width: 520, height: 480, minimizable: false, maximizable: false,
    title: 'Ai-01 - Reminders', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  remindersWin.loadFile(path.join(__dirname, 'renderer', 'reminders.html'));
  remindersWin.on('closed', () => { remindersWin = null; });
}

// Export conversation: the conversation since the last fresh start, as Markdown or JSON.
async function exportConversation() {
  const entries = brain.conversation();
  if (!entries.length) {
    if (present) send('note', "There's nothing to export yet: we haven't talked since I started or since the last fresh conversation.");
    return;
  }
  const d = new Date();
  const name = `Ai-01 conversation ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: `Export conversation (${Transcript.WARNING})`,
    message: Transcript.WARNING, // shown on macOS; Windows shows the title
    defaultPath: path.join(app.getPath('documents'), `${name}.md`),
    filters: [{ name: 'Markdown', extensions: ['md'] }, { name: 'JSON', extensions: ['json'] }],
  });
  if (canceled || !filePath) return;
  const text = path.extname(filePath).toLowerCase() === '.json' ? Transcript.toJson(entries) : Transcript.toMarkdown(entries);
  try {
    fs.writeFileSync(filePath, text);
  } catch (error) {
    console.error('[export]', error.message);
    if (present) send('note', "I couldn't write that file. Try another folder?");
  }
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

// Windows: can the built-in recogniser start, is there one for the listening language
// (S15), and is there a microphone for it? Also lists the installed recognisers ("#r de-DE").
const SPEECH_PROBE = (lang) => `
try { Add-Type -AssemblyName System.Speech } catch { '#unavailable'; exit }
try { [System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers() | ForEach-Object { '#r ' + $_.Culture.Name } } catch { }
try { ${RECOGNIZER_PS(lang)} } catch { '#norecognizer'; exit }
try { $engine.SetInputToDefaultAudioDevice(); '#ok' } catch { '#nomicrophone' }
`;

function runSpeechProbe(lang) {
  return new Promise((resolve) => {
    const encoded = Buffer.from(SPEECH_PROBE(lang), 'utf16le').toString('base64');
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { windowsHide: true });
    let out = '';
    const timer = setTimeout(() => { child.kill(); resolve({ code: 'error', recognizers: [] }); }, 20000);
    child.stdout.on('data', (chunk) => { out += chunk; });
    child.on('error', () => { clearTimeout(timer); resolve({ code: 'error', recognizers: [] }); });
    child.on('close', () => {
      clearTimeout(timer);
      const recognizers = [...out.matchAll(/^#r (\S+)/gm)].map((m) => m[1]);
      const code = [...out.matchAll(/^#(\w+)\s*$/gm)].map((m) => m[1]).find((c) => ['ok', 'nomicrophone', 'norecognizer', 'unavailable'].includes(c)) || 'error';
      resolve({ code, language: /^#nolanguage/m.test(out) ? false : code === 'ok' ? true : undefined, recognizers });
    });
  });
}

function speechProbe(lang = listenLang()) {
  if (MAC) return Promise.resolve(canListen() ? 'ok' : 'unavailable');
  return runSpeechProbe(lang);
}

// The recognisers installed on this PC, for the voice window's Listening language ([] on the Mac).
let recognizerList = null;
async function installedRecognizers() {
  if (process.platform !== 'win32') return [];
  if (!recognizerList) recognizerList = (await runSpeechProbe('en-US')).recognizers;
  return recognizerList;
}

function doctorCtx(rt = runtime()) {
  const preset = brain.PRESETS[rt.id];
  const osChecks = process.platform === 'win32' || MAC;
  return {
    rt, brain, label: Where.label(brainLabel(rt.id), rt.id, rt.model), needsKey: preset.needsKey,
    chatgpt: rt.kind === 'chatgpt' ? chatgpt.status() : undefined,
    claudeLogin: () => ClaudeLogin.find(),
    camera: prefs.camera, platform: process.platform,
    voiceCount,
    speechProbe: osChecks ? speechProbe : undefined,
    listen: { mode: LISTEN_LABELS[listenMode === 'off' ? listenLast : listenMode] + (listenMode === 'off' ? ' when on (now off)' : ''), lang: listenLang(), langName: Voices.languageName(listenLang()) },
    mediaAccess: osChecks ? (type) => systemPreferences.getMediaAccessStatus(type) : undefined,
    hotkeys: hotkeyState,
    screen: { on: screensCfg.seeScreen, available: canWatchWindows() },
    hub: { enabled: hubCfg.enabled, configured: hubConfigured(), state: hubState.state, code: hubState.code, rooms: Object.keys(hubCfg.rooms).length },
  };
}

// The commit this build was made from: written into the package by `npm run dist`
// (build/build.json); from a checkout, asked of git now, so an old stamp left by an
// earlier build can't mislabel it. null when neither is there.
function buildInfo() {
  const root = path.join(__dirname, '..');
  if (app.isPackaged) {
    try { return BuildId.clean(JSON.parse(fs.readFileSync(path.join(root, 'build', 'build.json'), 'utf8'))); } catch { return null; }
  }
  const git = (...args) => {
    try { return execFileSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; }
  };
  return BuildId.make(git('rev-parse', '--short', 'HEAD'), git('status', '--porcelain'));
}

async function runDoctor() {
  const ctx = doctorCtx();
  const results = await doctor.runChecks(ctx);
  const text = doctor.report(results, {
    version: BuildId.describe(app.getVersion(), buildInfo()), platform: process.platform, arch: process.arch,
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
  send('prefs', { alive: prefs.alive, voice: prefs.voice, camera: prefs.camera, listen: Boolean(listener), mac: MAC, debugSpeech: DEBUG_SPEECH, voiceCfg, systemLang: systemLang(), timing: timings.on });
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

// Windows, measured on 0.10.0: when the desktop is taken away (a lock; probably also
// sleep, a UAC prompt, Ctrl+Alt+Del) Chromium's input window inside the overlay is left
// hidden. Ai-01 still sees the pointer move, but a press then lands on the overlay's
// outer window, which cannot take focus and so swallows it: no dragging, no clicking.
// Showing or re-arming the overlay does not bring the input window back; a change of
// size does. So: one pixel shorter and back.
function wakeOverlayInput() {
  if (process.platform !== 'win32' || !overlay) return;
  const b = overlay.getBounds();
  overlay.setBounds({ ...b, height: b.height - 1 });
  overlay.setBounds(b);
}

// The desktop may not be back at the moment Windows says so: now, and twice more.
function wakeOverlayInputSoon() {
  wakeOverlayInput();
  setTimeout(wakeOverlayInput, 1500);
  setTimeout(wakeOverlayInput, 5000);
}

// For every other way the input window gets lost: while it works, the overlay's outer
// window is never asked whether a click may activate it (WM_MOUSEACTIVATE); being asked
// while it cannot take focus is the sign that a press was just swallowed. The next one
// arrives.
function watchSwallowedClicks() {
  if (process.platform !== 'win32' || !overlay) return;
  let last = 0;
  overlay.hookWindowMessage(0x0021, () => {
    if (!overlay || overlay.isFocusable() || Date.now() - last < 1000) return;
    last = Date.now();
    console.log('[overlay] a click was swallowed: waking the input window');
    setImmediate(wakeOverlayInput);
  });
}

// auto: a reminder calling it; that waits until a full-screen app ends. The user calling
// it shows it even over one (until full screen ends or starts again).
function summon({ auto = false } = {}) {
  if (!overlay) return;
  present = true;
  if (ducked && !duckOverride) {
    if (auto) { refreshTray(); return; }
    duckOverride = true;
  }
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
  listenMode = 'off';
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
// health: the brain's health, shown by the lens as on the body: amber when it isn't
// answering ('offline'), dimmed while backing off ('limited').
function trayIcon(sensing = false, health = 'ok') {
  // crop to the head and convert RGBA -> BGRA for createFromBitmap. A 20-px tray icon
  // uses the old 32x40 art (the 64x80 detail is too busy that small); the Mac menu bar
  // wants a double-density image, so it gets the 64x80 art (S20b).
  const k = MAC ? 2 : 1;
  const rgba = Sprite.draw({ dir: 'front', status: { sensing, health, t: Sprite.STEPS / 2 } }, k);
  const size = 20 * k, ox = 6 * k, oy = 5, artW = (Sprite.W / Sprite.RES) * k; // frames head + chest at both 1x and 2x
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const s = ((y + oy) * artW + x + ox) * 4, d = (y * size + x) * 4;
    out[d] = rgba[s + 2]; out[d + 1] = rgba[s + 1]; out[d + 2] = rgba[s]; out[d + 3] = rgba[s + 3];
  }
  return nativeImage.createFromBitmap(out, { width: size, height: size, scaleFactor: k });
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
    label: `Brain: ${active.model || brainLabel(brainCfg.active)} · Idle: ${idleLabel()}`,
    submenu: [
      ...local.map((name) => ({
        label: `${Where.isCloudModel(name) ? 'Cloud' : 'Local'} (Ollama): ${name}`, type: 'radio',
        checked: brainCfg.active === 'ollama' && current === name,
        click: () => useBrain('ollama', { model: name }),
      })),
      ...others.map((id) => ({
        label: `${brainLabel(id)}: ${providerCfg(id).model}`, type: 'radio',
        checked: brainCfg.active === id,
        click: () => useBrain(id),
      })),
      { type: 'separator' },
      { label: 'Refresh Ollama model list', click: refreshOllamaModels },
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
let brainHealth = { ok: true, code: null, health: 'ok' };
const BRAIN_TROUBLE = { auth: 'key not accepted', model: 'model not found' };

function brainRetryItem() {
  if (brainHealth.ok) return [];
  const what = BRAIN_TROUBLE[brainHealth.code] || 'not responding';
  return [{ label: `Brain: ${what} (Retry now)`, click: () => send('retry') }];
}

const LISTEN_LABELS = { off: 'Off', ptt: 'Push to talk', wake: 'Wake word', always: 'Always' };

// Tray > Listen: the four modes (S15). The hotkey is shown on push to talk, which it drives.
function listenMenu() {
  const item = (mode, label, extra = {}) => ({ label, type: 'radio', checked: listenMode === mode, click: () => setListenMode(mode), ...extra });
  return [
    item('off', 'Off'),
    item('ptt', 'Push to talk (one phrase per press)', { accelerator: HOTKEY_LISTEN }),
    item('wake', 'Wake word ("Ai-01, ...")'),
    item('always', 'Always (every phrase)'),
  ];
}

// Mic or camera live: the camera counts only while Ai-01 is here (it closes on leaving).
const sensing = () => Boolean(listener) || (prefs.camera && present);
let traySensing = false;
let trayHealth = 'ok';

// What the body is doing, on the bus whenever any of it changes (S20). refreshTray runs
// after every one of these changes, so it is the one place that reports them.
const emitState = Bus.onChange(bus, 'state');
function reportState() {
  emitState({
    presence: presence.state.state,
    brain: brainHealth.ok ? 'ok' : brainHealth.code || 'error',
    listen: listenMode, listening: Boolean(listener), camera: prefs.camera, present, quiet: quietOn(),
  });
}

function refreshTray() {
  reportState();
  if (!tray) return;
  if (sensing() !== traySensing || brainHealth.health !== trayHealth) {
    traySensing = sensing();
    trayHealth = brainHealth.health;
    tray.setImage(trayIcon(traySensing, trayHealth));
  }
  tray.setToolTip(quietOn() ? `Ai-01 - ${Quiet.label(quiet.state())}` : 'Ai-01');
  const flag = (name) => (item) => { prefs[name] = item.checked; pushPrefs(); };
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: present ? 'Send Ai-01 away' : 'Call Ai-01', accelerator: HOTKEY_SUMMON, click: toggle },
    { label: 'Type to Ai-01', accelerator: HOTKEY_TALK, click: talk },
    { label: 'Look now (one picture)', click: lookNow },
    quietMenu(),
    { type: 'separator' },
    { label: 'Alive (the model decides what it does)', type: 'checkbox', checked: prefs.alive, click: flag('alive') },
    { label: 'Speak aloud', type: 'checkbox', checked: prefs.voice, click: flag('voice') },
    { label: 'Sound effects', type: 'checkbox', checked: voiceCfg.sfx, click: (item) => saveVoiceCfg({ ...voiceCfg, sfx: item.checked }) },
    { label: 'Voice settings...', click: openVoice },
    canListen() ? { label: `Listen (microphone): ${LISTEN_LABELS[listenMode]}${listener && listenMode === 'ptt' ? ', listening now' : ''}`, submenu: listenMenu() }
      : { label: 'Listen (not available in this build)', enabled: false },
    { label: 'See (camera)', type: 'checkbox', checked: prefs.camera, click: (item) => setCamera(item.checked) },
    ...(canWatchWindows() ? [{ label: 'See the screen (one picture, when you ask)', type: 'checkbox', checked: screensCfg.seeScreen, click: (item) => setSeeScreen(item.checked) }] : []),
    ...(CAN_CLICK ? [{ label: 'Clicks (one, when you ask and say so, in apps ticked under Desk)', type: 'checkbox', checked: screensCfg.clicks, click: (item) => setScreens({ clicks: item.checked }) }] : []),
    { type: 'separator' },
    { label: 'Follow me across screens', type: 'checkbox', checked: screensCfg.follow, enabled: screen.getAllDisplays().length > 1, click: (item) => setScreens({ follow: item.checked }) },
    { label: 'Hide during full-screen apps', type: 'checkbox', checked: screensCfg.duck, click: (item) => setScreens({ duck: item.checked }) },
    ...(canWatchWindows() ? [
      { label: "Tell Ai-01 which app I'm using", type: 'checkbox', checked: screensCfg.appContext, click: (item) => setScreens({ appContext: item.checked }) },
      { label: 'App context and private apps...', click: openApps },
    ] : []),
    { type: 'separator' },
    hubMenu(),
    deskMenu(),
    emailMenu(),
    brainMenu(),
    ...brainRetryItem(),
    { label: 'Activity...', click: openActivity },
    { label: 'Check my setup...', click: openDoctor },
    { label: 'Show controls', click: () => { if (!present) summon(); send('controls'); } },
    { label: 'Start a fresh conversation', click: resetConversation },
    { label: 'Export conversation...', click: exportConversation },
    { label: 'Remember things', type: 'checkbox', checked: memory.enabled, click: (item) => setMemoryEnabled(item.checked) },
    { label: 'What Ai-01 remembers...', click: openMemory },
    { label: 'Reminders...', click: openReminders },
    { label: MAC ? 'Start at login' : 'Start with Windows', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, enabled: app.isPackaged, click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked }) },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]));
}

// ---- IPC ----
ipc.on('npc:click-through', (_e, on) => {
  if (!overlay || clicking) return; // S33: a click on its way goes through the overlay
  if (on) overlay.setIgnoreMouseEvents(true, { forward: true });
  else overlay.setIgnoreMouseEvents(false);
});

ipc.on('npc:keyboard', (_e, on) => {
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

ipc.on('npc:gone', () => {
  // the walk-away animation finished (or Ai-01 chose to leave)
  dropDraft(); // E4: hiding Ai-01 drops the email draft; nothing is sent
  // The window stays up, empty and click-through: hiding it is what broke
  // clicking on Ai-01 after it came back.
  present = false;
  stepping = false;
  applyPendingDisplay();
  armClickThrough();
  wentAway();
});

ipc.on('npc:brain-state', (_e, state) => {
  const ok = Boolean(state?.ok);
  // health is the overlay's reading of its breaker (src/core/status.js); anything else counts as limited.
  brainHealth = { ok, code: state?.code || null, health: ok ? 'ok' : state?.health === 'offline' ? 'offline' : 'limited' };
  console.warn('[brain] health', brainHealth.ok ? 'ok' : brainHealth.code);
  refreshTray();
});

// The overlay's voice started or stopped one reply (S20): on the bus, nothing else.
const SPEECH_ENGINES = ['system', 'kokoro', 'speech-api'];
ipc.on('npc:speech', (_e, info) => {
  const id = Number(info?.id);
  if (!Number.isFinite(id)) return;
  const engine = SPEECH_ENGINES.includes(info.engine) ? info.engine : 'system';
  bus.emit('speech', info.ended ? { id, ended: true, engine } : { id, started: true, engine });
});

ipc.on('npc:camera-failed', () => {
  prefs.camera = false;
  refreshTray();
});

// One AbortController per request to the model, so the overlay can cancel a turn.
const controllers = new Map();

// The last turns, metadata only (S11): never what was said, typed, heard or seen.
// A bus subscriber since S20: one entry per `reply`.
const activity = Activity.createLog();
Activity.subscribe(bus, activity);
// N3: where the time of each turn went, only while the user has it switched on in the Activity
// window. Never saved, so it is off again after a restart.
const timings = Activity.createTimings();
ipc.on('npc:turn-timed', (_e, sample) => timings.add(sample)); // checked in there
ipc.handle('activity:timing', (_e, on) => {
  timings.enable(on === true);
  pushPrefs(); // the overlay measures only while this is on
  return timings.on;
});

// A finished turn on the bus: metadata only, never the text of the reply.
function emitReply(id, event, role, rt, started, result) {
  const code = result.aborted ? 'cancelled' : result.stale ? 'stale' : result.error?.code;
  bus.emit('reply', {
    id, ok: Boolean(result.ok), code: result.ok ? null : code || 'error',
    ms: Date.now() - started, role, provider: rt.id, model: rt.model,
    actions: (result.actions || []).map((a) => a.type), mood: result.ok ? result.mood : undefined,
    kind: event.kind, at: started, image: Boolean(result.image), clip: event.shared === 'clipboard',
    inTokens: result.usage?.inTokens, outTokens: result.usage?.outTokens,
  });
}

ipc.handle('npc:chat', async (_e, event, body, requestId) => {
  // A hub turn (S21): the overlay names the notice; main fills in the message it holds.
  // Nothing else from the page goes with it (no picture, no clipboard).
  if (event?.kind === 'hub') {
    const n = hubNotes.get(String(event.hub));
    if (!n) return { ok: false, say: '', actions: [], next: 0, error: { code: hubMoved.has(String(event.hub)) ? 'moved' : 'gone' } };
    hubNotes.delete(String(event.hub));
    event = { kind: 'hub', room: n.room, from: n.from, text: n.text, count: n.count };
  }
  const controller = new AbortController();
  controllers.set(requestId, controller);
  const role = Activity.roleFor(event.kind); // ticks, welcome-backs and hub notices: the idle brain
  const rt = runtime(role);
  const started = Date.now();
  const meter = timings.meter(); // null while it is off
  bus.emit('input', { id: requestId, kind: event.kind, at: started });
  // S19: which app the user is in, only when they allowed it (main decides, not the page).
  // inCall (rsi-ai01): a video call is in front, so ticks stay silent; never sent to the model.
  // memory: whether a note can be kept at all, so Ai-01 doesn't say "I'll remember that"
  // with memory off; never sent to the model either.
  body = { x: Number(body?.x) || 0, depth: Number(body?.depth) || 0, app: appContextLine() || undefined, inCall: inCallNow(), memory: memory.enabled,
    clicked: Click.said(lastClick, Date.now()) && !Point.wantsClick(event?.text) }; // S33: may a reply say "I clicked it"?
  try {
    const result = await brain.think(event, body, rt, true, controller.signal, meter);
    if (result.error) console.warn(`[brain] ${new Date().toISOString().slice(11, 19)} ${event.kind} (${role}) failed: ${result.error.code}`);
    emitReply(requestId, event, role, rt, started, result);
    const held = (result.ok && result.held) || {}; // what looked private: asked about, not kept (rsi-ai01)
    if (result.ok && !held.remember) rememberNote(result.remember); // reply.js already dropped it on non-user turns
    // likewise only from the user; the overlay shows the real due time under the bubble
    if (result.ok && result.reminder && !held.reminder) result.reminderAt = setReminder(result.reminder);
    if (result.ok) result.privateOffer = offerPrivate(held, result);
    // likewise only from the user, and never posted from here: the overlay shows the exact
    // text and room with Post and Cancel (S22)
    if (result.ok && result.post) result.postOffer = offerPost(result.post.room || hubLink.last(), result.post.text);
    if (held.post && result.postOffer && !result.postOffer.error) result.postOffer.warning = `This looks like it has ${Private.LABEL[held.post]} in it.`;
    delete result.post;
    delete result.held;
    delete result.usage; // the overlay doesn't need these
    delete result.image;
    delete result.remember;
    delete result.reminder;
    return result;
  } catch (error) {
    emitReply(requestId, event, role, rt, started, { ok: false, error: { code: 'error' } });
    throw error;
  } finally {
    timings.call(event.kind, meter);
    if (controllers.get(requestId) === controller) controllers.delete(requestId);
  }
});

// /look: may the overlay take one picture? { ok } or { ok: false, say }.
ipc.handle('npc:look-once', async () => {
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
ipc.handle('npc:clipboard', async () => Commands.clip(await clipboard.readText())); // a Promise in Electron 45

ipc.on('npc:cancel', (_e, id) => controllers.get(id)?.abort());

// Forget the conversation: nothing already asked may answer into the new one.
function resetConversation() {
  for (const controller of controllers.values()) controller.abort();
  controllers.clear();
  sentShot = null;
  brain.forget();
  send('reset');
}

// ---- Reminders: the overlay's chips and the Reminders window (S18) ----
ipc.handle('reminder:act', (_e, id, what) => {
  const r = delivered.get(String(id));
  if (!r) return false;
  delivered.delete(r.id);
  if (what === 'snooze') {
    const ok = Boolean(reminders.snooze(r));
    if (ok) bus.emit('reminder', { id: r.id, snoozed: true });
    return ok;
  }
  bus.emit('reminder', { id: r.id, done: true });
  return true; // done
});
ipc.handle('reminders:get', () => reminders?.list() || []);
ipc.handle('reminders:cancel', (_e, id) => reminders?.cancel(String(id)));

// ---- Memory window (S17) ----
ipc.handle('memory:get', () => ({
  enabled: memory.enabled,
  notes: memory.notes,
  max: Memory.MAX_NOTES,
  // The notes go with every request, ticks included: either brain in the cloud counts.
  // Decided per model: an Ollama cloud model counts (src/core/where.js).
  cloud: ['main', 'idle'].some((who) => { const rt = runtime(who); return Where.isCloud(rt.id, rt.model); }),
}));
ipc.handle('memory:delete', (_e, id) => { memory.notes = Memory.remove(memory.notes, String(id)); saveMemory(); });
ipc.handle('memory:clear', () => { memory.notes = []; saveMemory(); });
ipc.handle('memory:enable', (_e, on) => setMemoryEnabled(on));

// ---- Voice settings window ----
// S40: the saved speech key stays with the server it was saved for.
const speechKeyMoved = (next, typed) => KeyHome.mustAsk({ saved: voiceCfg.api.baseUrl, next, hasSaved: loadKeys()['speech-api'], known: keyVault.known(), typed });
ipc.handle('voice:get', () => ({ cfg: voiceCfg, defaults: Voices.DEFAULTS, systemLang: systemLang() }));
ipc.handle('voice:recognizers', () => installedRecognizers());
ipc.handle('voice:save', oneSave(async (_e, form) => {
  const next = Voices.normalize(form).api.baseUrl;
  await readKeys();
  if (next && speechKeyMoved(next, form?.apiKey !== undefined)) return { refused: askAgain('key', true) };
  // The speech-service key goes to safeStorage, never into voice.json.
  if (form && form.apiKey !== undefined) {
    try {
      await KeyHome.saveBoth({
        settings: () => writeVoiceCfg(Voices.normalize({ ...form, sfx: voiceCfg.sfx })),
        secret: () => saveKey('speech-api', String(form.apiKey).trim()),
        undo: () => writeVoiceCfg(voiceCfg),
      });
    } catch (error) { return { refused: error.message }; }
  }
  const heardIn = listenLang();
  // Sound effects on/off belongs to the tray; the window never changes it.
  const saved = saveVoiceCfg({ ...form, sfx: voiceCfg.sfx });
  // a new listening language while the microphone is on: listen again in it
  if (listenLang() !== heardIn && listener && listenMode !== 'ptt') { stopListening(); startListening(); }
  return saved;
}));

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
  if (c.engine === 'speech-api' && c.api.baseUrl && speechKeyMoved(c.api.baseUrl, Boolean(cfg && cfg.apiKey))) throw new Error(askAgain('key', true));
  if (c.engine === 'speech-api') return SpeechApi.synth(text, c.api, (cfg && cfg.apiKey) || loadKeys()['speech-api'], c.rate, signal);
  throw new Error('the system voice speaks in the overlay');
}

ipc.handle('voice:synth', async (_e, text, requestId, cfg) => {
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
ipc.on('voice:cancel', (_e, requestId) => {
  const c = voiceJobs.get(requestId);
  if (c) c.abort();
});
ipc.handle('voice:status', () => engineStatus());
ipc.handle('voice:install', async (e) => {
  try {
    // progress goes to the window that asked
    await getKokoro().install((st) => { if (!e.sender.isDestroyed()) e.sender.send('npc:voice-progress', st); });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: getKokoro().status().lastError || error.message };
  }
});
ipc.handle('voice:install-cancel', () => getKokoro().cancelInstall());
ipc.handle('voice:remove', () => { getKokoro().remove(); return engineStatus(); });

// ---- Brain settings window ----
ipc.handle('brain:get', async () => {
  const keys = loadKeys();
  const providers = {};
  for (const [id, preset] of Object.entries(brain.PRESETS)) {
    providers[id] = { ...preset, ...providerCfg(id), hasKey: Boolean(keys[id]) };
  }
  return { active: brainCfg.active, idle: brainCfg.idle, providers, chatgpt: chatgpt.status(), claudeLogin: await ClaudeLogin.find() };
});

// Sign in with ChatGPT (S34), from the Brain settings window only.
const fromSettingsWin = (e) => Boolean(settingsWin) && e.sender === settingsWin.webContents;
ipc.handle('chatgpt:sign-in', async (e, form) => {
  if (!fromSettingsWin(e)) return { ok: false, say: '' };
  // straight to signIn, which reads the storage itself: from here on Cancel can end it (S43)
  const result = await chatgpt.signIn({ another: Boolean(form?.another) });
  if (result.ok) send('retry'); // it may be what the brain was missing
  return result;
});
ipc.on('chatgpt:cancel', (e) => { if (fromSettingsWin(e)) chatgpt.cancel(); });
ipc.handle('chatgpt:sign-out', async (e) => {
  if (!fromSettingsWin(e)) return { ok: false };
  try { return { ok: true, ...(await chatgpt.signOut()) }; } catch { return { ok: false }; }
});

// Brain for idle moments. form: { same: true } or { id, model }.
ipc.handle('brain:save-idle', (_e, form) => {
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
ipc.handle('brain:test-idle', async (_e, form) => {
  const rt = form?.same ? runtime('main') : runtime(form.id, brain.PRESETS[form.id]?.fixedModel ? {} : { model: String(form.model || '').trim() });
  const result = await brain.think({ kind: 'tick', text: '60' }, { x: 0.5, depth: 0 }, rt, false);
  return { ok: result.ok, say: result.say, actions: result.actions.map((a) => a.type) };
});

// The Activity window: the list, totals, presence and which brains are in use.
ipc.handle('activity:get', () => {
  const main = runtime('main');
  const idle = runtime('idle');
  return {
    entries: activity.list(),
    totals: activity.totals(),
    timing: timings.summary(),
    presence: presence.state,
    brains: {
      main: `${Where.label(brainLabel(main.id), main.id, main.model)}: ${main.model || '(no model)'}`,
      idle: brainCfg.idle ? `${Where.label(brainLabel(idle.id), idle.id, idle.model)}: ${idle.model || '(no model)'}` : 'same as the main brain',
    },
  };
});

// form: { id, baseUrl, model, vision, key, auth } - auth (OpenAI): 'chatgpt' or 'key'; undefined: the saved one; key undefined means "keep the saved one"
const fromForm = (form) => runtime(form.id, {
  baseUrl: String(form.baseUrl || '').trim() || brain.PRESETS[form.id].baseUrl,
  model: brain.PRESETS[form.id].fixedModel ? brain.PRESETS[form.id].model : String(form.model || '').trim(),
  vision: Boolean(form.vision),
  ...(form.key ? { apiKey: String(form.key).trim() } : {}),
  ...(form.id === 'openai' && form.auth ? { auth: form.auth === 'chatgpt' ? 'chatgpt' : 'key' } : {}),
});

// S40: the saved key stays with the server it was saved for. rt: fromForm(form); on the
// ChatGPT plan it carries no key and its address is fixed.
const brainKeyMoved = (rt, typed) => KeyHome.mustAsk({ saved: providerCfg(rt.id).baseUrl, next: rt.baseUrl, hasSaved: rt.apiKey, known: ['ollama', 'chatgpt'].includes(rt.kind) || keyVault.known(), typed });

// The model names, or { refused } when the key must be typed again.
ipc.handle('brain:models', async (_e, form) => {
  await readKeys();
  const rt = fromForm(form);
  return brainKeyMoved(rt, Boolean(form.key)) ? { refused: askAgain('key', true) } : brain.listModels(rt);
});

ipc.handle('brain:test', async (_e, form) => {
  await readKeys();
  const rt = fromForm(form);
  if (brainKeyMoved(rt, Boolean(form.key))) return { ok: false, say: askAgain('key', true), actions: [] };
  const result = await brain.think({ kind: 'typed', text: 'Say hello in a few words and wave.' }, { x: 0.5, depth: 0 }, rt, false);
  return { ok: result.ok, say: result.say, actions: result.actions.map((a) => a.type) };
});

ipc.handle('brain:save', oneSave(async (_e, form) => {
  try {
    await readKeys();
    const rt = fromForm(form);
    if (!form.keyOnly && brainKeyMoved(rt, form.key !== undefined)) return { ok: false, message: askAgain('key', true) };
    // on the ChatGPT plan the address is fixed: the one saved for the key stays as it was
    const change = { ...(rt.kind === 'chatgpt' ? {} : { baseUrl: rt.baseUrl }), model: rt.model, vision: rt.vision, ...(rt.auth ? { auth: rt.auth } : {}) };
    const key = () => saveKey(form.id, String(form.key).trim());
    if (form.key !== undefined) {
      const first = !fs.existsSync(brainFile()); // no brain.json: the first run isn't over
      if (form.keyOnly) await key();
      else {
        await KeyHome.saveBoth({
          settings: () => saveBrainCfg(brainCfgWith(form.id, change)),
          secret: key,
          undo: () => (first ? fs.rmSync(brainFile(), { force: true }) : saveBrainCfg()),
        });
      }
    }
    if (form.keyOnly) {
      send('retry'); // a new key may be what the brain was missing
      return { ok: true };
    }
    useBrain(form.id, change);
    if (form.id === 'ollama') refreshOllamaModels();
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error.message };
  }
}));

// ---- setup check and first-run windows ----
ipc.handle('doctor:run', () => runDoctor());
ipc.on('doctor:setup', openSetup);
ipc.on('app:copy', (_e, text) => clipboard.writeText(String(text).slice(0, 20000)));
ipc.on('setup:ollama-site', () => shell.openExternal('https://ollama.com/download'));
ipc.on('setup:cloud', openSettings);
ipc.on('setup:later', () => closeSetup(false));
// "Check again": does Ollama on this computer answer now? If it does, use it.
ipc.handle('setup:check', async () => {
  const { results } = await doctor.brainChecks(doctorCtx(runtime('ollama')));
  const ok = doctor.brainWorks(results);
  if (ok) {
    useBrain('ollama'); // saves brain.json and closes this window
    send('retry');
    send('note', 'I have a brain now. Thank you!');
  }
  return { ok, results, model: providerCfg('ollama').model };
});
ipc.handle('setup:get', () => ({ model: providerCfg('ollama').model }));

// ---- screens: follow, full-screen ducking, app context (S19) ----
// One window helper (src/windows.js) reports the foreground window. It runs while
// something needs it: following across screens (more than one display), hiding during
// full-screen apps, or app context. Without it (no helper, or it stopped), following
// falls back to the cursor staying on another display for 3 seconds.
const screensFile = () => path.join(app.getPath('userData'), 'screens.json');
const screensCfg = { follow: true, duck: true, appContext: false, seeScreen: false, clicks: false, exclusions: [...WinCtx.DEFAULT_EXCLUSIONS] };
let overlayDisplayId = null;
let pendingDisplay = null; // where Ai-01 goes once it has stepped out
let stepping = false; // the overlay is walking Ai-01 off before a move or a duck
let stepTimer = null;
let ducked = false; // a full-screen app is in front, on Ai-01's display
let duckOverride = false; // the user called it anyway
const duckedAway = () => ducked && !duckOverride; // hidden for a full-screen app right now
let lastWindow = null; // the last foreground window that wasn't one of ours
let nothingInFront = false; // S30: the helper's last line said so; lastWindow is older than that
let helperRestarts = 0;
let cursorTimer = null;
const dwell = WinCtx.createDwell();

function loadScreensCfg() {
  try {
    const saved = JSON.parse(fs.readFileSync(screensFile(), 'utf8'));
    for (const k of ['follow', 'duck', 'appContext', 'seeScreen', 'clicks']) if (typeof saved[k] === 'boolean') screensCfg[k] = saved[k];
    if (Array.isArray(saved.exclusions)) screensCfg.exclusions = WinCtx.normalizeExclusions(saved.exclusions);
  } catch { /* no screens.json yet: the defaults */ }
}

function setScreens(change) {
  Object.assign(screensCfg, change);
  screensCfg.exclusions = WinCtx.normalizeExclusions(screensCfg.exclusions);
  try { fs.writeFileSync(screensFile(), JSON.stringify(screensCfg, null, 2)); } catch (e) { console.error('[screens]', e.message); }
  if (!screensCfg.appContext && !screensCfg.seeScreen) lastWindow = null;
  if (!screensCfg.seeScreen) screenConfirm.cancel(); // unticked while a picture waits: it can't be sent
  if (!screensCfg.seeScreen || !screensCfg.clicks) clickConfirm.cancel(); // S33: nor clicked
  if (!screensCfg.duck) setDucked(false);
  updateWindowWatch();
  refreshTray();
  appsWin?.webContents.send('apps:changed');
}

const macWindowHelper = () => path.join(process.resourcesPath, 'ai01-window');
const windowCommand = () => helperCommand(process.platform, MAC && app.isPackaged && fs.existsSync(macWindowHelper()) ? macWindowHelper() : null);
const canWatchWindows = () => Boolean(windowCommand());
const displayById = (id) => screen.getAllDisplays().find((d) => d.id === id) || null;
const following = () => screensCfg.follow && screen.getAllDisplays().length > 1;

// Where the overlay starts: the screen the cursor is on when following, else the primary one.
function startDisplay() {
  return following() ? screen.getDisplayNearestPoint(screen.getCursorScreenPoint()) : screen.getPrimaryDisplay();
}

const windowWatch = createWindowWatch({
  spawn,
  command: null, // set in updateWindowWatch
  onWindow: (info) => onForeground(info),
  onExit: (code) => {
    console.warn(`[windows] helper stopped (${code})`);
    lastWindow = null;
    setDucked(false);
    updateCursorWatch();
    if (++helperRestarts <= 5) setTimeout(updateWindowWatch, 10000 * helperRestarts);
  },
});

function updateWindowWatch() {
  const need = following() || screensCfg.duck || screensCfg.appContext || screensCfg.seeScreen;
  if (need && !windowWatch.running()) {
    const command = windowCommand();
    if (command) {
      windowWatch.setCommand(command);
      windowWatch.start();
    }
  } else if (!need && windowWatch.running()) {
    windowWatch.stop();
    lastWindow = null;
    setDucked(false);
  }
  updateCursorWatch();
}

// The display a helper rectangle is on. Windows reports physical pixels; Electron's displays are in DIPs.
function displayOfRect(r) {
  const dip = process.platform === 'win32' ? screen.screenToDipRect(null, r) : r;
  return WinCtx.displayFor(screen.getAllDisplays(), dip);
}

function onForeground(info) {
  helperRestarts = 0;
  nothingInFront = Boolean(info.none);
  if (info.none || info.pid === process.pid) return; // nothing in front, or one of our own windows
  lastWindow = info;
  appsWin?.webContents.send('apps:changed');
  const display = info.minimized ? null : displayOfRect(info.monitorBounds);
  // a full-screen app on another screen: Ai-01 stays where it is, visible
  const elsewhere = display && display.id !== overlayDisplayId;
  setDucked(screensCfg.duck && info.fullscreen && !elsewhere);
  if (following() && display && !info.fullscreen) wantDisplay(display);
}

// With the helper off: the cursor staying on another display for 3 s.
function updateCursorWatch() {
  const need = following() && !windowWatch.running();
  if (need && !cursorTimer) {
    dwell.set(overlayDisplayId);
    cursorTimer = setInterval(() => {
      const id = dwell.update(screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).id, Date.now());
      if (id != null) wantDisplay(displayById(id));
    }, 500);
  } else if (!need && cursorTimer) {
    clearInterval(cursorTimer);
    cursorTimer = null;
  }
}

function displaysChanged() {
  if (!displayById(overlayDisplayId)) fitOverlayToDisplay(); // its screen was unplugged
  updateWindowWatch();
  refreshTray();
}

// Move Ai-01 to another display: it walks off into the depth (once it has finished what
// it is saying or doing), the overlay moves, and it walks back in there.
function wantDisplay(display) {
  if (!display || !overlay) return;
  if (display.id === overlayDisplayId) { pendingDisplay = null; return; }
  pendingDisplay = display;
  if (stepping) return; // applied when it has stepped out
  if (!present || duckedAway()) { applyPendingDisplay(); return; }
  stepOut(true);
}

function stepOut(wait) {
  stepping = true;
  send('step-out', { wait });
  clearTimeout(stepTimer);
  stepTimer = setTimeout(steppedOut, wait ? 120000 : 8000); // in case the overlay never answers
}

function steppedOut() {
  clearTimeout(stepTimer);
  if (!stepping) return;
  stepping = false;
  applyPendingDisplay();
  if (present && !duckedAway()) reenter();
}

function applyPendingDisplay() {
  const display = pendingDisplay && displayById(pendingDisplay.id);
  pendingDisplay = null;
  if (!display || !overlay || display.id === overlayDisplayId) return;
  console.log(`[screens] moving to display ${display.id}`);
  overlayDisplayId = display.id;
  dwell.set(display.id);
  overlay.setBounds(display.workArea);
  armClickThrough();
}

function reenter() {
  if (!overlay) return;
  overlay.showInactive();
  armClickThrough();
  send('summon');
}

// A full-screen app came to the front on Ai-01's display (or went away).
function setDucked(on) {
  on = Boolean(on);
  if (on === ducked) return;
  ducked = on;
  duckOverride = false;
  console.log(`[screens] full screen ${on ? 'on: stepping out' : 'off'}`);
  if (!on) setTimeout(pumpHub, 0); // hub notices held during full screen
  if (on) {
    if (present) stepOut(false);
  } else if (present && !stepping) reenter();
}

ipc.on('npc:stepped-out', () => { dropDraft(); steppedOut(); }); // E4: out of sight, the draft is dropped too

// Is a video call app in front? Only known while the window watch runs (app context on).
const inCallNow = () => windowWatch.running() && WinCtx.inCall(lastWindow);

// What the note says about the app in front, when the user allowed it; else ''.
function appContextLine() {
  if (!screensCfg.appContext || !windowWatch.running()) return '';
  return WinCtx.contextNote(lastWindow, { exclusions: screensCfg.exclusions, withTitle: !MAC });
}

// ---- one look at the front window (S30) ----
// "/screen" or "look at this", typed or said: one picture of the window in front, shown to
// the user first and sent only on their yes. screen.js decides; here is what touches the
// system. The picture goes to the overlay and is not kept here, on disk, in a log or on
// the bus; the log has no app name and no title either.
const screenConfirm = FrontShot.createConfirm();
const HELPER_LOOKS_MS = 1300; // the window helper looks once a second
let shooting = false;
let sentShot = null; // S31: { id, seen } of the last picture sent, until its reply has pointed once

const screenAllowed = () => !MAC || systemPreferences.getMediaAccessStatus('screen') === 'granted';

// macOS asks for Screen Recording at the first capture; there is nothing to ask elsewhere.
async function setSeeScreen(on) {
  if (on && !screenAllowed()) {
    try { await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } }); } catch { /* refused */ }
    if (!screenAllowed()) {
      on = false;
      send('note', FrontShot.WHY.permission);
    }
  }
  setScreens({ seeScreen: on });
}

// The window that would be looked at. With the text box open the overlay is in front, so
// it is the last other window; another window of ours counts as itself, and is refused.
function frontWindow() {
  if (!windowWatch.running() || nothingInFront) return null;
  const mine = BrowserWindow.getFocusedWindow();
  return mine && mine !== overlay ? { pid: process.pid } : lastWindow;
}
const frontState = () => ({ quiet: quietOn(), locked: Boolean(screenLocked()), ownPid: process.pid, exclusions: screensCfg.exclusions });

// One still of the monitor the window is on, cut to the window. None of our own windows
// is in it: they are kept out of captures while it is taken. Gives { image, seen }, or null.
async function captureWindow(info) {
  const display = displayOfRect(info.monitorBounds);
  if (!display) return null;
  const ours = BrowserWindow.getAllWindows();
  const alive = (w) => !w.isDestroyed();
  try {
    for (const w of ours) w.setContentProtection(true);
    // recent macOS versions ignore that for screen captures, so there the overlay is unseen too
    if (MAC) overlay?.setOpacity(0);
    await new Promise((r) => setTimeout(r, 150)); // a few frames, for the compositor
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: Math.round(display.size.width * display.scaleFactor), height: Math.round(display.size.height * display.scaleFactor) },
    });
    const source = sources.find((s) => s.display_id === String(display.id)) || (sources.length === 1 && screen.getAllDisplays().length === 1 ? sources[0] : null);
    if (!source || source.thumbnail.isEmpty()) return null;
    const monitor = { bounds: info.monitorBounds, thumb: source.thumbnail.getSize() };
    const cut = FrontShot.crop(monitor, info.frame || info.bounds);
    if (!cut) return null;
    const { out, ...rect } = cut;
    const jpeg = source.thumbnail.crop(rect).resize({ ...out, quality: 'best' }).toJPEG(88);
    if (!jpeg.length) return null;
    // S31: the helper's rectangles are physical pixels on Windows, the overlay's are DIPs
    const part = Point.area(monitor, cut);
    const whole = { x: Math.round(part.x), y: Math.round(part.y), width: Math.round(part.width), height: Math.round(part.height) };
    const crop = process.platform === 'win32' ? screen.screenToDipRect(null, whole) : whole;
    const window = { hwnd: info.hwnd, pid: info.pid, exe: info.exe, app: info.app, bounds: info.frame || info.bounds };
    return { image: `data:image/jpeg;base64,${jpeg.toString('base64')}`, seen: { window, crop } };
  } finally {
    for (const w of ours) if (alive(w)) w.setContentProtection(false);
    if (MAC) overlay?.setOpacity(1);
  }
}

// The overlay hands over what the user typed or said. null: an ordinary sentence. { say }:
// a refusal. Else the offer: { id, app, image, question, until }.
ipc.handle('screen:preview', async (e, event) => {
  const asked = fromOverlay(e) ? FrontShot.asks({ kind: event?.kind, text: event?.text }) : null;
  if (!asked) return null;
  // off: "look at this" is an ordinary sentence, as it was before
  if (!screensCfg.seeScreen) return asked.command ? { say: FrontShot.WHY.off } : null;
  if (shooting) return { say: '' }; // one is being taken
  shooting = true;
  let seen = null;
  try {
    const r = await FrontShot.preview({
      front: frontWindow, state: frontState, permitted: screenAllowed,
      canSee: () => brain.canSee(runtime()),
      capture: async (info) => {
        const shot = await captureWindow(info);
        seen = shot && shot.seen;
        return shot && shot.image;
      },
      settle: () => new Promise((done) => setTimeout(done, HELPER_LOOKS_MS)),
    });
    if (!r.ok) { console.log('[screen] no picture'); return { say: r.why }; }
    if (!screensCfg.seeScreen) return { say: FrontShot.WHY.off }; // unticked meanwhile
    hubLink.cancel(); // one offer at a time
    deskConfirm.cancel();
    contactConfirm.cancel();
    privateConfirm.cancel();
    clickConfirm.cancel();
    if (seen) seen.click = Point.wantsClick(asked.question); // S33: only the user's own words ask for a click
    const offer = screenConfirm.propose({ ...r, seen });
    console.log('[screen] one picture taken, waiting for the yes');
    return { id: offer.id, app: offer.app, image: r.image, question: asked.question, until: offer.until };
  } catch (error) {
    console.error('[screen]', error.message);
    return { say: FrontShot.WHY.failed };
  } finally {
    shooting = false;
  }
});
// The yes: an offer id only, and whether a box is on the picture (C3). { ok: true }: the
// overlay may send the picture it showed, once.
ipc.handle('screen:send', (e, id, boxed) => {
  const offer = fromOverlay(e) ? screenConfirm.take(String(id)) : null;
  const why = FrontShot.refuseSend(offer, frontWindow(), frontState());
  sentShot = why ? null : { id: offer.id, seen: offer.seen, part: boxed !== false };
  lastClick = null; // S33: an earlier click says nothing about this picture
  console.log(`[screen] ${why ? 'not sent' : 'sent on the yes'}`);
  return why ? { ok: false, say: why } : { ok: true };
});
// S31: the reply to that picture points at a spot in it, in fractions. Once per picture, and
// only if the window is still in front where it was: the helper is given time for a fresh look
// first. { ok: true, x, y, inside }: the place in the overlay's own coordinates; inside: false
// when it is off the overlay (another monitor, the taskbar), so there is nothing to draw on.
// { ok: false, say }: no mark. Nothing here touches the pointer.
ipc.handle('screen:place', async (e, id, x, y) => {
  if (!fromOverlay(e) || !sentShot || sentShot.id !== String(id)) return { ok: false, say: '' };
  const { seen, part } = sentShot;
  sentShot = null;
  const spot = Point.fromReply({ point: { x, y } }, { screen: true });
  if (!spot || !seen) return { ok: false, say: '' };
  await new Promise((done) => setTimeout(done, HELPER_LOOKS_MS));
  const front = frontWindow();
  const there = FrontShot.allow(front, { ...frontState(), quiet: false }).ok && Point.stillThere(seen.window, front);
  const at = there && overlay ? Point.toScreen(spot, seen.crop) : null;
  const b = at && overlay.getBounds();
  const inside = Boolean(at) && at.x >= b.x && at.y >= b.y && at.x < b.x + b.width && at.y < b.y + b.height;
  bus.emit('screen', { pointed: inside });
  console.log(`[screen] ${at ? (inside ? 'pointed' : 'pointed off the overlay: no mark') : 'not pointed: the window changed'}`);
  // C3: a boxed picture is never clicked: the mark is still drawn, the click is refused.
  const click = seen.click ? (part ? { refused: Click.WHY.part } : offerClick(seen, spot)) : {};
  return at ? { ok: true, x: at.x - b.x, y: at.y - b.y, inside, ...click } : { ok: false, say: Point.MOVED };
});

// ---- one click in that window (S33) ----
// "/screen click the Format menu": after the mark, an offer to click there, once. The spot is
// the one in the picture the user saw, never anything the overlay sends back: it answers with
// an offer id. click.js holds every floor; they run when the offer is made and once more when
// the system's helper is ready, right before it clicks. Windows only.
const CAN_CLICK = process.platform === 'win32';
const clickConfirm = Click.createConfirm();
let clicking = false;
let lastClick = null; // { id, at } of the last click Windows took: no place, no app

// The desk's ticked apps, with the program each one starts.
const clickable = () => openable().filter((e) => e.kind === 'app' && e.on)
  .map((e) => ({ ...e, exe: Desk.isShortcut(e.kind, e.path, process.platform) ? deskShortcut(e)?.target || '' : e.path }));

// May it click there now? { ok: true, at, info } or { ok: false, why }.
function clickGate(entry, seen, point) {
  const info = frontWindow();
  const r = info?.frame || info?.bounds;
  const verdict = Click.allowClick({
    ...frontState(), on: screensCfg.clicks && screensCfg.seeScreen, supported: CAN_CLICK, info, entry, point, crop: seen.crop,
    frame: r && CAN_CLICK ? screen.screenToDipRect(null, r) : r,
  });
  const same = Click.sameWindow(seen.window, info);
  // a window that moved away from the spot: say that, not that the spot is outside it
  const place = verdict.why === Click.WHY.outside || verdict.why === Click.WHY.corner;
  if (!verdict.ok && (same || !place)) return verdict;
  return same ? { ...verdict, info } : { ok: false, why: Click.WHY.moved };
}

// { click: { id, name, until } } for the card, or { refused } with the reason there is none.
function offerClick(seen, point) {
  const entry = Click.entryFor(frontWindow(), clickable());
  const gate = clickGate(entry, seen, point);
  console.log(`[click] ${gate.ok ? 'asking' : 'not offered'}`); // never where, nor in which app
  if (!gate.ok) return { refused: gate.why };
  hubLink.cancel(); // one offer at a time
  deskConfirm.cancel();
  screenConfirm.cancel();
  contactConfirm.cancel();
  privateConfirm.cancel();
  const offer = clickConfirm.propose({ entry, seen, point });
  return { click: { id: offer.id, name: offer.name, until: offer.until } };
}

async function clickFor(offer) {
  const entry = desk.entries.find((x) => x.id === offer.entryId);
  if (!Desk.stillTicked(offer, entry)) return { word: 'failed', why: Click.WHY.unticked };
  const first = clickGate(clickable().find((x) => x.id === offer.entryId), offer.seen, offer.point);
  if (!first.ok) return { word: 'failed', why: first.why };
  if (!(await Desk.check(entry, deskDeps())).ok) return { word: 'failed', why: Click.WHY.unticked };
  let paths;
  try {
    const exe = Desk.isShortcut(entry.kind, entry.path, process.platform) ? shell.readShortcutLink(entry.path).target : entry.path;
    paths = [...new Set([exe, await fs.promises.realpath(exe)])];
  } catch { return { word: 'failed', why: Click.WHY.unticked }; }
  const r = await clickOnce({
    spawn, paths,
    last: () => { // the helper is ready: everything again, with the app and the window as they are now
      const now = clickable().find((x) => x.id === offer.entryId);
      if (!Desk.stillTicked(offer, now)) return { why: Click.WHY.unticked };
      const gate = clickGate(now, offer.seen, offer.point);
      if (!gate.ok) return { why: gate.why };
      const at = screen.dipToScreenPoint(gate.at);
      overlay?.setIgnoreMouseEvents(true, { forward: true }); // the pointer may be on the Click button
      return { hwnd: gate.info.hwnd, bounds: gate.info.frame || gate.info.bounds, at: { x: Math.round(at.x), y: Math.round(at.y) }, pid: process.pid };
    },
  });
  if (r.word === 'clicked' && !r.back) console.warn('[click] the pointer was not seen back where it was');
  return r; // { word, back?, why? }: the word names the outcome, why a refusal's own reason
}

// The yes: an offer id only.
ipc.handle('click:go', async (e, id) => {
  const offer = fromOverlay(e) && !clicking ? clickConfirm.take(String(id)) : null;
  if (!offer) return { ok: false, say: Click.WHY.gone };
  clicking = true;
  lastClick = null; // S33: a new attempt clears the old one first
  let r = { word: 'failed' };
  try { r = await clickFor(offer); } catch { console.error('[click] failed'); } finally { clicking = false; }
  const o = Click.outcome(r.word);
  if (o.ok) lastClick = { id: offer.id, at: Date.now() };
  console.log(`[click] ${o.log}`);
  bus.emit('click', { ok: o.ok });
  return o.ok ? { ok: true, say: Click.done(offer.name) } : { ok: false, say: r.why || o.say };
});
ipc.handle('click:cancel', (e, id) => fromOverlay(e) && clickConfirm.cancel(String(id)));
ipc.handle('screen:cancel', (e, id) => fromOverlay(e) && screenConfirm.cancel(String(id)));

function openApps() {
  if (appsWin) return appsWin.focus();
  appsWin = new BrowserWindow({
    width: 540, height: 640, minimizable: false, maximizable: false,
    title: 'Ai-01 - App context', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  appsWin.loadFile(path.join(__dirname, 'renderer', 'apps.html'));
  appsWin.on('closed', () => { appsWin = null; });
}

ipc.handle('apps:get', () => ({
  appContext: screensCfg.appContext,
  exclusions: screensCfg.exclusions,
  defaults: WinCtx.DEFAULT_EXCLUSIONS,
  mac: MAC,
  // what the next event's note would say (only while app context is on)
  preview: screensCfg.appContext ? appContextLine() : '',
}));
ipc.handle('apps:save', (_e, form) => {
  setScreens({ appContext: Boolean(form?.appContext), exclusions: WinCtx.normalizeExclusions(form?.exclusions) });
  return { ok: true, exclusions: screensCfg.exclusions };
});

// ---- the hub (S21): listen to HelloAI Hub rooms, tell the user when one needs them ----
// Off until configured. Ai-01 joins nothing and posts only what the user confirmed (S22). The token is
// kept with the API keys (saveKey('hub', ...)), never logged, never in a report or export.
// Room text is untrusted: it stays in main (hubNotes) until the brain summarises it, and
// reply.js lets a hub turn only walk to the front, wave and hop.
// seqs: the replay position per hub (ws:// address -> seq), so one hub's never starts another (S27a)
const HUB_DEFAULTS = { enabled: false, url: '', me: 'cmc', handoffs: true, rooms: {}, seqs: {} };
const HUB_SEQS_KEPT = 20;
let hubCfg = { ...HUB_DEFAULTS };
let hubStore = null;
let hubState = { state: 'stopped', code: 'unconfigured' };
let hubTimer = null;
const hubAuthors = HubPolicy.createAuthors();
const hubNotes = new Map(); // id -> { room, from, text, count }: waiting for the overlay to ask about it
const hubMoved = new Set(); // ids dropped by a Hub or account switch (S27a): not told on the new Hub
let hubNoteId = 0;
// S27a (FND-004, FND-003): the connection and what belongs to the hub it talks to: the
// held notices (gate), the room of the latest notice (where /reply and "tell the room" go,
// S22) and the one answer waiting for the user's yes. hublink.js.
const hubLink = HubLink.createLink({
  seqs: {
    load: (key) => (Number.isFinite(hubCfg.seqs[key]) ? hubCfg.seqs[key] : null),
    // the Hub just saved goes last: the HUB_SEQS_KEPT kept are the ones used most recently (#7686)
    save: (key, seq) => { const { [key]: _, ...rest } = hubCfg.seqs; hubCfg.seqs = { ...rest, [key]: seq }; saveHubCfg(); },
  },
  onState: setHubState,
  onMessage: onHubMessage,
  // byLive: a live message ended the replay and is about to be told itself, so the
  // return line gives way to it, as to any live notice (the tray count is the sign)
  onCaughtUp: ({ byLive }) => tellReturn(byLive || hubLink.gate().held() > 0),
  onOfferGone: hubOfferGone,
  onSession: hubSessionChanged,
});
// "While I was away" (S24): per room, the latest sender and a count; never message text.
let awayStore = null;
let away = AwayList.create();
const saveAway = () => awayStore?.save(away.data());
let awayAtOffer = null; // { id, seen }: the room's row when the pending reply was offered
// S25: the one line on coming back. caught: catch-up notices listed since the app
// started; told: that number when the line was last said; returnedAt: when the user last
// came back from being away (null once the line for that return is said).
let awayCaught = 0;
let awayTold = 0;
let returnedAt = null;
let lastPresence = 'here';

function loadHubCfg() {
  hubStore = jsonStore(path.join(app.getPath('userData'), 'hub.json'), HUB_DEFAULTS);
  hubCfg = normalizeHubCfg(hubStore.load());
  awayStore = jsonStore(path.join(app.getPath('userData'), 'away.json'), { rooms: {} });
  away = AwayList.create(awayStore.load());
  pruneAway();
}

function normalizeHubCfg(c) {
  const rooms = {};
  for (const [name, r] of Object.entries(c?.rooms && typeof c.rooms === 'object' ? c.rooms : {})) {
    if (typeof name === 'string' && name && !name.startsWith('dm:')) rooms[name.slice(0, 120)] = { mute: Boolean(r?.mute), everything: Boolean(r?.everything) };
  }
  return {
    enabled: Boolean(c?.enabled), url: String(c?.url || '').trim().slice(0, 300), me: String(c?.me ?? 'cmc').slice(0, 300),
    handoffs: c?.handoffs !== false, rooms, seqs: normalizeHubSeqs(c),
  };
}

// The replay position per hub address. Before S27a there was one seq, for the hub saved with it.
function normalizeHubSeqs(c) {
  const seqs = {};
  for (const [key, seq] of Object.entries(c?.seqs && typeof c.seqs === 'object' ? c.seqs : {})) {
    if (Hub.wsUrl(key) === key && Number.isFinite(seq)) seqs[key] = seq;
  }
  const key = Hub.wsUrl(String(c?.url || '').trim());
  if (key && !(key in seqs) && Number.isFinite(c?.seq)) seqs[key] = c.seq;
  // the saved Hub's position is never the one dropped: it goes last (#7686)
  if (key && key in seqs) { const seq = seqs[key]; delete seqs[key]; seqs[key] = seq; }
  return Object.fromEntries(Object.entries(seqs).slice(-HUB_SEQS_KEPT));
}

const saveHubCfg = () => hubStore?.save(hubCfg);
const hubConfigured = () => Boolean(hubCfg.enabled && Hub.wsUrl(hubCfg.url) && loadKeys().hub);
const hubPolicyCfg = () => ({ me: hubCfg.me, self: ['Ai-01', hubState.addr].filter(Boolean), handoffs: hubCfg.handoffs, rooms: hubCfg.rooms });

// Connect to the hub in hubCfg, or to none. The old connection flushes into its own hub's
// position first, and an answer waiting for a yes goes if the hub, account or room changed.
function startHub() {
  if (!hubConfigured()) {
    hubLink.use(null);
    setHubState({ state: 'stopped', code: hubCfg.enabled ? 'unconfigured' : 'off' });
    return;
  }
  hubLink.use({ url: hubCfg.url, token: loadKeys().hub, me: hubCfg.me, rooms: hubRoomNames() });
}

// S27a: another hub or account. What the old one handed on and held is not told here.
// The overlay drops the notices it still queues from the old session (#7686, finding 2);
// one held here for the brain comes back 'moved'; one whose summary the brain is already
// writing has left hubNotes, and the overlay's own epoch drops it (#7697).
function hubSessionChanged() {
  for (const id of hubNotes.keys()) hubMoved.add(id);
  while (hubMoved.size > 20) hubMoved.delete(hubMoved.values().next().value);
  hubNotes.clear();
  if (hubTimer) { clearTimeout(hubTimer); hubTimer = null; }
  send('hub-reset');
}

// S27a (FND-003): the answer waiting for a yes was cancelled because its hub, account or
// room changed. The overlay takes it off the screen; a yes after this posts nothing.
function hubOfferGone(id, why) {
  if (awayAtOffer?.id === id) awayAtOffer = null;
  console.log(`[hub] offer ${id} cancelled: the ${why} changed`);
  send('offer-gone', { id, say: 'Not posted: the Hub settings changed.' });
}

function setHubState(s) {
  const changed = s.state !== hubState.state || s.code !== hubState.code;
  hubState = { ...hubState, ...s };
  if (!changed) return;
  if (s.state !== 'connecting') console.log(`[hub] ${s.state}${s.code ? ` (${s.code})` : ''}${s.wait ? `, retry in ${Math.round(s.wait)}s` : ''}`);
  bus.emit('hub', { state: s.state, code: s.code || null });
  refreshTray();
}

// Rows for rooms that are muted or no longer watched go, as the gate drops what it held.
function pruneAway() {
  if (away.prune(Object.keys(hubCfg.rooms).filter((room) => !hubCfg.rooms[room].mute))) saveAway();
}

// Open a watched room's page in the browser. The envelope's chip and the tray's list both
// come here, and the room counts as opened only when the browser could be started.
async function openHubRoom(name) {
  const url = Courier.roomUrl(hubCfg.url, name, hubRoomNames());
  const had = away.total();
  const ok = await AwayList.openRoom(away, name, url, (u) => shell.openExternal(u));
  if (ok && away.total() !== had) { saveAway(); refreshTray(); }
  return ok;
}

// catchUp: the message happened while Ai-01 was not connected (hub.js). Those go to the
// away list and nowhere else, whatever their age: no bubble, no speech (S25).
function onHubMessage(msg, { old, catchUp }) {
  hubAuthors.add(msg.id, msg.from);
  checkQuiet(); // S27: the end timer may have slept with the machine
  const reason = HubPolicy.reason(msg, hubPolicyCfg(), hubAuthors.get);
  const where = AwayList.route({ reason, catchUp, old, quiet: quietOn() });
  if (where === 'drop') return; // not for the user, or a live message that claims to be old
  console.log(`[hub] #${msg.seq} in ${msg.room}: ${reason}${where === 'list' ? (catchUp ? ' (catch-up)' : ' (quiet)') : ''}`); // never the text
  // reason() is null for rooms that are muted or not watched, so the list has the gate's filter
  const added = away.add({ room: msg.room, from: msg.from, at: msg.created_at, seq: msg.seq, reason });
  if (added) { saveAway(); refreshTray(); }
  if (where === 'list') {
    // S27: listed because of quiet is not counted for the return line, so it is not told
    // a second time when the user later comes back from away; Wake up reads the list itself
    if (added && catchUp) awayCaught++;
    bus.emit('hub', { room: msg.room, seq: msg.seq, reason, listed: true });
    return;
  }
  bus.emit('hub', { room: msg.room, seq: msg.seq, reason, held: true });
  hubLink.gate().push({ room: msg.room, reason, from: msg.from, text: msg.text, seq: msg.seq });
  pumpHub();
}

// The one line about what was caught up on while the user was away: a count and a room,
// made here, never by the model. Asked when a replay has just finished (hub.js
// onCaughtUp) and when the user has just come back; the rules are AwayList.returnStep.
// liveDue: a live notice is being told at this moment.
// The line is never queued. Catch-up that isn't spoken of now is spoken of later only if
// the user is away now (their return says it); otherwise the tray count is the signal:
// a reconnect while they sat at the desk, a full-screen app, a return too long ago.
function tellReturn(liveDue = false) {
  const step = AwayList.returnStep({ returnedAt, caught: awayCaught, told: awayTold }, {
    now: Date.now(), away: presence.state.state === 'away', blocked: ducked || !overlay || quietOn(), liveDue,
  });
  returnedAt = step.returnedAt;
  awayTold = step.told;
  const n = Math.min(step.say, away.total());
  const row = away.rows().find((r) => r.count > 0);
  if (!row || n < 1) return; // opened in the meantime: nothing left to say
  console.log(`[hub] back: ${n} caught up, latest in ${row.room}`);
  bus.emit('hub', { room: row.room, count: n, returned: true });
  hubLink.setLast(row.room);
  if (!present) summon({ auto: true });
  // plain: the overlay shows the envelope and says this line as it is, without the brain
  send('hub', { id: `r${++hubNoteId}`, room: row.room, fallback: AwayList.returnText(n, row.room), plain: true });
}

// Hand what may be told now to the overlay; wait while the user is away or a full-screen
// app is up. A room told about less than 10 minutes ago waits its turn (hubpolicy.js).
function pumpHub() {
  if (hubTimer) { clearTimeout(hubTimer); hubTimer = null; }
  const blocked = presence.state.state === 'away' || ducked || !overlay || quietOn(); // S27: quiet holds nothing back, it lists
  const hubGate = hubLink.gate();
  for (const { room, count, item } of hubGate.due(Date.now(), { blocked })) {
    const id = `h${++hubNoteId}`;
    hubNotes.set(id, { room, from: item.from, text: item.text, count });
    if (hubNotes.size > 10) hubNotes.delete(hubNotes.keys().next().value);
    bus.emit('hub', { id, room, count, told: true });
    hubLink.setLast(room);
    if (!present) summon({ auto: true });
    // the overlay gets the room and a plain fallback line, never the message text
    const who = String(item.from).split('@')[0].replace(/^guest-/, '');
    send('hub', { id, room, fallback: count > 1 ? `${count} new messages in ${room}.` : `New message in ${room} from ${who}.` });
  }
  const at = hubGate.nextAt();
  if (at !== null && !blocked) hubTimer = setTimeout(pumpHub, Math.max(1000, at - Date.now()));
}

// ---- answering a room (S22): nothing is posted without the user's yes ----
const hubRoomNames = () => Object.keys(hubCfg.rooms);

// An answer for the user to confirm: { id, room, text (word for word, as it will be posted),
// until } for the overlay, or { error } it says instead.
function offerPost(room, text) {
  if (!hubConfigured()) return { error: "I'm not connected to a hub. Set it up under Hub settings in my tray menu." };
  const name = Courier.findRoom(room, hubRoomNames());
  if (!name) return { error: hubRoomNames().length ? "Which room? Say or type its name, for example /reply ai-01-roadmap thanks." : "I'm not watching any hub room. Choose some in Hub settings." };
  deskConfirm.cancel(); // S26: one offer at a time, post or open
  clickConfirm.cancel();
  screenConfirm.cancel();
  contactConfirm.cancel(); // E1: or a contact
  // S27a: bound to this hub, account and room; checked again at the yes
  const offer = hubLink.offer(name, text);
  if (!offer) return { error: "I'm not connected to a hub. Set it up under Hub settings in my tray menu." };
  // what the away list held for the room now: that is what the user is answering (S24)
  awayAtOffer = { id: offer.id, seen: away.seen(name) };
  return { id: offer.id, room: offer.room, text: offer.text, until: offer.until };
}

// The overlay's courier chips and commands. Room names are checked against the settings
// here, whatever the overlay sends.
ipc.handle('hub:act', async (_e, what, room) => {
  const name = Courier.findRoom(room, hubRoomNames());
  if (!name) return { ok: false };
  if (what === 'mute') { setHubRoom(name, { mute: true }); return { ok: true }; }
  if (what === 'open') {
    return { ok: await openHubRoom(name) };
  }
  return { ok: false };
});
// Typed: /reply ..., or @room ... from the Reply chip. null: an ordinary message after all.
ipc.handle('hub:propose', (_e, typed) => {
  const parsed = Courier.parseTyped(String(typed || ''), hubRoomNames(), hubLink.last());
  if (!parsed) return null;
  if (parsed.error) return { error: parsed.error };
  return offerPost(parsed.room, parsed.text);
});
// The yes. Posted as Ai-01's hub identity, at most once, and only to the hub, account and
// room it was offered for (S27a, FND-003). The web UI posts without joining; if this hub
// wants members, hublink.js joins that one room and tries once more.
ipc.handle('hub:post', async (_e, id) => {
  const r = await hubLink.confirm(String(id));
  if (r.code === 'gone') return { ok: false, say: "That one isn't waiting any more (cancelled, replaced or 30 seconds passed), so I didn't post it." };
  if (r.code === 'moved') return { ok: false, say: 'The Hub settings changed after I asked, so nothing was posted.' };
  // not connected: nothing left the machine (#7698 nit 2: confirm always sends the offer back)
  if (r.code === 'offline' && !r.error) {
    console.warn(`[hub] not connected: nothing posted to ${r.offer.room}`);
    return { ok: false, say: `I couldn't reach the hub, so nothing was posted to ${r.offer.room}.` };
  }
  const offer = r.offer;
  if (r.ok) console.log(`[hub] posted #${r.seq ?? '?'} to ${offer.room}`); // never the text
  else console.warn(`[hub] post to ${offer.room} failed: ${r.error}`);
  bus.emit('hub', r.ok ? { room: offer.room, seq: r.seq, posted: true, ok: true, ms: r.ms } : { room: offer.room, posted: true, ok: false, code: r.code, ms: r.ms });
  // An answered room is a seen room, up to what was there when the reply was offered;
  // a message that came in during the 30 seconds still counts.
  if (r.ok && awayAtOffer?.id === offer.id && away.opened(offer.room, awayAtOffer.seen)) { saveAway(); refreshTray(); }
  // S27b (FND-011): an unanswered post may be in the room. The room stays unread, and the
  // user is offered the room to look at; nothing is sent again by itself.
  if (r.ok) return { ok: true, say: `Posted to ${offer.room}.` };
  if (r.code === 'unknown') return { ok: false, unknown: true, room: offer.room, say: `I don't know if it reached ${offer.room}: the hub didn't confirm it. Open the room to check before you send it again.` };
  if (r.code === 'refused') return { ok: false, say: `The hub refused it, so nothing was posted to ${offer.room}.` };
  return { ok: false, say: `I couldn't reach the hub, so nothing was posted to ${offer.room}.` };
});
ipc.handle('hub:cancel', (_e, id) => hubLink.cancel(String(id)));

function setHubRoom(room, change) {
  if (!hubCfg.rooms[room]) return;
  hubCfg.rooms[room] = { ...hubCfg.rooms[room], ...change };
  if (change.mute) { hubLink.gate().mute(room); pruneAway(); }
  saveHubCfg();
  refreshTray();
}

function hubLabel() {
  if (!hubCfg.enabled) return 'off';
  const s = hubState;
  if (s.code === 'unconfigured') return 'not set up';
  return { connected: 'connected', connecting: 'connecting', waiting: 'offline, retrying', unauthorized: 'token refused', stopped: 'off' }[s.state] || s.state;
}

// The tray's "While I was away": one row per room that had something for the user. A
// click opens the room in the browser and clears its count.
function awayMenu() {
  const rows = away.rows();
  const total = away.total();
  const now = new Date();
  return {
    label: total ? `While I was away (${away.totalText()})` : 'While I was away',
    submenu: rows.length
      ? rows.map((row) => ({ label: AwayList.label(row, now), click: () => openHubRoom(row.room) }))
      : [{ label: 'Nothing yet', enabled: false }],
  };
}

// ---- desk verbs (S26): "open notes", for what the user added and ticked ----
// The list lives in desk.json. A path gets into it only through the file dialog below (or
// the user's own edit of that file), and is checked again at every yes. Nothing here reads
// a path, a name or an argument from a brain reply, a hub message or the overlay: the
// overlay sends the user's own sentence, and afterwards an offer id.
let deskStore = null;
let desk = { entries: [] };
let deskWin = null;
let deskProblems = new Map(); // id -> why an entry cannot be opened (a hand-edited desk.json); such an entry is never offered
const deskConfirm = Desk.createConfirm(); // one open offer waiting for the user's yes

function loadDesk() {
  deskStore = jsonStore(path.join(app.getPath('userData'), 'desk.json'), { entries: [] });
  desk = Desk.normalize(deskStore.load());
  checkDesk();
}

// What the list holds is looked at when it loads and when it changes; the full check,
// with the disk, runs again at every yes.
function checkDesk() {
  deskProblems = new Map();
  for (const e of desk.entries) {
    const verdict = Desk.allowed(e.kind, e.path, process.platform, deskShortcut(e));
    if (!verdict.ok) deskProblems.set(e.id, verdict.why);
  }
}

function saveDesk(next) {
  desk = Desk.normalize(next);
  checkDesk();
  deskStore.save(desk);
  deskWin?.webContents.send('desk:changed');
  refreshTray();
}

// What desk.js needs from the system. shell.readShortcutLink exists on Windows only, and
// desk.js asks for it only there.
const deskDeps = () => ({
  platform: process.platform,
  stat: (p) => fs.promises.stat(p),
  realpath: (p) => fs.promises.realpath(p),
  readShortcut: (p) => shell.readShortcutLink(p),
  openPath: (p) => shell.openPath(p),
  readdir: (p) => fs.promises.readdir(p), // S32: names only
  ...(process.platform === 'win32' ? { raise: (paths) => raiseWindow({ spawn, paths }) } : {}), // S37
});

function deskShortcut(entry) {
  // only a shortcut on this computer is read: reading one on a share would be a network call
  if (!Desk.isShortcut(entry.kind, entry.path, process.platform) || !Desk.isLocal(entry.path, process.platform)) return undefined;
  try { return shell.readShortcutLink(entry.path); } catch { return null; }
}

const fromOverlay = (e) => Boolean(overlay) && e.sender === overlay.webContents;
const fromDeskWin = (e) => Boolean(deskWin) && e.sender === deskWin.webContents;

function deskMenu() {
  return {
    label: 'Desk',
    submenu: [
      { label: 'Desk settings...', click: openDesk },
      { type: 'separator' },
      ...(desk.entries.length
        // && is how a menu label shows one &
        ? desk.entries.map((e) => (deskProblems.has(e.id)
          ? { label: `${e.name.replace(/&/g, '&&')} (cannot be opened: see Desk settings)`, enabled: false }
          : { label: e.name.replace(/&/g, '&&'), type: 'checkbox', checked: e.on, click: (item) => saveDesk(Desk.tick(desk, e.id, item.checked)) }))
        : [{ label: 'Nothing added yet', enabled: false }]),
    ],
  };
}

function openDesk() {
  if (deskWin) return deskWin.focus();
  deskWin = new BrowserWindow({
    ...fitted(640, 620), minimizable: false, maximizable: false,
    title: 'Ai-01 - Desk', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  deskWin.loadFile(path.join(__dirname, 'renderer', 'desk.html'));
  deskWin.on('closed', () => { deskWin = null; });
}

// Only the Desk window is told the list: it has every path.
ipc.handle('desk:get', (e) => (!fromDeskWin(e) ? { max: Desk.MAX, platform: process.platform, entries: [] } : {
  max: Desk.MAX,
  platform: process.platform,
  entries: desk.entries.map((it) => ({ ...it, target: deskShortcut(it)?.target || '', problem: deskProblems.get(it.id) || '' })),
}));

const DESK_PICK = {
  app: () => ({
    title: 'Add an app to the desk',
    properties: ['openFile'],
    ...(MAC ? { defaultPath: '/Applications', filters: [{ name: 'Apps', extensions: ['app'] }] } : { filters: [{ name: 'Apps', extensions: ['exe', 'lnk'] }] }),
  }),
  file: () => ({ title: 'Add a file to the desk', properties: ['openFile'] }),
  folder: () => ({ title: 'Add a folder to the desk', properties: ['openDirectory'] }),
};

// Add app, Add file, Add folder: the page says which kind, the path comes from the dialog.
ipc.handle('desk:add', async (e, kind) => {
  if (!fromDeskWin(e) || !Object.prototype.hasOwnProperty.call(DESK_PICK, kind)) return { ok: false, why: 'That cannot be added.' };
  const full = Desk.add(desk, { kind, path: 'x' }).error; // the 21st: said before the dialog opens
  if (desk.entries.length >= Desk.MAX) return { ok: false, why: full };
  const picked = await dialog.showOpenDialog(deskWin, DESK_PICK[kind]());
  if (picked.canceled || !picked.filePaths[0]) return { ok: false, cancelled: true };
  const chosen = picked.filePaths[0];
  const verdict = await Desk.check({ kind, path: chosen }, deskDeps());
  if (!verdict.ok) return { ok: false, why: `I can't add that: ${verdict.why}.` };
  const next = Desk.add(desk, { kind, path: chosen });
  if (next.error) return { ok: false, why: next.error };
  saveDesk(next);
  return { ok: true };
});
ipc.handle('desk:rename', (e, id, name) => {
  if (!fromDeskWin(e)) return { ok: false, why: 'That cannot be changed from here.' };
  const next = Desk.rename(desk, String(id), name);
  if (next.error) return { ok: false, why: next.error };
  saveDesk(next);
  return { ok: true };
});
ipc.handle('desk:remove', (e, id) => { if (!fromDeskWin(e)) return { ok: false };
  saveDesk(Desk.remove(desk, String(id))); return { ok: true }; });
ipc.handle('desk:tick', (e, id, on) => { if (!fromDeskWin(e)) return { ok: false };
  saveDesk(Desk.tick(desk, String(id), on === true)); return { ok: true }; });

// S28: "quiet for an hour", "wake up", typed or heard. Main parses it again itself, so only
// the kinds typed and heard can change quiet mode, whatever the overlay says.
ipc.handle('quiet:ask', (e, event) => {
  if (!fromOverlay(e)) return { matched: false };
  const words = Quiet.parse({ kind: event?.kind, text: event?.text }, { quiet: quietOn() });
  if (!words) return { matched: false };
  if (words.keep) quietChanged(null); // already quiet, no length named: the end stays; say it again
  else setQuiet(words.stop ? false : words.start);
  return { matched: true };
});
// The overlay hands over what the user typed or said: { kind, text }. A ticked name gives
// an offer to show; anything else gives null, and the sentence goes to the brain as usual.
ipc.handle('desk:propose', (e, event) => {
  if (!fromOverlay(e)) return null;
  // an entry that cannot be opened is not offered: its name is an ordinary word then
  const entry = Desk.match({ kind: event?.kind, text: event?.text }, openable());
  return entry ? deskOffer(entry) : null;
});
const openable = () => desk.entries.filter((x) => !deskProblems.has(x.id));
function deskOffer(entry, front = false) {
  hubLink.cancel(); // one offer at a time, post or open
  clickConfirm.cancel();
  screenConfirm.cancel();
  contactConfirm.cancel(); // E1: or a contact
  const offer = deskConfirm.propose({ ...entry, front });
  return { id: offer.id, name: offer.name, kind: offer.kind, path: offer.path, front, until: offer.until };
}
// The log has the entry's name, the bus only whether it worked; neither has a path or a listing.
function deskDone(ok, what, name) {
  console.log(`[desk] ${what} ${name}`);
  bus.emit('desk', { ok });
}
// S32: "what's in notes": the names in a ticked folder, for the bubble. The sentence is the
// ask, so there is no yes; no brain is asked and no file is read. null: not for the desk.
ipc.handle('desk:list', async (e, event) => {
  if (!fromOverlay(e)) return null;
  const said = { kind: event?.kind, text: event?.text };
  const entry = Desk.matchList(said, openable());
  if (!entry) {
    const no = Desk.refuseList(said, openable());
    if (no) deskDone(false, 'did not list', no.name);
    return no && { say: no.say };
  }
  const r = await Desk.list(entry, deskDeps());
  deskDone(r.ok, r.ok ? 'listed' : 'did not list', entry.name);
  if (!r.ok) return { say: `I couldn't list ${entry.name}: ${r.why}.` };
  return { say: Desk.listText(entry.name, r.names), aloud: Desk.listSpoken(entry.name) };
});
// S32: "bring notes to the front": an offer for a ticked app. Its yes is desk:open's.
ipc.handle('desk:front', (e, event) => {
  if (!fromOverlay(e)) return null;
  const said = { kind: event?.kind, text: event?.text };
  const entry = Desk.matchFront(said, openable());
  if (entry) return deskOffer(entry, true);
  const no = Desk.refuseFront(said, openable());
  if (no) deskDone(false, 'did not bring forward', no.name);
  return no && { say: no.say };
});
// The yes. Only an offer id comes in; what opens is the entry as the list has it now.
ipc.handle('desk:open', async (e, id) => {
  const offer = fromOverlay(e) ? deskConfirm.take(String(id)) : null;
  if (!offer) return { ok: false, say: "That one isn't waiting any more (cancelled, replaced or 30 seconds passed), so I didn't open it." };
  const entry = desk.entries.find((x) => x.id === offer.entryId);
  let result;
  let did = 'opened';
  if (!Desk.stillTicked(offer, entry)) result = { ok: false, say: `I didn't open ${offer.name}: it was unticked, changed or removed under Desk after I asked.` };
  else if (offer.front) { // S37: the window it already has, or else an open
    const r = await Desk.front(entry, deskDeps());
    result = { ok: r.ok, say: Desk.frontSaid(entry.name, r) };
    if (r.how === 'raised') did = 'brought forward';
  } else {
    const r = await Desk.open(entry, deskDeps());
    result = r.ok ? { ok: true, say: `Opened ${entry.name}.` }
      : { ok: false, say: `I couldn't open ${entry.name}: ${r.why}.` };
  }
  deskDone(result.ok, result.ok ? did : offer.front ? 'did not bring forward' : 'did not open', offer.name);
  return result;
});
ipc.handle('desk:cancel', (e, id) => fromOverlay(e) && deskConfirm.cancel(String(id)));

// ---- Email contacts (E1) ----
// The people Ai-01 may mail, in contacts.json in userData (never in the repo). Changed by
// words ("add Test, test@example.com") on a yes to an echo, or in the Contacts window.
// Logs carry a contact's id, never its address.
let contactStore = null;
let contactList = { contacts: [] };
let contactsWin = null;
const contactConfirm = Contacts.createConfirm(); // one contact offer waiting for the user's yes

function loadContacts() {
  contactStore = jsonStore(path.join(app.getPath('userData'), 'contacts.json'), { contacts: [] });
  contactList = Contacts.normalize(contactStore.load());
}
function saveContacts(next, what, id) {
  contactList = Contacts.normalize(next);
  contactStore.save(contactList);
  if (what) console.log(`[contacts] ${what} ${id || ''}`.trim());
  contactsWin?.webContents.send('contacts:changed');
  mailWin?.webContents.send('mail:changed');
  refreshTray();
}
const fromContactsWin = (e) => Boolean(contactsWin) && e.sender === contactsWin.webContents;

function openContacts() {
  if (contactsWin) return contactsWin.focus();
  contactsWin = new BrowserWindow({
    ...fitted(560, 560), minimizable: false, maximizable: false,
    title: 'Ai-01 - Contacts', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  contactsWin.loadFile(path.join(__dirname, 'renderer', 'contacts.html'));
  contactsWin.on('closed', () => { contactsWin = null; });
}

function emailMenu() {
  return {
    label: `Email: ${mailReady() ? 'on' : 'off'}`,
    submenu: [
      { label: 'Email settings...', click: openMail },
      { label: `Contacts... (${contactList.contacts.length})`, click: openContacts },
    ],
  };
}

// ---- Email settings and sending (E2) ----
// The mailbox is the user's own, entered in the Email settings window: mail.json holds the
// server, login and From (never a password); mail.bin holds the password, encrypted with
// safeStorage, and only where the system really encrypts it (Mail.passwordStorable).
// Email is on once every field is filled and a test send passed with those settings.
let mailCfg = Mail.normalizeSettings({});
let mailStore = null;
let mailWin = null;
const mailPassFile = () => path.join(app.getPath('userData'), 'mail.bin');
const mailVault = createVault({ file: mailPassFile, storage: safeStorage, fs, empty: '', log: vaultLog('mail') });
const fromMailWin = (e) => Boolean(mailWin) && e.sender === mailWin.webContents;
const mailTest = Courier.createConfirm({ prefix: 't', ms: 2 * 60 * 1000, keep: (o) => ({ contactId: String(o.contactId), address: String(o.address), fp: String(o.fp) }) });

function loadMail() {
  mailStore = jsonStore(path.join(app.getPath('userData'), 'mail.json'), {});
  mailCfg = Mail.normalizeSettings(mailStore.load());
}
function canKeepMailPassword() {
  let backend;
  try { backend = process.platform === 'linux' ? safeStorage.getSelectedStorageBackend() : undefined; } catch { backend = undefined; }
  return Mail.passwordStorable({ available: mailVault.available(), backend, platform: process.platform });
}
const loadMailPassword = () => (canKeepMailPassword() ? mailVault.value() : '');
// Also when it can't be read or used right now: it may be back later (S43).
const mayHoldPassword = () => Boolean(mailVault.value()) || !mailVault.known();
const mailReady = () => Mail.ready(mailCfg, Boolean(loadMailPassword()));
function saveMail(next) {
  mailCfg = Mail.normalizeSettings(next);
  mailStore.save(mailCfg);
  refreshTray();
}

// The one way to send: by contact id. The approval rule is the caller's (E4's draft card,
// the test send below).
const mailer = Mail.createSender({
  createTransport: (options) => require('nodemailer').createTransport(options),
  getSettings: () => mailCfg,
  getPassword: loadMailPassword,
  getContacts: () => contactList.contacts,
  log: (line) => console.log(line), // the class and the contact id only
});

function openMail() {
  if (mailWin) return mailWin.focus();
  mailWin = new BrowserWindow({
    ...fitted(560, 700), minimizable: false, maximizable: false,
    title: 'Ai-01 - Email settings', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  mailWin.loadFile(path.join(__dirname, 'renderer', 'mail.html'));
  mailWin.on('closed', () => { mailWin = null; mailTest.cancel(); });
}

// What the window shows: the settings without any password, whether one is saved, and the
// contacts to pick a test recipient from.
function mailState() {
  const { host, port, mode, login, from, fromName } = mailCfg;
  return {
    settings: { host, port, mode, login, from, fromName },
    hasPassword: mayHoldPassword(),
    canKeepPassword: canKeepMailPassword(),
    ready: mailReady(),
    contacts: contactList.contacts.map(({ id, name, address }) => ({ id, name, address })),
  };
}
ipc.handle('mail:get', (e) => (fromMailWin(e) ? mailState() : null));
// form: { host, port, mode, login, from, fromName, password ('' keeps the saved one), clearPassword }
ipc.handle('mail:save', oneSave(async (e, form) => {
  if (!fromMailWin(e) || !form || typeof form !== 'object') return { ok: false, why: 'That cannot be changed from here.' };
  const next = Mail.normalizeSettings({ ...form, stamp: mailCfg.stamp, verified: mailCfg.verified });
  if (String(form.host || '').trim() && !next.host) return { ok: false, why: "That server name isn't one I can use (for example smtp.example.com)." };
  if (String(form.from || '').trim() && !next.from) return { ok: false, why: "That From address isn't one I can use: write it as name@example.com." };
  if (!['ssl', 'starttls'].includes(form.mode)) return { ok: false, why: 'Choose SSL/TLS or STARTTLS.' };
  const password = typeof form.password === 'string' ? form.password : '';
  // S40: the saved password stays with the mail server it was saved for.
  if (!mailVault.known()) await mailVault.refresh();
  if (next.host && next.host !== mailCfg.host && !password && !form.clearPassword && mayHoldPassword()) return { ok: false, why: KeyHome.say('password', true) };
  if (password || form.clearPassword) {
    if (password && !canKeepMailPassword()) return { ok: false, why: Mail.SAY.noSafeStorage };
    next.stamp = password ? require('crypto').randomUUID() : ''; // a new password needs a new test send
    try {
      await KeyHome.saveBoth({
        settings: () => mailStore.save(Mail.normalizeSettings(next)),
        secret: async () => {
          try { await mailVault.replace(password || null); } catch { throw new Error(`I couldn't ${password ? 'save' : 'remove'} the password.`); } // null deletes the file
        },
        undo: () => mailStore.save(mailCfg),
      });
    } catch (error) {
      return { ok: false, why: error.message };
    }
  }
  saveMail(next);
  console.log('[mail] settings saved'); // nothing more: no server, login or address
  return { ok: true, state: mailState() };
}));
// The test send, step 1: what would go where. Nothing is sent yet.
ipc.handle('mail:test-propose', (e, contactId) => {
  if (!fromMailWin(e)) return { ok: false, why: 'That cannot be done from here.' };
  if (!Mail.complete(mailCfg) || !loadMailPassword()) return { ok: false, why: 'Fill in every field and save a password first.' };
  const c = contactList.contacts.find((x) => x.id === String(contactId));
  if (!c) return { ok: false, why: 'Pick a contact first (add one under Contacts).' };
  const o = mailTest.propose({ contactId: c.id, address: c.address, fp: Mail.fingerprint(mailCfg) });
  return { ok: true, id: o.id, name: c.name, address: c.address, subject: Mail.TEST.subject, text: Mail.TEST.text, until: o.until };
});
// Step 2: only a click on Send test in that confirmation sends it, through the one send path.
ipc.handle('mail:test-send', async (e, id) => {
  const o = fromMailWin(e) ? mailTest.take(String(id)) : null;
  if (!o) return { ok: false, say: "That test isn't waiting any more (cancelled or 2 minutes passed), so nothing was sent." };
  const c = contactList.contacts.find((x) => x.id === o.contactId);
  if (!c || c.address !== o.address) return { ok: false, say: 'That contact changed after you asked, so nothing was sent.' };
  if (Mail.fingerprint(mailCfg) !== o.fp) return { ok: false, say: 'The settings changed after you asked, so nothing was sent.' };
  const r = await mailer.send({ to: c.id, subject: Mail.TEST.subject, text: Mail.TEST.text });
  if (r.ok && Mail.fingerprint(mailCfg) === o.fp) saveMail({ ...mailCfg, verified: o.fp }); // email is on with these settings
  return { ok: r.ok, say: r.say, state: mailState() };
});
ipc.handle('mail:test-cancel', (e, id) => fromMailWin(e) && mailTest.cancel(String(id)));

// ---- Drafting an email (E3) and the draft card (E4) ----
// "email Ann that the build is up", typed or said: the contact is found before any model
// is called, and the brain that is set writes { subject, body } from her name and the
// request, addresses removed. The draft is held here (Drafts), never in the conversation,
// memory or an export. The overlay shows it on a card and never sends its own copy: an
// approval names the draft and its revision, and main checks both, the five minutes and
// the contact's address before the one send path is called, once.
const drafts = Drafts.createDrafts();
let drafting = null; // the AbortController of the draft being written (one at a time)
const EDIT_MAX = 500;

const cardOf = (d) => (d ? { draftId: d.draftId, revision: d.revision, name: d.name, address: d.address, subject: d.subject, body: d.body, state: d.state, until: d.until } : null);

// Writes with the brain that is set; the result goes to the overlay as 'email-card'.
async function writeDraft(request) {
  drafting?.abort();
  const controller = new AbortController();
  drafting = controller;
  const rt = runtime('main');
  const started = Date.now();
  let r;
  try {
    r = await brain.draft(request, rt, controller.signal);
  } catch {
    r = { ok: false, say: 'Something went wrong, so there is no draft.' };
  } finally {
    if (drafting === controller) drafting = null;
  }
  emitReply(`draft-${started}`, { kind: 'draft' }, 'main', rt, started, r); // in Activity: which brain, how long; never the text
  return r;
}
function stopDrafting() {
  drafting?.abort();
  drafting = null;
}
function dropDraft() {
  stopDrafting();
  if (drafts.drop()) send('email-gone');
}

// The overlay hands over what the user typed or said. null: an ordinary sentence, which goes
// to the brain as usual. { say }: a fixed sentence (not on the list, email off...). { writing }:
// the draft is being written, and comes as 'email-card'.
ipc.handle('email:propose', (e, event) => {
  if (!fromOverlay(e)) return null;
  const m = Email.match({ kind: event?.kind, text: event?.text }, contactList.contacts);
  if (!m) return null;
  if (m.unknown !== undefined) return { say: Email.unknownSay(m.unknown) };
  if (!mailReady()) return { say: Email.SAY.off };
  if (!m.what) return { say: Email.SAY.what(m.contact.name) };
  const c = m.contact;
  drafts.drop(); // a new request replaces the card: the old draft can't be sent from now on
  (async () => {
    const r = await writeDraft({ name: c.name, what: m.what });
    if (r.aborted) return;
    if (!r.ok) { send('email-card', { say: r.say || 'Something went wrong, so there is no draft.' }); return; }
    const current = contactList.contacts.find((x) => x.id === c.id);
    if (!current || current.address !== c.address) { send('email-card', { say: Drafts.NO.contact(c.name) }); return; }
    const card = drafts.create({ contactId: c.id, address: c.address, name: c.name, ...Email.finish(r, mailCfg.fromName),
      meta: { what: m.what, raw: { subject: r.subject, body: r.body }, edits: [] } });
    console.log(`[email] draft ${card.draftId} for ${c.id}`); // never the text or the address
    send('email-card', { card: cardOf(card), say: Email.SAY.ready(c.name) });
  })();
  return { writing: true, name: c.name };
});

// The approval: { draftId, revision }, from a click on Send or "send it" / "send the email".
ipc.handle('email:send', async (e, approval) => {
  if (!fromOverlay(e)) return { ok: false, say: Drafts.NO.gone };
  const id = typeof approval?.draftId === 'string' ? approval.draftId : '';
  if (!mailReady()) {
    drafts.drop(id);
    return { ok: false, say: Email.SAY.off, gone: true };
  }
  const a = drafts.approve({ draftId: id, revision: approval?.revision }, contactList.contacts);
  if (!a.ok) {
    const still = drafts.pending();
    return { ok: false, say: a.refused, gone: !still || still.draftId !== id, card: still && still.draftId === id ? cardOf(still) : null };
  }
  let r;
  try {
    r = await mailer.send({ to: a.draft.contactId, subject: a.draft.subject, text: a.draft.body });
  } catch {
    r = { ok: false, say: Mail.SAY.network };
  } finally {
    drafts.done(a.draft.draftId); // sent or not, it is gone: never sent twice, never retried by itself
  }
  bus.emit('email', { ok: r.ok, class: r.class || 'network' });
  return { ok: r.ok, say: r.say, gone: true };
});

ipc.handle('email:drop', (e, id) => {
  if (!fromOverlay(e)) return false;
  const p = drafts.pending();
  if (p && p.draftId === String(id) && p.state === 'writing') stopDrafting();
  return drafts.drop(String(id));
});

// A change: { draftId, revision, instruction } from Edit on the card or an edit phrase.
// The new draft comes as 'email-card' and needs its own approval.
ipc.handle('email:edit', (e, change) => {
  if (!fromOverlay(e)) return { ok: false };
  const id = typeof change?.draftId === 'string' ? change.draftId : '';
  const instruction = String(change?.instruction || '').replace(/\s+/g, ' ').trim().slice(0, EDIT_MAX);
  if (!instruction) return { ok: false, say: 'What should I change?' };
  const before = drafts.pending();
  if (!drafts.writing(id, change?.revision)) {
    return { ok: false, say: before && before.draftId === id ? (before.state === 'writing' ? Drafts.NO.writing : Drafts.NO.stale) : Drafts.NO.gone };
  }
  const meta = drafts.meta(id);
  const edits = [...(meta.edits || []), instruction];
  (async () => {
    const r = await writeDraft({ name: before.name, what: meta.what, edits, previous: meta.raw });
    if (r.aborted) { drafts.unwrite(id); return; }
    if (!r.ok) {
      const back = drafts.unwrite(id);
      send('email-card', { card: cardOf(back), say: r.say || 'Something went wrong, so the draft is as it was.' });
      return;
    }
    const next = drafts.revise(id, Email.finish(r, mailCfg.fromName), { raw: { subject: r.subject, body: r.body }, edits });
    if (!next) return; // dropped or replaced meanwhile
    send('email-card', { card: cardOf(next), say: `New draft for ${next.name}.` });
  })();
  return { ok: true, card: cardOf(drafts.pending()) };
});

// The overlay hands over what the user typed or said: { kind, text }. Main parses it again
// itself. A contact line gives an echo to show ({ id, op, name, address, to, until }) or
// { error } to say; anything else gives null and goes on as before. A rename or remove of a
// name that isn't on the list is an ordinary sentence.
ipc.handle('contacts:propose', (e, event) => {
  if (!fromOverlay(e)) return null;
  const parsed = Contacts.parse({ kind: event?.kind, text: event?.text });
  if (!parsed) return null;
  let what;
  if (parsed.op === 'add') {
    const check = Contacts.add(contactList, parsed);
    if (check.error) return { error: check.error };
    what = { op: 'add', name: check.contact.name, address: check.contact.address };
  } else {
    const c = Contacts.find(parsed.name, contactList.contacts);
    if (!c) return null;
    if (parsed.op === 'rename') {
      const check = Contacts.rename(contactList, c.id, parsed.to);
      if (check.error) return { error: check.error };
    }
    what = { op: parsed.op, contactId: c.id, name: c.name, address: c.address, to: parsed.to };
  }
  hubLink.cancel(); // one offer at a time
  deskConfirm.cancel();
  screenConfirm.cancel();
  clickConfirm.cancel();
  const o = contactConfirm.propose(what);
  return { id: o.id, op: o.op, name: o.name, address: o.address, to: o.to, until: o.until };
});
// The yes: only an offer id comes in. Adding a contact never approves a send.
ipc.handle('contacts:answer', (e, id) => {
  const o = fromOverlay(e) ? contactConfirm.take(String(id)) : null;
  if (!o) return { ok: false, say: "That one isn't waiting any more (cancelled, replaced or 30 seconds passed), so nothing changed." };
  const r = Contacts.apply(contactList, o);
  if (!r.contacts) return { ok: false, say: r.say };
  const before = new Set(contactList.contacts.map((c) => c.id));
  saveContacts({ contacts: r.contacts }, o.op === 'add' ? 'added' : o.op === 'rename' ? 'renamed' : 'removed',
    o.op === 'add' ? r.contacts.find((c) => !before.has(c.id))?.id : o.contactId);
  return { ok: true, say: r.say };
});
ipc.handle('contacts:cancel', (e, id) => fromOverlay(e) && contactConfirm.cancel(String(id)));

// The Contacts window: the list with addresses, and add, rename, remove (no echo needed:
// the window shows what it changes).
ipc.handle('contacts:get', (e) => (fromContactsWin(e) ? { max: Contacts.MAX, contacts: contactList.contacts } : { max: Contacts.MAX, contacts: [] }));
ipc.handle('contacts:add', (e, name, address) => {
  if (!fromContactsWin(e)) return { ok: false, why: 'That cannot be changed from here.' };
  const r = Contacts.add(contactList, { name, address });
  if (r.error) return { ok: false, why: r.error };
  saveContacts(r, 'added', r.contact.id);
  return { ok: true };
});
ipc.handle('contacts:rename', (e, id, name) => {
  if (!fromContactsWin(e)) return { ok: false, why: 'That cannot be changed from here.' };
  const r = Contacts.rename(contactList, String(id), name);
  if (r.error) return { ok: false, why: r.error };
  saveContacts(r, 'renamed', String(id));
  return { ok: true };
});
ipc.handle('contacts:remove', (e, id) => {
  if (!fromContactsWin(e)) return { ok: false };
  saveContacts(Contacts.remove(contactList, String(id)), 'removed', String(id));
  return { ok: true };
});

function hubMenu() {
  const rooms = Object.keys(hubCfg.rooms).sort();
  return {
    label: `Hub: ${hubLabel()}${away.total() ? `, ${away.totalText()} waiting` : ''}`,
    submenu: [
      { label: 'Hub settings...', click: openHub },
      awayMenu(),
      ...(hubState.state === 'waiting' || hubState.state === 'unauthorized' ? [{ label: 'Try the hub again now', click: () => hubLink.client()?.reconnect() }] : []),
      { type: 'separator' },
      { label: 'Tell me about handoffs', type: 'checkbox', checked: hubCfg.handoffs, click: (item) => { hubCfg.handoffs = item.checked; saveHubCfg(); } },
      ...(rooms.length ? [{ label: 'Mute a room:', enabled: false }] : [{ label: 'No rooms watched yet', enabled: false }]),
      ...rooms.map((room) => ({ label: room, type: 'checkbox', checked: hubCfg.rooms[room].mute, click: (item) => setHubRoom(room, { mute: item.checked }) })),
    ],
  };
}

let hubWin = null;
function openHub() {
  if (hubWin) return hubWin.focus();
  hubWin = new BrowserWindow({
    ...fitted(560, 760), minimizable: false, maximizable: false,
    title: 'Ai-01 - Hub', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  hubWin.loadFile(path.join(__dirname, 'renderer', 'hub.html'));
  hubWin.on('closed', () => { hubWin = null; });
}

ipc.handle('hub:get', () => ({
  enabled: hubCfg.enabled, url: hubCfg.url, me: hubCfg.me, handoffs: hubCfg.handoffs, rooms: hubCfg.rooms,
  hasToken: Boolean(loadKeys().hub), state: hubLabel(), addr: (hubState.state === 'connected' && hubState.addr) || null,
}));
// S40: the saved token stays with the hub it was saved for. An address that is no hub
// address is never connected to, so it may be saved (the hub is off then).
const hubTokenMoved = (url, typed) => Boolean(Hub.wsUrl(url)) && KeyHome.mustAsk({ saved: Hub.wsUrl(hubCfg.url), next: Hub.wsUrl(url), hasSaved: loadKeys().hub, known: keyVault.known(), typed });
// form: { url, token? } (no token: the saved one). The room list, for the picker.
ipc.handle('hub:rooms', async (_e, form) => {
  await readKeys();
  const url = String(form?.url || hubCfg.url);
  if (hubTokenMoved(url, Boolean(form?.token))) return { ok: false, code: 'token', message: askAgain('token') };
  return Hub.listRooms({ url, token: form?.token ? String(form.token).trim() : loadKeys().hub });
});
// form: { enabled, url, token? ('' clears it, undefined keeps it), me, handoffs, rooms }
// One settings transition (S27a, FND-004): the old hub is flushed and stopped while
// hubCfg is still its own, then the new settings go in and the new hub starts from its own
// position (hublink.js keeps the seq per hub address).
ipc.handle('hub:save', oneSave(async (_e, form) => {
  const enabled = Boolean(form?.enabled);
  if (enabled && !Hub.wsUrl(String(form?.url || '').trim())) return { ok: false, message: 'That is not a hub address (for example http://192.168.1.71:3300).' };
  await readKeys();
  if (hubTokenMoved(String(form?.url || ''), form?.token !== undefined)) return { ok: false, message: askAgain('token') };
  if (form?.token !== undefined) {
    try {
      await KeyHome.saveBoth({
        settings: () => hubStore.save(normalizeHubCfg({ ...form, seqs: hubCfg.seqs })),
        secret: () => saveKey('hub', String(form.token).trim()),
        undo: saveHubCfg,
      });
    } catch (error) { return { ok: false, message: error.message }; }
  }
  hubLink.stop(); // no wait from here on: the old hub must not start again in between
  const next = normalizeHubCfg({ ...form, seqs: hubCfg.seqs });
  // Another hub numbers its messages differently: the list and a pending snapshot from
  // the old one mean nothing there.
  if (next.url !== hubCfg.url) { away = AwayList.create(); awayAtOffer = null; saveAway(); }
  hubCfg = next;
  for (const room of Object.keys(hubCfg.rooms)) if (hubCfg.rooms[room].mute) hubLink.gate().mute(room);
  pruneAway();
  saveHubCfg();
  startHub();
  refreshTray();
  return { ok: true };
}));

// S42: delete the saved token and disconnect. The other settings stay as they are.
ipc.handle('hub:forget', oneSave(async () => {
  try {
    await saveKey('hub', '');
  } catch (error) {
    return { ok: false, message: error.message };
  }
  startHub(); // no token: it stops, and an answer waiting for a yes goes
  return { ok: true };
}));

ipc.on('npc:hub-done', () => pumpHub());

// ---- quiet mode (S27) ----
// For a windowed call or a focus block: Ai-01 sits, starts nothing by itself, makes no
// sound, and hub notices go to the away list. Reminders and the user's own turns still
// work. Kept in quiet.json so a restart in the middle of a call stays quiet.
let quietStore = null;
let quiet = Quiet.create();
let quietTimer = null;
const quietOn = () => quiet.state().on;

function loadQuiet() {
  quietStore = jsonStore(path.join(app.getPath('userData'), 'quiet.json'), { on: false, until: null });
  quiet = Quiet.create({ saved: quietStore.load() });
  if (quietOn()) console.log('[quiet] still on from before the restart');
  armQuietTimer();
}

function armQuietTimer() {
  clearTimeout(quietTimer);
  quietTimer = null;
  const at = quiet.nextAt();
  if (at !== null) quietTimer = setTimeout(checkQuiet, Math.max(1000, at - Date.now())); // at most 24 h: fits a timer
}

function checkQuiet() {
  if (quiet.check()) quietChanged('timer');
  else if (quietOn()) armQuietTimer();
}

// choice: one of Quiet.CHOICES to start (or change the length), false to stop.
function setQuiet(choice) {
  if (choice === false) {
    if (quiet.stop()) quietChanged('woken');
    return;
  }
  if (!quiet.start(choice)) return;
  hubLink.gate().clear(); // what the gate held is in the away list already: not told later
  if (hubTimer) { clearTimeout(hubTimer); hubTimer = null; }
  quietChanged(null);
}

function quietChanged(why) {
  quietStore?.save(quiet.data());
  armQuietTimer();
  const s = quiet.state();
  console.log(`[quiet] ${s.on ? `on, ${s.until === null ? 'until woken' : `until ${new Date(s.until).toISOString().slice(11, 16)}Z`}` : `off (${why})`}`);
  const text = s.on ? Quiet.started(s) : Quiet.ended(why, away.total(), away.more()); // what the tray shows now (FND-013)
  send('quiet', { on: s.on, until: s.until, text });
  refreshTray();
}

function quietMenu() {
  const s = quiet.state();
  return {
    label: Quiet.label(s),
    submenu: [
      { label: 'For 30 minutes', click: () => setQuiet(30) },
      { label: 'For 1 hour', click: () => setQuiet(60) },
      { label: 'Until I wake you', click: () => setQuiet(null) },
      { type: 'separator' },
      { label: 'Wake up', enabled: s.on, click: () => setQuiet(false) },
    ],
  };
}

// ---- presence: pause when nobody's there (S08) ----
// Locked, asleep or idle 20 minutes: away, and the overlay stops thinking; idle 10
// minutes: slow. Idle time counts only keyboard and mouse, so a long video looks idle.
const presence = Presence.create();

function applyPresence(change) {
  checkQuiet(); // S27: also on the 30-second poll, unlock and resume: a sleeping machine delays the timer
  if (!change) return;
  console.warn(`[presence] ${new Date().toISOString().slice(11, 19)} ${change.state} (${change.reason}, away ${change.awaySeconds}s${change.back ? ', back' : ''})`);
  send('presence', change);
  reportState();
  const wasAway = lastPresence === 'away';
  lastPresence = change.state;
  if (change.state === 'away') return;
  if (wasAway) wakeOverlayInputSoon(); // a lock or sleep leaves the overlay deaf to clicks on Windows
  const liveDue = hubLink.gate().held() > 0;
  pumpHub(); // what waited while the user was away
  if (wasAway) { returnedAt = Date.now(); tellReturn(liveDue); } // S25: and one line about what was caught up on
}

// true when the session is locked; Windows and macOS report it, elsewhere only "locked" is trusted.
function screenLocked() {
  const state = powerMonitor.getSystemIdleState(1);
  if (state === 'locked') return true;
  return MAC || process.platform === 'win32' ? false : undefined;
}

function watchPresence() {
  powerMonitor.on('lock-screen', () => applyPresence(presence.lock()));
  powerMonitor.on('unlock-screen', () => applyPresence(presence.unlock())); // leaving away wakes the overlay's input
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
  await loadSecrets();
  loadBrainCfg();
  loadScreensCfg(); // S30: See the screen, on or off
  loadHubCfg(); // S22: without it the hub check always said "Off"
  hubState = { state: 'stopped', code: 'cli' }; // not connected here: doctor.js says so plainly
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

  app.whenReady().then(loadSecrets).then(() => {
    // The only web content is our own local pages; the one permission they may
    // use is the camera, and only while "See (camera)" is ticked, or once for /look.
    session.defaultSession.setPermissionRequestHandler((_wc, permission, allow) => allow(permission === 'media' && mediaAllowed(true)));
    session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media' && mediaAllowed(false));

    if (MAC) app.dock.hide(); // a menu-bar app: no Dock icon
    if (process.platform === 'win32') app.setAppUserModelId('com.helloai.desktopnpc'); // reminder notifications need it (the build's appId)
    const firstRun = !fs.existsSync(brainFile());
    loadBrainCfg();
    brain.setLocale(app.getSystemLocale()); // the clock in each event's note
    loadVoiceCfg();
    loadListenCfg();
    loadMemory();
    loadScreensCfg();
    loadHubCfg();
    loadDesk();
    loadContacts();
    loadMail();
    loadQuiet();
    warmUpBrains();
    createOverlay();
    watchPresence();
    tray = new Tray(trayIcon());
    tray.setToolTip('Ai-01');
    if (!MAC) tray.on('click', toggle); // on the Mac a click opens the menu instead
    refreshTray();
    refreshOllamaModels();

    const failed = registerHotkeys([[HOTKEY_SUMMON, toggle], [HOTKEY_TALK, talk], [HOTKEY_LISTEN, listenHotkey]]);
    if (failed.length) console.warn('Could not register hotkeys (in use by another app):', failed.join(', '));

    screen.on('display-metrics-changed', fitOverlayToDisplay);
    screen.on('display-added', displaysChanged);
    screen.on('display-removed', displaysChanged);
    updateWindowWatch();
    overlay.webContents.once('did-finish-load', () => {
      pushPrefs();
      // S27: still quiet from before the restart: seated before it walks in, and says so once
      if (quietOn()) send('quiet', { ...quiet.state(), text: Quiet.started(quiet.state()), startup: true });
      summon();
      loadReminders(); // after the overlay is up: overdue ones are delivered now
      startHub();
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

  app.on('will-quit', () => { globalShortcut.unregisterAll(); stopListening(); hubLink.stop(); windowWatch.stop(); reminders?.stop(); if (kokoro) kokoro.stop(); });
  app.on('window-all-closed', () => { /* keep running in the tray */ });
}
