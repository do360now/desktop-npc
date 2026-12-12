// Voice settings: the saved choice, the automatic voice pick, language names and
// preview sentences. Pure logic, no Electron: main.js stores the settings, the overlay
// and the Voice window pick a voice from speechSynthesis.getVoices() with pickVoice().
// Loads with require() and with a <script> tag.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcVoices = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // voiceURI '' = pick automatically; lang '' = the system language.
  // engine (S13): 'system' (installed voices), 'kokoro' (local neural voice, downloaded on
  // first use) or 'speech-api' (an OpenAI-compatible /v1/audio/speech endpoint).
  // robot (S14): the robot character 0..1 on Kokoro and speech-API voices (Web Audio);
  // sfx: sound effects on (tray, off by default); sfxVolume: their own volume 0..1.
  // listenLang (S15): the language the microphone recognises; '' = the voice's language.
  const DEFAULTS = Object.freeze({
    voiceURI: '', lang: '', listenLang: '', rate: 1.0, pitch: 1.0, volume: 1.0, robot: 0.3, sfx: false, sfxVolume: 0.5,
    engine: 'system', kokoroVoice: 'am_michael', api: Object.freeze({ baseUrl: '', model: '', voice: '' }),
  });
  const ENGINES = Object.freeze(['system', 'kokoro', 'speech-api']);
  // Kokoro-82M's American English voices that Ai-01 offers (Kokoro reads English only here).
  const KOKORO_VOICES = Object.freeze([
    ['am_michael', 'Michael'], ['am_adam', 'Adam'], ['am_echo', 'Echo'], ['am_eric', 'Eric'],
    ['am_fenrir', 'Fenrir'], ['am_liam', 'Liam'], ['am_onyx', 'Onyx'], ['am_puck', 'Puck'],
    ['af_heart', 'Heart'], ['af_bella', 'Bella'], ['af_nicole', 'Nicole'], ['af_sarah', 'Sarah'], ['af_sky', 'Sky'],
  ]);
  const RANGES = Object.freeze({ rate: [0.7, 1.4], pitch: [0.6, 1.4], volume: [0, 1], robot: [0, 1], sfxVolume: [0, 1] });

  // The voice Ai-01 prefers among English ones when nothing is saved: cmc chose Microsoft
  // Mark at pitch 1.0 and speed 1.0 after hearing David, Mark and Zira (S12, 2026-12-12).
  const FAVOURITE = /\bmark\b/i;
  // Today's English fallback when no voice matches the language: male-sounding names first.
  const ENGLISH_MALE = /david|mark|guy|daniel|alex|fred/i;

  const clamp = (n, [lo, hi], fallback) => {
    const v = Number(n);
    return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
  };

  // Whatever was saved or sent from the form, made safe: known fields, numbers in range.
  const TAG = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/; // a language tag; also keeps it safe in scripts
  const tagOrEmpty = (t) => (typeof t === 'string' && TAG.test(t) ? t : '');

  function normalize(cfg) {
    const c = cfg && typeof cfg === 'object' ? cfg : {};
    const a = c.api && typeof c.api === 'object' ? c.api : {};
    return {
      voiceURI: typeof c.voiceURI === 'string' ? c.voiceURI.slice(0, 300) : '',
      lang: tagOrEmpty(c.lang),
      listenLang: tagOrEmpty(c.listenLang),
      rate: clamp(c.rate, RANGES.rate, DEFAULTS.rate),
      pitch: clamp(c.pitch, RANGES.pitch, DEFAULTS.pitch),
      volume: clamp(c.volume, RANGES.volume, DEFAULTS.volume),
      robot: clamp(c.robot, RANGES.robot, DEFAULTS.robot),
      sfx: c.sfx === true,
      sfxVolume: clamp(c.sfxVolume, RANGES.sfxVolume, DEFAULTS.sfxVolume),
      engine: ENGINES.includes(c.engine) ? c.engine : DEFAULTS.engine,
      kokoroVoice: KOKORO_VOICES.some(([id]) => id === c.kokoroVoice) ? c.kokoroVoice : DEFAULTS.kokoroVoice,
      api: {
        baseUrl: typeof a.baseUrl === 'string' && /^https?:\/\/\S+$/i.test(a.baseUrl.trim()) ? a.baseUrl.trim().replace(/\/+$/, '').slice(0, 300) : '',
        model: typeof a.model === 'string' ? a.model.trim().slice(0, 100) : '',
        voice: typeof a.voice === 'string' ? a.voice.trim().slice(0, 100) : '',
      },
    };
  }

  // 'pt-BR' -> 'pt'; voices report 'en-US' or sometimes 'en_US'.
  const base = (tag) => String(tag || '').toLowerCase().replace('_', '-').split('-')[0];
  const sameTag = (a, b) => String(a || '').toLowerCase().replace('_', '-') === String(b || '').toLowerCase().replace('_', '-');
  const isEnglish = (tag) => !tag || base(tag) === 'en';

  // voices: SpeechSynthesisVoice-like { voiceURI, name, lang, default };
  // systemLang: the system language ('en-US'), used when cfg.lang is empty.
  // Returns a voice or null.
  function pickVoice(voices, cfg, systemLang) {
    const list = Array.isArray(voices) ? voices : [];
    if (!list.length) return null;
    const c = normalize(cfg);
    if (c.voiceURI) {
      const saved = list.find((v) => v.voiceURI === c.voiceURI);
      if (saved) return saved; // a saved voice that's gone falls through to the automatic pick
    }
    const want = c.lang || systemLang || 'en';
    const matching = list.filter((v) => base(v.lang) === base(want));
    if (matching.length) {
      return (isEnglish(want) && matching.find((v) => FAVOURITE.test(v.name)))
        || matching.find((v) => v.default)
        || matching.find((v) => sameTag(v.lang, want))
        || matching[0];
    }
    const english = list.filter((v) => isEnglish(v.lang));
    return english.find((v) => FAVOURITE.test(v.name)) || english.find((v) => ENGLISH_MALE.test(v.name))
      || english[0] || list.find((v) => v.default) || list[0];
  }

  // 'es-ES' -> 'Spanish (Spain)'; 'es' -> 'Spanish'. The tag itself if Intl can't name it.
  function languageName(tag) {
    if (!tag) return '';
    try {
      return new Intl.DisplayNames(['en'], { type: 'language', languageDisplay: 'standard' }).of(String(tag).replace('_', '-')) || tag;
    } catch {
      return tag;
    }
  }

  // The languages the voices speak, for the picker: [{ tag, name }] sorted by name.
  function languagesOf(voices) {
    const seen = new Map();
    for (const v of Array.isArray(voices) ? voices : []) {
      const tag = String(v.lang || '').replace('_', '-');
      if (tag && !seen.has(tag.toLowerCase())) seen.set(tag.toLowerCase(), { tag, name: languageName(tag) });
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  // The line for the model when Ai-01 should speak something other than English; '' for English.
  function languageLine(tag) {
    if (isEnglish(tag)) return '';
    return `Speak to the user in ${languageName(base(tag))}.`;
  }

  const SAMPLES = {
    en: "Hello! I'm Ai-01. This is how I sound.",
    es: '¡Hola! Soy Ai-01. Así es como sueno.',
    de: 'Hallo! Ich bin Ai-01. So klinge ich.',
    fr: 'Bonjour ! Je suis Ai-01. Voici ma voix.',
    pt: 'Olá! Eu sou o Ai-01. É assim que eu falo.',
    nl: 'Hallo! Ik ben Ai-01. Zo klink ik.',
  };
  const sampleFor = (tag) => SAMPLES[base(tag)] || SAMPLES.en;

  // The language the microphone listens in (S15): the override, else the voice's
  // language, else the system's. Always a safe tag ('en-US' when nothing else is).
  function listenLanguage(cfg, systemLang) {
    const c = normalize(cfg);
    return c.listenLang || c.lang || tagOrEmpty(String(systemLang || '').replace('_', '-')) || 'en-US';
  }

  return { DEFAULTS, ENGINES, KOKORO_VOICES, RANGES, normalize, pickVoice, languageName, languagesOf, languageLine, isEnglish, sampleFor, SAMPLES, listenLanguage };
});
