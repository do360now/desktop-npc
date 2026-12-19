// Voice engines (S13): one speak() for every engine, with sentence pipelining, fallback to
// the system voice and cancellation. Pure logic: npc.js injects the engines and the
// player. Loads with a <script> tag and with require().
//
// engines: {
//   system: { speak(text, cfg, signal, hooks) -> Promise },   // browser speech, always there
//   <name>: { synth(text, cfg, signal) -> Promise<audio> },  // kokoro, speech-api: made in main
// }
// play(audio, signal, hooks) -> Promise: plays one synthesized sentence, resolves when it
// ends or is aborted; calls hooks.onstart when sound starts.
// hooks of speak(): onstart when anything starts, also the note about a failed voice;
// onvoice (N2) when the text itself does.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcEngines = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MAX_SENTENCE = 220; // characters; Kokoro takes at most 510 phonemes per piece

  // Split a reply into pieces to synthesize one by one, so the first plays while the
  // rest is made. Sentences first, then long ones at commas, then at spaces.
  function splitSentences(text, max = MAX_SENTENCE) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    const sentences = clean.match(/[^.!?…]+(?:[.!?…]+["”')\]]*|$)/g) || [clean];
    const out = [];
    for (let s of sentences) {
      s = s.trim();
      if (!s) continue;
      if (s.length <= max) { out.push(s); continue; }
      let cur = '';
      for (const clause of s.split(/(?<=[,;:—])\s+/)) {
        if (clause.length > max) {
          if (cur) { out.push(cur); cur = ''; }
          let line = '';
          for (const w of clause.split(' ')) {
            if (line && line.length + 1 + w.length > max) { out.push(line); line = w; }
            else line = line ? `${line} ${w}` : w;
          }
          cur = line;
        } else if (cur && cur.length + 1 + clause.length > max) {
          out.push(cur);
          cur = clause;
        } else {
          cur = cur ? `${cur} ${clause}` : clause;
        }
      }
      if (cur) out.push(cur);
    }
    // A lone "Hmm." or "Oh!" before a long sentence is fine; drop pieces with nothing to say.
    return out.filter((p) => /[\p{L}\p{N}]/u.test(p));
  }

  // deps: { engines, play, onError?(engine, error) -> note text or '', log?(what, extra) }
  function create(deps) {
    const log = (what, extra) => { if (deps.log) deps.log(what, extra); };
    let noted = false; // one spoken note per run of failures, not one per sentence

    async function speak(text, cfg, signal, hooks = {}) {
      const name = (cfg && cfg.engine) || 'system';
      const engine = deps.engines[name];
      const system = deps.engines.system;
      if (name === 'system' || !engine || typeof engine.synth !== 'function') {
        return system.speak(text, cfg, signal, { ...hooks, onstart: () => { if (hooks.onstart) hooks.onstart(); if (hooks.onvoice) hooks.onvoice(); } });
      }
      const aborted = () => Boolean(signal && signal.aborted);
      let started = false;
      const once = { onstart: () => { if (!started) { started = true; if (hooks.onstart) hooks.onstart(); } } };
      let voiced = false;
      const own = { onstart: () => { once.onstart(); if (!voiced) { voiced = true; if (hooks.onvoice) hooks.onvoice(); } } };
      const parts = splitSentences(text);
      const make = (part) => engine.synth(part, cfg, signal).then(
        (audio) => ({ audio }),
        (error) => ({ error }),
      );
      let next = parts.length ? make(parts[0]) : null;
      for (let i = 0; i < parts.length; i++) {
        if (aborted()) return;
        const current = next;
        next = i + 1 < parts.length ? make(parts[i + 1]) : null; // made while this one plays
        const result = await current;
        if (aborted()) return;
        if (result.error) {
          log('fallback', { engine: name, error: String(result.error && result.error.message || result.error) });
          const note = deps.onError ? deps.onError(name, result.error) : '';
          if (note && !noted) {
            noted = true;
            await system.speak(note, cfg, signal, once);
            if (aborted()) return;
          }
          await system.speak(parts[i], cfg, signal, own);
        } else {
          noted = false;
          await deps.play(result.audio, signal, own);
        }
      }
    }

    return { speak };
  }

  return { create, splitSentences, MAX_SENTENCE };
});
