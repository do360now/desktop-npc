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
    lang: $('lang').value,
    voiceURI: $('voice').value,
    rate: Number($('rate').value),
    pitch: Number($('pitch').value),
    volume: Number($('volume').value) / 100,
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
}

function show(cfg) {
  const c = NpcVoices.normalize(cfg);
  fillLanguages(c.lang);
  fillVoices(c.voiceURI);
  $('rate').value = c.rate;
  $('pitch').value = c.pitch;
  $('volume').value = Math.round(c.volume * 100);
  showNumbers();
}

function preview() {
  const c = form();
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
    show(await api.voiceSave(cfg));
    status(message);
  } catch (error) {
    status(`Couldn't save: ${error.message}`, true);
  }
}

$('lang').addEventListener('change', () => { fillVoices(''); status(''); });
$('voice').addEventListener('change', () => status(''));
for (const id of ['rate', 'pitch', 'volume']) $(id).addEventListener('input', showNumbers);
$('preview').addEventListener('click', preview);
$('save').addEventListener('click', () => save(form(), 'Saved. Ai-01 speaks this way from its next sentence.'));
$('reset').addEventListener('click', () => save(defaults, 'Back to the defaults, and saved.'));

(async () => {
  const [got] = await Promise.all([api.voiceGet(), voicesReady()]);
  systemLang = got.systemLang || systemLang;
  defaults = got.defaults || defaults;
  show(got.cfg);
  synth.addEventListener('voiceschanged', () => show(form())); // a language pack installed meanwhile
})();
