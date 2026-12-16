// Activity: which brain Ai-01 asked, when, how long it took and whether it worked.
// Pure logic, no Electron: main.js records one entry per turn and the Activity window
// shows them. Metadata only: never what was said, typed, heard or seen. Loads with
// require() and with a <script> tag.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcActivity = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const CAP = 200; // turns kept in the list
  const HOUR = 3600 * 1000;
  const DAY = 24 * HOUR;

  // Which brain answers an event: quiet ticks and welcome-backs go to the idle brain,
  // anything the user typed or said to the main one.
  const IDLE_KINDS = ['tick', 'back', 'hub']; // hub (S21): cheap summarising
  const roleFor = (kind) => (IDLE_KINDS.includes(kind) ? 'idle' : 'main');

  // Which provider and model a role uses. cfg: { active, idle: null | { id, model } }.
  // known(id): is this a provider we have? An idle setting that is null or names an
  // unknown provider means "same as the main brain". model undefined: the provider's own.
  function resolveRole(cfg, role, known = () => true) {
    const idle = cfg.idle;
    if (role === 'idle' && idle && idle.id && known(idle.id)) {
      return { id: idle.id, model: idle.model ? String(idle.model) : undefined, same: false };
    }
    return { id: cfg.active, model: undefined, same: role === 'idle' };
  }

  const count = (n) => (Number.isFinite(n) && n >= 0 ? Math.round(n) : null);

  // Token counts from a provider's response, { inTokens, outTokens }; null where it didn't say.
  // kind: ollama (prompt_eval_count / eval_count), compat (OpenAI-style usage), claude (usage).
  function usageFrom(kind, response) {
    const none = { inTokens: null, outTokens: null };
    if (!response || typeof response !== 'object') return none;
    if (kind === 'ollama') return { inTokens: count(response.prompt_eval_count), outTokens: count(response.eval_count) };
    const u = response.usage;
    if (!u || typeof u !== 'object') return none;
    if (kind === 'claude') {
      const parts = [u.input_tokens, u.cache_creation_input_tokens, u.cache_read_input_tokens].filter(Number.isFinite);
      return { inTokens: parts.length ? count(parts.reduce((a, b) => a + b, 0)) : null, outTokens: count(u.output_tokens) };
    }
    return { inTokens: count(u.prompt_tokens ?? u.input_tokens), outTokens: count(u.completion_tokens ?? u.output_tokens) };
  }

  // The only fields an entry may have. Anything else handed to add() is dropped, so
  // text can't slip in by accident.
  const FIELDS = ['at', 'kind', 'role', 'provider', 'model', 'ms', 'ok', 'code', 'image', 'clip', 'inTokens', 'outTokens'];
  const KINDS = ['typed', 'heard', 'tick', 'back', 'hub', 'post', 'draft']; // post (S22): an answer posted to a hub room, not a brain call; draft (E3): an email written by the brain

  function clean(raw, now) {
    return {
      at: Number.isFinite(raw.at) ? raw.at : now,
      kind: KINDS.includes(raw.kind) ? raw.kind : 'other',
      role: raw.role === 'idle' ? 'idle' : 'main',
      provider: String(raw.provider || '').slice(0, 40),
      model: String(raw.model || '').slice(0, 120),
      ms: count(raw.ms) ?? 0,
      ok: Boolean(raw.ok),
      code: raw.ok ? null : String(raw.code || 'error').slice(0, 20),
      image: Boolean(raw.image),
      clip: Boolean(raw.clip),
      inTokens: count(raw.inTokens),
      outTokens: count(raw.outTokens),
    };
  }

  // A failure for the totals: a turn the user cancelled, or one a fresh conversation
  // made stale, isn't the brain's fault.
  const failed = (e) => !e.ok && e.code !== 'cancelled' && e.code !== 'stale';

  function sum(entries) {
    const t = { calls: 0, failures: 0, images: 0, tokens: 0 };
    for (const e of entries) {
      t.calls++;
      if (failed(e)) t.failures++;
      if (e.image) t.images++;
      t.tokens += (e.inTokens || 0) + (e.outTokens || 0);
    }
    return t;
  }

  // The list keeps the last `cap` turns; the totals count everything in the last day,
  // even past the cap (as small records of the same metadata).
  function createLog({ cap = CAP, now = Date.now } = {}) {
    const entries = []; // oldest first
    let day = []; // the last 24 hours, oldest first

    const prune = (t) => {
      const from = t - DAY;
      let i = 0;
      while (i < day.length && day[i].at < from) i++;
      if (i) day = day.slice(i);
    };

    return {
      add(raw) {
        const entry = clean(raw || {}, now());
        entries.push(entry);
        if (entries.length > cap) entries.splice(0, entries.length - cap);
        if (entry.kind === 'post') return entry; // listed, but not a brain call: not in the totals
        day.push({ at: entry.at, ok: entry.ok, code: entry.code, image: entry.image, inTokens: entry.inTokens, outTokens: entry.outTokens });
        prune(now());
        return entry;
      },
      // Newest first, as copies.
      list() { return entries.slice().reverse().map((e) => ({ ...e })); },
      totals() {
        const t = now();
        prune(t);
        return { hour: sum(day.filter((e) => e.at >= t - HOUR)), day: sum(day) };
      },
      get size() { return entries.length; },
    };
  }

  // S20: the log as a bus subscriber: one entry per `reply` event. clean() keeps only
  // FIELDS, so the reply's other metadata (id, actions, mood) never lands in the list.
  // Returns off().
  // S22: a post to a hub room is listed too, as the room and whether it went (never the text).
  function subscribe(bus, log) {
    const offReply = bus.on('reply', (r) => log.add(r));
    const offHub = bus.on('hub', (h) => {
      if (h && h.posted) log.add({ kind: 'post', role: 'main', provider: 'hub', model: String(h.room || ''), ms: h.ms, ok: h.ok, code: h.code });
    });
    return () => { offReply(); offHub(); };
  }

  return { CAP, FIELDS, roleFor, resolveRole, usageFrom, createLog, failed, subscribe };
});
