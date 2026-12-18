// The setup check ("doctor"): what works, what doesn't, and how to fix it.
// Runs in the main process, or in plain Node for the tests: everything that
// needs Electron or the operating system comes in through ctx, and a check
// whose probe is missing reports 'skip'.
//
// ctx: {
//   rt,                 runtime from main.js runtime(): { id, kind, baseUrl, model, vision, apiKey }
//   brain,              src/brain.js (or a stand-in)
//   label,              the provider's display name
//   needsKey,           does the provider need an API key?
//   chatgpt,            signed in on the ChatGPT plan (S34): { signedIn, plan }; undefined on an API key
//   claudeLogin(),      async → which login the Anthropic SDK finds without a saved key, or ''
//   camera,             is "See (camera)" on?
//   platform,           process.platform
//   voiceCount(),       async → number of speech voices, or null
//   speechProbe(lang),  async → 'ok' | 'nomicrophone' | 'norecognizer' | 'unavailable' | 'error',
//                       or { code, language } where language: is there a recogniser for lang?
//                       (true | false | undefined when it can't tell) (S15)
//   listen,             { mode: 'Push to talk', lang: 'en-US', langName: 'English (United States)' } (S15)
//   screen,             See the screen (S30): { on, available }
//   mediaAccess(type),  → 'granted' | 'denied' | 'restricted' | 'not-determined' | 'unknown'
//   hotkeys,            { all: [...], failed: [...] } or null when they can't be checked
//   replyTimeoutMs,     limit for the test reply (default 30 s)
//   hub,                { enabled, configured, state, code, rooms } (S21); never the token
// }
// A result: { id, label, status: 'ok' | 'warn' | 'fail' | 'skip', detail, fix }

const DEFAULT_MODEL = 'qwen3:8b';
const trimUrl = (url) => String(url || '').replace(/\/+$/, '');
// An address may carry a password (http://user:pass@host); never show that part.
const showUrl = (url) => trimUrl(url).replace(/\/\/[^/@]*@/, '//');

const result = (id, label, status, detail, fix = '') => ({ id, label, status, detail, fix });

async function getJson(url, headers, ms) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(ms) });
  return { status: res.status, ok: res.ok, json: res.ok ? await res.json().catch(() => null) : null };
}

// ---- the brain ----

// Can we reach the brain at all? Also returns the models it lists, for the next check.
async function checkReachable(ctx) {
  const { rt } = ctx;
  const label = 'Brain reachable';
  if (rt.kind === 'claude') return { r: result('reachable', label, 'skip', 'Anthropic Claude is checked by the test reply.'), models: null };
  if (rt.kind === 'chatgpt') {
    if (!ctx.chatgpt?.signedIn || !ctx.chatgpt.plan) return { r: result('reachable', label, 'skip', 'Checked once you are signed in to ChatGPT.'), models: null };
    const models = await ctx.brain.listModels(rt);
    return models.length
      ? { r: result('reachable', label, 'ok', `OpenAI answers on your ChatGPT plan (${models.length} model${models.length === 1 ? '' : 's'}).`), models }
      : { r: result('reachable', label, 'warn', "OpenAI didn't list the models of your ChatGPT plan.", 'The test reply below shows whether it can still answer.'), models: null };
  }
  const url = showUrl(rt.baseUrl);
  try {
    if (rt.kind === 'ollama') {
      const got = await getJson(`${trimUrl(rt.baseUrl)}/api/tags`, {}, 4000);
      if (!got.ok) return { r: result('reachable', label, 'fail', `Ollama at ${url} answered with an error (${got.status}).`, 'Restart Ollama, then check again.'), models: null };
      const models = (got.json?.models || []).map((m) => m.name);
      return { r: result('reachable', label, 'ok', `Ollama answers at ${url} (${models.length} model${models.length === 1 ? '' : 's'} installed).`), models };
    }
    const got = await getJson(`${trimUrl(rt.baseUrl)}/models`, rt.apiKey ? { Authorization: `Bearer ${rt.apiKey}` } : {}, 8000);
    if (got.status === 401 || got.status === 403) {
      return { r: result('reachable', label, 'fail', `${ctx.label} answers at ${url} but doesn't accept the API key.`, `Open Brain settings and paste a valid ${ctx.label} key.`), models: null };
    }
    if (!got.ok) return { r: result('reachable', label, 'warn', `${ctx.label} answers at ${url} but can't list its models (${got.status}).`, 'The test reply below shows whether it can still answer.'), models: null };
    const models = (got.json?.data || []).map((m) => String(m.id).replace(/^models\//, ''));
    return { r: result('reachable', label, 'ok', `${ctx.label} answers at ${url}.`), models };
  } catch (error) {
    const slow = error?.name === 'TimeoutError';
    const what = rt.kind === 'ollama' ? 'Ollama' : ctx.label;
    const fix = rt.kind === 'ollama'
      ? 'Start Ollama (or install it from https://ollama.com), then check again.'
      : rt.id === 'local'
        ? `Start your model server, or correct the address in Brain settings.`
        : `Check your internet connection, or the address in Brain settings.`;
    return { r: result('reachable', label, 'fail', `${slow ? `${what} at ${url} didn't answer in time.` : `Can't reach ${what} at ${url}.`}`, fix), models: null };
  }
}

async function checkModel(ctx, reachable) {
  const { rt } = ctx;
  const label = 'Model installed';
  if (rt.kind === 'claude') return { r: result('model', label, 'ok', `${rt.model} (set by Ai-01).`), capabilities: null };
  if (!rt.model) return { r: result('model', label, 'fail', 'No model is chosen.', 'Open Brain settings and pick a model.'), capabilities: null };
  if (reachable.r.status === 'fail') return { r: result('model', label, 'skip', `Can't check ${rt.model} until the brain answers.`), capabilities: null };
  if (rt.kind === 'ollama') {
    try {
      const capabilities = await ctx.brain.ollamaCapabilities(trimUrl(rt.baseUrl), rt.model, AbortSignal.timeout(8000));
      return { r: result('model', label, 'ok', `${rt.model} is installed.`), capabilities };
    } catch (error) {
      if (error?.code === 'model') {
        const others = (reachable.models || []).filter((m) => m !== rt.model);
        const hint = others.length ? `, or pick one you have (${others.slice(0, 3).join(', ')}) under Brain in the tray menu.` : '';
        return { r: result('model', label, 'fail', `${rt.model} isn't installed in Ollama.`, `Run: ollama pull ${rt.model}${hint}`), capabilities: null };
      }
      return { r: result('model', label, 'warn', `Couldn't ask Ollama about ${rt.model}: ${error?.message || error}`, 'Restart Ollama, then check again.'), capabilities: null };
    }
  }
  if (!reachable.models) return { r: result('model', label, 'skip', `${ctx.label} didn't list its models; the test reply checks ${rt.model}.`), capabilities: null };
  if (reachable.models.includes(rt.model)) return { r: result('model', label, 'ok', `${ctx.label} offers ${rt.model}.`), capabilities: null };
  return { r: result('model', label, 'fail', `${ctx.label} doesn't list ${rt.model}.`, 'Open Brain settings, press Find models and pick one of them.'), capabilities: null };
}

async function checkKey(ctx) {
  const { rt } = ctx;
  if (rt.kind === 'chatgpt') { // never who is signed in: the report gets pasted around
    const s = ctx.chatgpt || {};
    if (s.signedIn && s.plan) return result('key', 'ChatGPT sign-in', 'ok', 'Signed in; Ai-01 uses your ChatGPT plan, not an API key.');
    return result('key', 'ChatGPT sign-in', 'fail', s.signedIn ? 'Signed in, but without permission to use the plan.' : 'Not signed in to ChatGPT.', 'Open Brain settings and press Sign in with ChatGPT, or choose an API key there.');
  }
  const label = 'API key';
  if (rt.kind === 'claude' && !rt.apiKey) {
    const found = ctx.claudeLogin ? await ctx.claudeLogin() : '';
    if (CLAUDE_LOGIN[found]) return result('key', label, 'ok', `No key saved, but ${CLAUDE_LOGIN[found]} was found on this computer. It bills that Anthropic API account.`);
    return result('key', label, 'warn', 'No key saved for Anthropic Claude; Ai-01 falls back to ANTHROPIC_API_KEY or an ant sign-in.', 'If the test reply fails, open Brain settings and paste your Anthropic key.');
  }
  if (!ctx.needsKey && rt.kind !== 'claude') return result('key', label, 'skip', `${ctx.label} doesn't need one.`);
  if (!rt.apiKey) return result('key', label, 'fail', `No API key is saved for ${ctx.label}.`, `Open Brain settings and paste your ${ctx.label} key.`);
  return result('key', label, 'ok', `A key is saved for ${ctx.label} (stored encrypted; not shown).`);
}

async function checkReply(ctx, before) {
  const label = 'A test reply';
  if (before.some((r) => r.status === 'fail')) return result('reply', label, 'skip', 'Fix the problems above first.');
  const ms = ctx.replyTimeoutMs || 30000;
  const started = Date.now();
  try {
    const got = await ctx.brain.think({ kind: 'typed', text: 'Say hello in a few words and wave.' }, { x: 0.5, depth: 0 }, ctx.rt, false, AbortSignal.timeout(ms));
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    if (got.ok) return result('reply', label, 'ok', `The brain answered in ${secs} s.`);
    if (got.aborted) return result('reply', label, 'fail', `No answer within ${ms / 1000} s.`, 'A large model may still be loading: wait a minute and check again, or pick a smaller model.');
    return result('reply', label, 'fail', `The brain didn't answer properly (${got.error?.code || 'error'}): ${got.say}`, REPLY_FIX[got.error?.code] || 'Open Brain settings and press Test for details.');
  } catch (error) {
    return result('reply', label, 'fail', `The test reply failed: ${error?.message || error}`, 'Open Brain settings and press Test for details.');
  }
}

const CLAUDE_LOGIN = {
  key: 'ANTHROPIC_API_KEY',
  token: 'ANTHROPIC_AUTH_TOKEN',
  login: 'an ant sign-in',
  federation: 'an Anthropic workload identity',
};

const REPLY_FIX = {
  auth: 'Open Brain settings and paste a valid API key.',
  login: 'Open Brain settings and sign in with ChatGPT again, or choose an API key there.',
  limit: 'See https://chatgpt.com/settings/usage, wait, or choose another brain.',
  model: 'Open Brain settings and pick a model this provider offers.',
  rate: 'The provider is limiting requests: wait a little, or check your plan and credit.',
  unreachable: 'Check that the brain is running and the address in Brain settings is right.',
  timeout: 'The brain is slow to answer: wait a minute and check again, or pick a smaller model.',
  scrambled: 'This model struggles with Ai-01\'s replies: try a larger or newer model.',
};

function checkVision(ctx, capabilities) {
  const label = 'Vision';
  const { rt } = ctx;
  if (!ctx.camera) return result('vision', label, 'skip', 'The camera is off.');
  if (rt.kind === 'claude') return result('vision', label, 'ok', 'Claude sees camera frames.');
  if (rt.kind === 'ollama') {
    if (!capabilities) return result('vision', label, 'skip', `Can't tell until ${rt.model || 'the model'} is installed.`);
    return capabilities.includes('vision')
      ? result('vision', label, 'ok', `${rt.model} sees camera frames.`)
      : result('vision', label, 'warn', `${rt.model} can't see images, so the camera does nothing.`, 'Pick a vision model (for example: ollama pull qwen2.5vl:7b), or turn the camera off.');
  }
  return rt.vision
    ? result('vision', label, 'ok', `Brain settings say ${rt.model} sees images.`)
    : result('vision', label, 'warn', `Brain settings say ${rt.model} can't see images, so the camera does nothing.`, 'If the model can see, tick "This model can see images" in Brain settings; otherwise turn the camera off.');
}

// The checks the first-run setup needs: is there a working brain?
async function brainChecks(ctx) {
  const reachable = await checkReachable(ctx);
  const model = await checkModel(ctx, reachable);
  const key = await checkKey(ctx);
  const reply = await checkReply(ctx, [reachable.r, model.r, key]);
  return { results: [reachable.r, model.r, key, reply], capabilities: model.capabilities };
}

const brainWorks = (results) => results.find((r) => r.id === 'reply')?.status === 'ok';

// ---- the rest of the machine ----

async function checkVoices(ctx) {
  const label = 'Voices';
  if (!ctx.voiceCount) return result('voices', label, 'skip', "Couldn't ask for voices.");
  const n = await ctx.voiceCount().catch(() => null);
  if (n === null || n === undefined) return result('voices', label, 'skip', "Couldn't ask for voices.");
  if (n > 0) return result('voices', label, 'ok', `${n} voice${n === 1 ? '' : 's'} installed.`);
  return result('voices', label, 'warn', 'No speech voices are installed, so Ai-01 can only show its words.',
    ctx.platform === 'darwin' ? 'Add a voice in System Settings > Accessibility > Spoken Content > System voice.' : 'Add a voice in Windows Settings > Time & language > Speech > Manage voices.');
}

const SPEECH = {
  ok: ['ok', 'Speech recognition is ready.'],
  nomicrophone: ['warn', "Speech recognition works, but there's no microphone to listen with.", 'Connect a microphone, or choose a default one in Sound settings.'],
  norecognizer: ['warn', 'No speech recogniser is installed for this Windows language.', 'Add one in Windows Settings > Time & language > Speech (Speech language: English).'],
  unavailable: ['warn', 'Listening is not available in this build.', 'On the Mac, listening needs the installed app; run the packaged Ai-01.'],
  error: ['warn', "Couldn't start speech recognition.", 'Try Listen from the tray menu; if it says nothing, restart Windows.'],
};

async function checkSpeech(ctx) {
  const label = 'Speech recognition';
  const l = ctx.listen;
  const about = l ? ` Listen: ${l.mode}. Recognition language: ${l.langName || l.lang}.` : '';
  if (!ctx.speechProbe) return result('speech', label, 'skip', `Not checked on this system.${about}`);
  const probed = await ctx.speechProbe(l && l.lang).catch(() => 'error');
  const { code, language } = typeof probed === 'object' && probed ? probed : { code: probed };
  let [status, detail, fix] = SPEECH[code] || SPEECH.error;
  if (code === 'ok' && language === false && l) {
    const name = l.langName || l.lang;
    status = 'warn';
    detail = `Speech recognition works, but not in ${name}: Ai-01 listens in the ${ctx.platform === 'darwin' ? 'system' : 'Windows'} language instead.`;
    fix = ctx.platform === 'darwin'
      ? 'Choose another Listening language in Voice settings.'
      : `Add ${name} in Windows Settings > Time & language > Speech, or choose another Listening language in Voice settings.`;
  }
  return result('speech', label, status, `${detail}${about}`, fix);
}

function checkMedia(ctx, type) {
  const name = type === 'microphone' ? 'Microphone' : 'Camera';
  const label = `${name} permission`;
  if (!ctx.mediaAccess) return result(type, label, 'skip', 'Not checked on this system.');
  const access = ctx.mediaAccess(type);
  const where = ctx.platform === 'darwin'
    ? `Allow Ai-01 under ${name} in System Settings > Privacy & Security > ${name}.`
    : `Turn on ${name} access, and "Let desktop apps access your ${type}", in Windows Settings > Privacy & security > ${name}.`;
  if (access === 'granted') return result(type, label, 'ok', `Ai-01 may use the ${type} (it stays off until you turn it on).`);
  if (access === 'not-determined') return result(type, label, 'ok', `You'll be asked the first time you turn the ${type} on.`);
  if (access === 'denied' || access === 'restricted') return result(type, label, 'warn', `The system doesn't let Ai-01 use the ${type}.`, where);
  return result(type, label, 'skip', `The system didn't say (${access || 'unknown'}).`);
}

// See the screen (S30): the setting and the permission, nothing about any window.
function checkScreen(ctx) {
  const label = 'See the screen';
  const s = ctx.screen;
  if (!s || !ctx.mediaAccess) return result('screen', label, 'skip', 'Not checked on this system.');
  if (!s.available) return result('screen', label, 'skip', "Not available here: Ai-01 can't tell which window is in front.");
  if (!s.on) return result('screen', label, 'skip', 'Off. Tick See the screen in the tray to show Ai-01 one window at a time.');
  if (ctx.platform !== 'darwin') return result('screen', label, 'ok', 'On: one picture when you ask, sent only after your yes. No system permission is needed here.');
  if (ctx.mediaAccess('screen') === 'granted') return result('screen', label, 'ok', 'On, and macOS allows it: one picture when you ask, sent only after your yes.');
  return result('screen', label, 'warn', "macOS doesn't let Ai-01 see the screen.", 'Allow Ai-01 under Screen Recording in System Settings > Privacy & Security.');
}

function checkHotkeys(ctx) {
  const label = 'Hotkeys';
  const h = ctx.hotkeys;
  if (!h) return result('hotkeys', label, 'skip', 'Ai-01 is already running: use "Check my setup" in its tray menu to check hotkeys.');
  if (!h.failed.length) return result('hotkeys', label, 'ok', `${h.all.join(', ')} are ready.`);
  return result('hotkeys', label, 'warn', `Another app already uses ${h.failed.join(', ')}.`, 'Close the app that uses them and restart Ai-01, or use the tray menu instead.');
}

// The hub connection (S21). Says how many rooms are watched, never the token.
function checkHub(ctx) {
  const label = 'Hub';
  const h = ctx.hub;
  if (!h || !h.enabled) return result('hub', label, 'skip', 'Off. Turn it on in the tray: Hub > Hub settings...');
  if (!h.configured) return result('hub', label, 'warn', 'On, but the address or token is missing.', 'Fill in Hub > Hub settings... in the tray.');
  const rooms = `${h.rooms} room${h.rooms === 1 ? '' : 's'} watched`;
  // npm run doctor runs without the app: the connection is only checked from the tray
  if (h.code === 'cli') return result('hub', label, 'skip', `Set up; ${rooms}. The connection is checked from the tray while Ai-01 runs.`);
  if (h.state === 'connected') return result('hub', label, h.rooms ? 'ok' : 'warn', `Connected; posts only what you confirm; ${rooms}.`, h.rooms ? '' : 'Pick rooms to watch in Hub > Hub settings...');
  if (h.state === 'unauthorized') return result('hub', label, 'warn', 'The hub refused the token.', 'Paste the current token in Hub > Hub settings...');
  return result('hub', label, 'warn', `Not connected (${h.code || h.state}); Ai-01 keeps retrying. ${rooms}.`, 'Check that the hub is running and the address is right.');
}

// Every check, in order. Every string is scrubbed of the API key, whatever happened.
async function runChecks(ctx) {
  const brain = await brainChecks(ctx);
  const results = [
    ...brain.results,
    checkVision(ctx, brain.capabilities),
    await checkVoices(ctx),
    await checkSpeech(ctx),
    checkMedia(ctx, 'microphone'),
    checkMedia(ctx, 'camera'),
    checkScreen(ctx),
    checkHotkeys(ctx),
    checkHub(ctx),
  ];
  return scrub(results, ctx.rt?.apiKey);
}

function scrub(results, secret) {
  if (!secret) return results;
  const clean = (s) => String(s).split(secret).join('[key]');
  return results.map((r) => ({ ...r, detail: clean(r.detail), fix: clean(r.fix) }));
}

// ---- the report ----

const TAG = { ok: '[ok]  ', warn: '[warn]', fail: '[FAIL]', skip: '[skip]' };

function summary(results) {
  const n = (s) => results.filter((r) => r.status === s).length;
  return { fail: n('fail'), warn: n('warn'), ok: n('ok'), skip: n('skip') };
}

// meta: { version, platform, arch, when (Date), brain: 'Local: Ollama, qwen3:8b' }
function report(results, meta = {}) {
  const s = summary(results);
  const when = (meta.when || new Date()).toISOString().slice(0, 16).replace('T', ' ');
  const lines = [
    `Ai-01 setup check (${[meta.version, meta.platform, meta.arch].filter(Boolean).join(', ')}; ${when} UTC)`,
    `Brain: ${meta.brain || 'unknown'}`,
    'This report has no API keys and no conversation. Nothing was sent anywhere.',
    '',
  ];
  for (const r of results) {
    lines.push(`${TAG[r.status]} ${r.label}: ${r.detail}`);
    if (r.fix && (r.status === 'fail' || r.status === 'warn')) lines.push(`       Fix: ${r.fix}`);
  }
  lines.push('', `${s.fail} failed, ${s.warn} to look at, ${s.ok} OK, ${s.skip} skipped.`);
  return scrub([{ detail: lines.join('\n'), fix: '' }], meta.secret)[0].detail;
}

module.exports = { checkHub, runChecks, brainChecks, brainWorks, report, summary, DEFAULT_MODEL };
