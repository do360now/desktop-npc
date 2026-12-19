// Voice settings window (S12): language, voice, speed, pitch and volume, with a preview.
// It lists speechSynthesis.getVoices() itself; main.js stores the choice in voice.json.
const $ = (id) => document.getElementById(id);
const api = window.npc;
const synth = window.speechSynthesis;
let systemLang = navigator.language;
let defaults = NpcVoices.DEFAULTS;

function status(text, bad = false) {
  $('status').textContent = text;
  $('status').classList.toggle('bad', bad);
}

// getVoices() can be empty until voiceschanged fires; wait for it (at most 2 s).
function voicesReady() {
  return new Promise((resolve) => {
    if (synth.getVoices().length) return resolve();
    const timeout = setTimeout(resolve, 2000);
    synth.addEventListener('voiceschanged', () => { clearTimeout(timeout); resolve(); }, { once: true });
  });
}

function form() {
  return NpcVoices.normalize({
    engine: $('engine').value,
    kokoroVoice: $('kvoice').value,
    api: { baseUrl: $('apiUrl').value, model: $('apiModel').value, voice: $('apiVoice').value },
    lang: $('lang').value,
    listenLang: $('listenLang').value,
    voiceURI: $('voice').value,
    rate: Number($('rate').value),
    pitch: Number($('pitch').value),
    volume: Number($('volume').value) / 100,
    robot: Number($('robot').value) / 100,
    sfxVolume: Number($('sfxVolume').value) / 100,
  });
}

const sysName = () => NpcVoices.languageName(systemLang);

function fillLanguages(selected) {
  const langs = NpcVoices.languagesOf(synth.getVoices());
  $('lang').replaceChildren(new Option(`Automatic: ${sysName()}, the system language`, ''));
  for (const l of langs) $('lang').add(new Option(l.name, l.tag));
  // a saved language with no voice installed any more stays visible, so saving doesn't drop it
  if (selected && !langs.some((l) => l.tag === selected)) $('lang').add(new Option(`${NpcVoices.languageName(selected)} (no voice installed)`, selected));
  $('lang').value = selected || '';
}

// Listening language (S15): Automatic follows the voice language; then the recognisers
// installed on this PC, then the voice languages (marked when nothing recognises them).
let recognizers = []; // culture names, e.g. 'en-US'; empty on the Mac (no list there)
const recognized = (tag) => recognizers.some((r) => r.toLowerCase() === tag.toLowerCase() || r.split('-')[0].toLowerCase() === tag.split('-')[0].toLowerCase());

function fillListen(selected) {
  const auto = $('lang').value || systemLang;
  $('listenLang').replaceChildren(new Option(`Same as the language above: ${NpcVoices.languageName(auto)}`, ''));
  const seen = new Set();
  const add = (tag, mark) => {
    if (!tag || seen.has(tag.toLowerCase())) return;
    seen.add(tag.toLowerCase());
    $('listenLang').add(new Option(`${NpcVoices.languageName(tag)}${mark ? ` ${mark}` : ''}`, tag));
  };
  for (const r of recognizers) add(r, '');
  const unmark = recognizers.length ? '(no recogniser installed)' : '';
  for (const l of NpcVoices.languagesOf(synth.getVoices())) add(l.tag, recognized(l.tag) ? '' : unmark);
  if (selected) add(selected, recognized(selected) ? '' : unmark);
  $('listenLang').value = selected || '';
  showListenNote();
}

function showListenNote() {
  const tag = $('listenLang').value || $('lang').value || systemLang;
  const missing = recognizers.length > 0 && !recognized(tag);
  $('listenNote').hidden = !missing;
  if (missing) $('listenNote').textContent = `Windows can't recognise ${NpcVoices.languageName(tag)} yet, so Ai-01 would listen in ${NpcVoices.languageName(recognizers[0])}. Add it under Settings > Time & language > Speech.`;
}

// Voices for the chosen language (or the system's when Automatic); "Automatic" names its pick.
function fillVoices(selectedURI) {
  const lang = $('lang').value;
  const want = lang || systemLang;
  const all = synth.getVoices();
  const base = (t) => String(t || '').toLowerCase().split(/[-_]/)[0];
  let list = all.filter((v) => base(v.lang) === base(want));
  if (!list.length) list = all;
  const auto = NpcVoices.pickVoice(all, { lang }, systemLang);
  $('voice').replaceChildren(new Option(auto ? `Automatic (${shortName(auto)})` : 'Automatic', ''));
  for (const v of list) $('voice').add(new Option(`${shortName(v)} - ${NpcVoices.languageName(v.lang)}${v.default ? ' (system default)' : ''}`, v.voiceURI));
  const has = list.some((v) => v.voiceURI === selectedURI);
  if (selectedURI && !has) {
    const other = all.find((v) => v.voiceURI === selectedURI);
    if (other) $('voice').add(new Option(`${shortName(other)} - ${NpcVoices.languageName(other.lang)}`, other.voiceURI));
  }
  $('voice').value = selectedURI && [...$('voice').options].some((o) => o.value === selectedURI) ? selectedURI : '';
}

// "Microsoft David - English (United States)" -> "Microsoft David"
const shortName = (v) => v.name.replace(/\s+-\s+.*$/, '');

function showNumbers() {
  $('rateOut').textContent = `${Number($('rate').value).toFixed(2)}x`;
  $('pitchOut').textContent = Number($('pitch').value).toFixed(2);
  $('volumeOut').textContent = `${$('volume').value}%`;
  $('robotOut').textContent = `${$('robot').value}%`;
  $('sfxVolumeOut').textContent = `${$('sfxVolume').value}%`;
}

function show(cfg) {
  const c = NpcVoices.normalize(cfg);
  fillLanguages(c.lang);
  fillListen(c.listenLang);
  fillVoices(c.voiceURI);
  $('rate').value = c.rate;
  $('pitch').value = c.pitch;
  $('volume').value = Math.round(c.volume * 100);
  $('robot').value = Math.round(c.robot * 100);
  $('sfxVolume').value = Math.round(c.sfxVolume * 100);
  $('engine').value = c.engine;
  $('kvoice').value = c.kokoroVoice;
  $('apiUrl').value = c.api.baseUrl;
  $('apiModel').value = c.api.model;
  $('apiVoice').value = c.api.voice;
  showNumbers();
  showEngine();
}

// ---------- engines (S13) ----------
const ENGINE_LINES = {
  system: 'The voices Windows (or macOS) has installed. Nothing leaves this computer.',
  kokoro: 'A natural neural voice that runs on this computer. Downloaded once (with your OK); after that nothing you hear is sent anywhere. English only.',
  'speech-api': 'Any OpenAI-compatible speech service: a cloud one, with its key, or a server on your own computer. Every sentence Ai-01 says is sent there.',
};
let engineStatus = { kokoro: { installed: false, downloading: false, totalMB: 340 }, apiKey: false, lastError: '' };

function showEngine() {
  const e = $('engine').value;
  $('engineLine').textContent = ENGINE_LINES[e];
  $('kokoroBox').hidden = e !== 'kokoro';
  $('apiBox').hidden = e !== 'speech-api';
  $('pitchHint').textContent = e === 'system' ? '' : '(system voices only, for now)';
  $('pitch').disabled = e !== 'system';
  // S14: the robot effect is Web Audio; browser speech never passes through it
  $('robot').disabled = e === 'system';
  $('robotHint').textContent = e === 'system' ? '(Kokoro and speech-service voices only)' : '';
  $('robotLine').textContent = e === 'system'
    ? "System voices play straight to the speakers, so Ai-01 can't add its robot sound to them. Choose Kokoro or a speech service to use it."
    : '0% is the plain voice. A little gives a warm robot; a lot sounds like an old radio.';
  $('voiceHint').textContent = e === 'system' ? '' : '(system voice: used if the engine above fails)';
  const k = engineStatus.kokoro;
  $('kStatus').textContent = k.downloading ? `Downloading... ${Math.round(k.done / 1e6)} of ${k.totalMB} MB`
    : k.installed ? 'Downloaded. Ready.'
      : `Not downloaded yet (about ${k.totalMB} MB).${k.lastError ? ` ${k.lastError}` : ''}`;
  $('kProgress').hidden = !k.downloading;
  $('kBar').value = k.total ? k.done / k.total : 0;
  $('kInstalled').hidden = !k.installed || k.downloading;
  if (e !== 'kokoro' || k.installed || k.downloading) $('kAsk').hidden = true;
  $('keyHint').textContent = engineStatus.apiKey ? '(one is saved; type a new one to replace it)' : '(none saved; leave empty for a local server)';
  $('keyForget').hidden = !engineStatus.apiKey;
  $('lastError').textContent = engineStatus.lastError ? `Last voice problem: ${engineStatus.lastError}` : '';
}

function askDownload() {
  const k = engineStatus.kokoro;
  if (k.installed || k.downloading) return;
  $('kAskText').textContent = `Download the Kokoro voice, about ${k.totalMB} MB? It's saved on this computer, from Hugging Face and GitHub, and checked before use.`;
  $('kAsk').hidden = false;
}

async function refreshStatus() {
  engineStatus = await api.voiceStatus();
  showEngine();
}

async function install() {
  $('kAsk').hidden = true;
  engineStatus.kokoro.downloading = true;
  showEngine();
  const r = await api.voiceInstall();
  await refreshStatus();
  status(r.ok ? 'Kokoro is ready. Press Preview to hear it, then Save.' : `Download didn't finish: ${r.error}`, !r.ok);
}

// Kokoro / speech-service preview: synthesize with the unsaved form, play it here.
let previewCtx = null;
let previewSource = null;
let previewChain = null; // the same robot chain the overlay uses (src/core/audiofx.js)
async function previewRemote(c, isTest) {
  if (c.engine === 'kokoro' && !engineStatus.kokoro.installed) { askDownload(); return status('Download the voice first.', true); }
  status(isTest ? 'Testing...' : 'Making the preview...');
  const cfg = { ...c, apiKey: $('apiKey').value.trim() || undefined };
  const sample = NpcVoices.sampleFor('en');
  const t = performance.now();
  const r = await api.voiceSynth(sample, `preview-${Date.now()}`, cfg);
  await refreshStatus();
  if (!r.ok) return status(`${isTest ? 'Test failed' : "Couldn't make the preview"}: ${r.error}`, true);
  previewCtx = previewCtx || new AudioContext();
  let buffer;
  if (r.audio.pcm) {
    buffer = previewCtx.createBuffer(1, r.audio.pcm.length, r.audio.sampleRate);
    buffer.copyToChannel(r.audio.pcm, 0);
  } else {
    const b = r.audio.bytes;
    try {
      buffer = await previewCtx.decodeAudioData(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    } catch {
      return status('The service answered, but not with audio Ai-01 can play.', true);
    }
  }
  if (previewSource) try { previewSource.stop(); } catch { /* ended */ }
  previewSource = previewCtx.createBufferSource();
  previewSource.buffer = buffer;
  previewChain = previewChain || NpcAudioFx.createVoiceChain(previewCtx, previewCtx.destination);
  previewChain.setRobot(c.robot);
  previewChain.setVolume(c.volume);
  previewSource.connect(previewChain.input);
  previewSource.start();
  status(`${isTest ? 'It works. ' : ''}Made in ${Math.round(performance.now() - t)} ms, ${buffer.duration.toFixed(1)} s of speech.`);
}

function preview() {
  const c = form();
  if (c.engine !== 'system') return previewRemote(c, false);
  const voice = NpcVoices.pickVoice(synth.getVoices(), c, systemLang);
  synth.cancel();
  const u = new SpeechSynthesisUtterance(NpcVoices.sampleFor(voice ? voice.lang : c.lang || systemLang));
  if (voice) u.voice = voice;
  u.rate = c.rate;
  u.pitch = c.pitch;
  u.volume = c.volume;
  u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled') status(`Couldn't play the preview (${e.error}).`, true); };
  synth.speak(u);
  status(voice ? `Playing ${shortName(voice)}...` : 'No voice is installed.', !voice);
}

async function save(cfg, message) {
  try {
    const key = $('apiKey').value.trim();
    const saved = await api.voiceSave(key ? { ...cfg, apiKey: key } : cfg);
    if (saved.refused) return status(saved.refused, true);
    show(saved);
    $('apiKey').value = '';
    await refreshStatus();
    status(message);
  } catch (error) {
    status(`Couldn't save: ${error.message}`, true);
  }
}

$('lang').addEventListener('change', () => { fillVoices(''); fillListen($('listenLang').value); status(''); });
$('listenLang').addEventListener('change', () => { showListenNote(); status(''); });
$('voice').addEventListener('change', () => status(''));
$('engine').addEventListener('change', () => { status(''); showEngine(); if ($('engine').value === 'kokoro') askDownload(); });
$('kYes').addEventListener('click', install);
$('kNo').addEventListener('click', () => { $('kAsk').hidden = true; status('Kokoro needs the download. Until then Ai-01 uses the system voice.'); });
$('kStop').addEventListener('click', () => api.voiceInstallCancel());
$('kRemove').addEventListener('click', async () => { engineStatus = await api.voiceRemove(); showEngine(); status('Voice files deleted.'); });
$('apiTest').addEventListener('click', () => previewRemote({ ...form(), engine: 'speech-api' }, true));
// Only the key goes: what is typed and not yet saved stays as typed.
$('keyForget').addEventListener('click', async () => {
  const saved = await api.voiceSave({ ...(await api.voiceGet()).cfg, apiKey: '' });
  await refreshStatus();
  if (saved.refused) return status(saved.refused, true);
  status('Saved key removed.');
});
api.on('voice-progress', (k) => { engineStatus.kokoro = k; showEngine(); });
api.on('voice-status', (st) => { engineStatus = st; showEngine(); });
for (const id of ['rate', 'pitch', 'volume', 'robot', 'sfxVolume']) $(id).addEventListener('input', showNumbers);
$('robot').addEventListener('input', () => { if (previewChain) previewChain.setRobot(Number($('robot').value) / 100); });
$('sfxTry').addEventListener('click', async () => {
  previewCtx = previewCtx || new AudioContext();
  if (previewCtx.state === 'suspended') await previewCtx.resume();
  const vol = Number($('sfxVolume').value) / 100;
  let t = 0;
  for (const name of ['arrive', 'wave', 'jump', 'blip', 'offline', 'listen']) {
    setTimeout(() => NpcAudioFx.playEffect(previewCtx, previewCtx.destination, name, vol), t * 1000);
    t += NpcAudioFx.effectLength(name) + 0.35;
  }
  status('Arriving, waving, jumping, a reply, the brain going offline, listening (push to talk).');
});
$('preview').addEventListener('click', preview);
$('save').addEventListener('click', () => save(form(), 'Saved. Ai-01 speaks this way from its next sentence.'));
$('reset').addEventListener('click', () => save(defaults, 'Back to the defaults, and saved.'));

(async () => {
  for (const [id, name] of NpcVoices.KOKORO_VOICES) $('kvoice').add(new Option(`${name} (${id.startsWith('am_') ? 'male' : 'female'})`, id));
  const [got] = await Promise.all([api.voiceGet(), voicesReady(), refreshStatus()]);
  systemLang = got.systemLang || systemLang;
  defaults = got.defaults || defaults;
  show(got.cfg);
  api.voiceRecognizers().then((list) => { recognizers = list || []; fillListen($('listenLang').value); }).catch(() => {});
  synth.addEventListener('voiceschanged', () => show(form())); // a language pack installed meanwhile
})();
