// Speech through an OpenAI-compatible /v1/audio/speech endpoint (S13): a cloud provider,
// or a local server such as Kokoro-FastAPI. Opt-in: every sentence Ai-01 says goes to
// that service. The key lives in safeStorage (main.js saveKey 'speech-api').
// Main process only. Returns the encoded audio (WAV, MP3...): the overlay decodes it.
'use strict';

const TIMEOUT_MS = 15000;

// cfg: { baseUrl, model, voice }, key: string or null, rate: 0.7-1.4.
async function synth(text, cfg, key, rate, signal, fetchImpl = fetch) {
  if (!cfg || !cfg.baseUrl) throw new Error('no speech service set up');
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const both = signal ? AbortSignal.any([signal, timeout]) : timeout;
  let res;
  try {
    res = await fetchImpl(`${cfg.baseUrl}/audio/speech`, {
      method: 'POST',
      signal: both,
      headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
      body: JSON.stringify({
        model: cfg.model || 'tts-1',
        voice: cfg.voice || 'alloy',
        input: String(text).slice(0, 4000),
        response_format: 'wav',
        speed: Number(rate) || 1,
      }),
    });
  } catch (error) {
    if (signal && signal.aborted) throw error;
    if (timeout.aborted) throw new Error(`speech service didn't answer in ${TIMEOUT_MS / 1000} s`);
    throw new Error(`can't reach the speech service at ${cfg.baseUrl}`);
  }
  if (!res.ok) {
    let detail = '';
    try { detail = (await res.text()).slice(0, 200); } catch { /* none */ }
    const why = res.status === 401 || res.status === 403 ? 'key not accepted'
      : res.status === 404 ? 'not found (check the address and model)'
        : `HTTP ${res.status}`;
    throw new Error(`speech service: ${why}${detail ? ` - ${detail.replace(/\s+/g, ' ')}` : ''}`);
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length < 64) throw new Error('speech service sent no audio');
  return { bytes };
}

module.exports = { synth, TIMEOUT_MS };
