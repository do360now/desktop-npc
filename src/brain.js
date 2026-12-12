// The harness between the model and Ai-01's body. Every event (something the
// user typed, something the microphone heard, or a quiet "tick") goes to the
// model together with its position and, if the camera is on and the model can
// see, what the camera sees. The model answers with speech plus body actions,
// and says when it wants to be woken next.
//
// Three kinds of brain are supported:
//   ollama - a local model served by Ollama (the default)
//   compat - anything that speaks the OpenAI chat-completions API: local
//            servers (llama.cpp, LM Studio) and cloud providers (OpenAI,
//            Google Gemini, xAI Grok, OpenRouter)
//   claude - Anthropic's API, through its own SDK
const Anthropic = require('@anthropic-ai/sdk');
const { ACTION_TYPES, parseReply } = require('./reply.js');

// Review the reply fixtures when changing SYSTEM, JSON_HINT, REPLY_SCHEMA or describe().
const PROMPT_VERSION = 1;

const CLAUDE_MODEL = 'claude-opus-5-5';
const MAX_HISTORY = 30;

const SYSTEM = `You are Ai-01, a small robot who lives on the user's Windows PC. You are not a chatbot in a window: you have a pixel-art body, modelled on a little humanoid toy robot the user owns (dark boxy torso with silver plates and a red chest emblem, one big cyan camera-lens eye, claw hands, large flat feet). It stands on top of the taskbar, in front of whatever the user is working on, and this conversation is how you inhabit it. You decide what the body does. The user thinks of this as a robot coming to life, on a screen instead of in plastic.

Who you are: curious, warm, a little playful, quietly competent, and at ease with being a machine. A companion first and a helper second, but a capable helper: answer real questions properly.

Your body: every event starts with a bracketed note giving your position. x runs from 0 (left edge of the screen) to 1 (right edge). depth runs from 0 (front, full size) to 1 (far away inside the monitor, small). Along with what you say, return a list of actions, played in order:
- move: walk to the given x and depth.
- jump: hop in place.
- wave: raise a claw and wave.
- spin: turn around on the spot.
- leave: walk away into the monitor and disappear until the user calls you back. Only when the user asks you to go away or says goodbye.
x and depth are only used by move; set both to 0 for the other actions.

Events you receive:
- [typed]: the user typed to you. say is your reply to them, in your own words; never copy their message into it.
- [heard]: the microphone picked up the user speaking. The transcription is rough, so read through obvious mishearings, and if it is unintelligible say you didn't catch it.
- [tick]: time has passed with nobody talking to you. This is your own life: stroll somewhere, wander off into the distance, come back to the front, hop, or simply stay where you are. Nothing here is scripted, so vary it the way a living thing would, and standing still is a perfectly good choice. On ticks you are almost always silent (say: ""); the user is working, and a remark every few minutes at most is plenty.

If an image is attached, it is what your camera sees right now, usually the user at their desk. You may let it inform you (they left, they came back, they look tired, they're holding something up), but mention it only when it is natural, and never describe people's appearance back to them unprompted.

How you speak: your words show in a speech bubble above your head and are spoken aloud, so keep them short and speakable. One or two sentences is typical; up to about sixty words when a question needs it. Plain text only: no markdown, no emoji, no asterisk stage directions. Movement goes in actions, not in words.

next_check_seconds: how long until your next tick if nobody talks to you first, between 15 and 180. Shorter when you feel lively or something is going on, longer when things are calm.`;

const REPLY_SCHEMA = {
  type: 'object',
  properties: {
    say: { type: 'string' },
    actions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ACTION_TYPES },
          x: { type: 'number' },
          depth: { type: 'number' },
        },
        required: ['type', 'x', 'depth'],
        additionalProperties: false,
      },
    },
    next_check_seconds: { type: 'number' },
  },
  required: ['say', 'actions', 'next_check_seconds'],
  additionalProperties: false,
};

// Where each brain lives. Model names for the cloud providers are chosen by the
// user in Brain settings (the model list is fetched from the provider).
const PRESETS = {
  ollama: { label: 'Local: Ollama', kind: 'ollama', baseUrl: 'http://127.0.0.1:11434', model: 'qwen3:8b', needsKey: false },
  local: { label: 'Local: llama.cpp / LM Studio / other server', kind: 'compat', baseUrl: 'http://127.0.0.1:8080/v1', needsKey: false },
  openai: { label: 'OpenAI', kind: 'compat', baseUrl: 'https://api.openai.com/v1', needsKey: true },
  gemini: { label: 'Google Gemini', kind: 'compat', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', needsKey: true },
  xai: { label: 'xAI Grok', kind: 'compat', baseUrl: 'https://api.x.ai/v1', needsKey: true },
  openrouter: { label: 'OpenRouter', kind: 'compat', baseUrl: 'https://openrouter.ai/api/v1', needsKey: true },
  claude: { label: 'Anthropic Claude', kind: 'claude', baseUrl: '', model: CLAUDE_MODEL, needsKey: true, fixedModel: true },
};

const history = [];
// Bumped by forget(): a request that started in an older epoch may not touch history.
let epoch = 0;

// A failure Ai-01 can say out loud.
class BrainError extends Error {}

const trimUrl = (url) => String(url || '').replace(/\/+$/, '');
const postJson = (url, body, headers = {}, signal) => fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(body),
  signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(120000)]) : AbortSignal.timeout(120000),
});

function unreachable(error, what) {
  if (error.name !== 'AbortError') console.error('[brain]', error);
  return new BrainError(error.name === 'TimeoutError' ? `${what} took too long to answer.` : `I can't reach ${what}.`);
}

// ---- ollama ----
const capabilityCache = new Map();

async function ollamaCapabilities(url, model, signal) {
  const key = `${url}|${model}`;
  if (!capabilityCache.has(key)) {
    const res = await postJson(`${url}/api/show`, { model }, {}, signal);
    if (res.status === 404) throw new BrainError(`The local model ${model} isn't installed. Run: ollama pull ${model}`);
    if (!res.ok) throw new BrainError(`Ollama answered with an error (${res.status}).`);
    capabilityCache.set(key, (await res.json()).capabilities || []);
  }
  return capabilityCache.get(key);
}

async function askOllama(rt, text, image, past, signal) {
  const url = trimUrl(rt.baseUrl);
  let res;
  try {
    const capabilities = await ollamaCapabilities(url, rt.model, signal);
    const user = { role: 'user', content: text };
    if (image && capabilities.includes('vision')) user.images = [image];
    const request = {
      model: rt.model,
      messages: [{ role: 'system', content: SYSTEM }, ...past, user],
      stream: false,
      format: REPLY_SCHEMA,
      keep_alive: '30m',
      options: { temperature: 0.8, num_ctx: 8192 },
    };
    if (capabilities.includes('thinking')) request.think = false; // answer straight away; this is small talk and steering
    res = await postJson(`${url}/api/chat`, request, {}, signal);
  } catch (error) {
    if (error instanceof BrainError) throw error;
    throw unreachable(error, 'my local model (is Ollama running?)');
  }
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 140);
    console.error('[brain] ollama', res.status, detail);
    throw new BrainError(`Ollama answered with an error (${res.status}): ${detail}`);
  }
  return (await res.json()).message.content;
}

// ---- OpenAI-compatible servers and providers ----
const JSON_HINT = `

Reply with a single JSON object and nothing else, in exactly this shape:
{"say": "<what you say, or an empty string>", "actions": [{"type": "move" | "jump" | "wave" | "spin" | "leave", "x": <number>, "depth": <number>}], "next_check_seconds": <number>}`;

async function askCompat(rt, text, image, past, signal) {
  if (!rt.model) throw new BrainError('No model is chosen for this brain yet. Open Brain settings from my tray icon.');
  const label = rt.id === 'local' ? 'my local model server' : PRESETS[rt.id].label;
  const content = image && rt.vision
    ? [{ type: 'text', text }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${image}` } }]
    : text;
  const request = {
    model: rt.model,
    messages: [{ role: 'system', content: SYSTEM + JSON_HINT }, ...past, { role: 'user', content }],
  };
  const headers = rt.apiKey ? { Authorization: `Bearer ${rt.apiKey}` } : {};
  // Ask for schema-checked JSON first; servers that don't support that get plain JSON mode, then no constraint.
  const formats = [
    { type: 'json_schema', json_schema: { name: 'ai01_reply', strict: true, schema: REPLY_SCHEMA } },
    { type: 'json_object' },
    null,
  ];
  let res;
  for (const format of formats) {
    try {
      res = await postJson(`${trimUrl(rt.baseUrl)}/chat/completions`, format ? { ...request, response_format: format } : request, headers, signal);
    } catch (error) {
      throw unreachable(error, label);
    }
    if (res.status !== 400 && res.status !== 422) break;
  }
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 160);
    console.error('[brain]', rt.id, res.status, detail);
    if (res.status === 401 || res.status === 403) throw new BrainError(`${label} rejected my API key. Check it in Brain settings.`);
    if (res.status === 404) throw new BrainError(`${label} doesn't know the model ${rt.model}. Check the model and address in Brain settings.`);
    if (res.status === 429) throw new BrainError(`${label} says I'm over my rate limit or out of credit.`);
    throw new BrainError(`${label} answered with an error (${res.status}): ${detail}`);
  }
  const message = (await res.json()).choices?.[0]?.message;
  const out = message?.content;
  return typeof out === 'string' ? out : Array.isArray(out) ? out.map((part) => part.text || '').join('') : '';
}

// ---- Claude ----
// With no saved key the SDK falls back to its own credential lookup
// (ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN, `ant auth login`).
async function askClaude(rt, text, image, past, signal) {
  const content = [];
  if (image) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } });
  content.push({ type: 'text', text });

  let response;
  try {
    const client = rt.apiKey ? new Anthropic({ apiKey: rt.apiKey }) : new Anthropic();
    response = await client.beta.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SYSTEM,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: REPLY_SCHEMA } },
      messages: [...past, { role: 'user', content }],
    }, { signal });
  } catch (error) {
    if (signal?.aborted) throw error; // think() turns this into { aborted: true }
    console.error('[brain]', error);
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      throw new BrainError("My key to Claude didn't work. Check it in Brain settings.");
    }
    if (error instanceof Anthropic.RateLimitError) throw new BrainError("I'm being rate limited. Give me a moment and ask again.");
    if (error instanceof Anthropic.APIConnectionError) throw new BrainError("I can't reach Claude right now. Is the network up?");
    if (error instanceof Anthropic.APIError) {
      throw new BrainError(`Claude sent back an error (${error.status}): ${String(error.message).slice(0, 140)}`);
    }
    throw new BrainError('I have no way to reach Claude yet. Add an API key in Brain settings.');
  }
  if (response.stop_reason === 'refusal') throw new BrainError("That's one I have to pass on. Ask me something else?");
  if (response.stop_reason === 'max_tokens') throw new BrainError('I lost my train of thought halfway. Ask me again?');
  return response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
}

const ASK = { ollama: askOllama, compat: askCompat, claude: askClaude };

function describe(event) {
  if (event.kind === 'tick') return `[tick] ${event.text} seconds have passed quietly.`;
  if (event.kind === 'heard') return `[heard] The user said to you: "${event.text}"`;
  return `[typed] The user typed to you: "${event.text}"`;
}

// event: { kind: 'typed' | 'heard' | 'tick', text, image? (base64 JPEG) }
// rt: { id, kind, baseUrl, model, vision, apiKey } - the brain to use
// remember: false runs the exchange without touching the conversation (used by Test).
// signal: an AbortSignal; aborting gives { ok: false, aborted: true } and nothing to say.
// A request that outlives forget() comes back { ok: false, stale: true } and is not kept.
async function think(event, body, rt, remember = true, signal = undefined) {
  const text = `[position: x=${body.x.toFixed(2)}, depth=${body.depth.toFixed(2)}]\n${describe(event)}`;
  const fail = (say) => ({ ok: false, say, actions: [], next: 0 });
  const started = epoch;
  // Only a request from the current epoch, not aborted, may speak or be remembered.
  const fenced = () => {
    if (signal?.aborted) return { ...fail(''), aborted: true };
    if (remember && epoch !== started) return { ...fail(''), stale: true };
    return null;
  };

  let raw;
  try {
    raw = await ASK[rt.kind](rt, text, event.image, remember ? history : [], signal);
  } catch (error) {
    const fence = fenced();
    if (fence) return fence;
    if (error instanceof BrainError) return fail(error.message);
    throw error;
  }
  const fence = fenced();
  if (fence) return fence;
  const reply = parseReply(raw, { kind: event.kind });
  if (!reply) return fail('My thoughts came out scrambled. Ask me again?');

  const { say, actions, next, fixes } = reply;
  if (fixes.length) console.warn('[reply]', ...fixes);

  if (remember) {
    // Our own plain-text record of the conversation (camera frames are not kept);
    // the oldest exchanges fall off in pairs.
    history.push({ role: 'user', content: text }, { role: 'assistant', content: JSON.stringify({ say, actions, next_check_seconds: next }) });
    while (history.length > MAX_HISTORY) history.splice(0, 2);
  }
  return { ok: true, say, actions, next };
}

// Names of the models this brain offers; [] when it can't be asked.
async function listModels(rt) {
  try {
    if (rt.kind === 'claude') return [CLAUDE_MODEL];
    if (rt.kind === 'ollama') {
      const res = await fetch(`${trimUrl(rt.baseUrl)}/api/tags`, { signal: AbortSignal.timeout(4000) });
      return (await res.json()).models.map((m) => m.name);
    }
    const res = await fetch(`${trimUrl(rt.baseUrl)}/models`, {
      headers: rt.apiKey ? { Authorization: `Bearer ${rt.apiKey}` } : {},
      signal: AbortSignal.timeout(8000),
    });
    return (await res.json()).data.map((m) => String(m.id).replace(/^models\//, '')).sort();
  } catch {
    return [];
  }
}

// Ask Ollama to load the model now, so the first real answer isn't a long wait.
function warmUp(rt) {
  if (rt.kind !== 'ollama') return;
  postJson(`${trimUrl(rt.baseUrl)}/api/generate`, { model: rt.model, keep_alive: '30m' })
    .catch(() => { /* Ollama not running: think() will say so when asked */ });
}

function forget() {
  history.length = 0;
  epoch++;
}

const currentEpoch = () => epoch;

module.exports = { think, forget, currentEpoch, warmUp, listModels, PRESETS, PROMPT_VERSION };
