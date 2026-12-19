// Activity: which brain Ai-01 asked, when, how long it took and whether it worked.
// Pure logic, no Electron: main.js records one entry per turn and the Activity window
// shows them. Metadata only: never what was said, typed, heard or seen. Loads with
// require() and with a <script> tag.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./turn-timing.js'));
  else root.NpcActivity = factory(root.NpcTurnTiming);
})(typeof self !== 'undefined' ? self : this, function (TurnTiming) {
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

  // ---- N3: where the time went ----
  // Off until the user switches it on in the Activity window, in memory only, and apart from
  // the list and the totals above: no entry, bus event or export has any of it.

  // What brain.js counts about one call, when main gives it a meter. attempts: formats tried
  // (schema, plain JSON, none); mode: the last one tried, whether or not it worked; finish: how
  // the model said it ended, null when it didn't say; repairs: parts of the reply whose form had
  // to be put right (reply.js isRepair), null when there was no usable reply. A provider's own
  // retries aren't seen.
  const MODES = ['schema', 'json', 'free'];
  const FINISHES = ['stop', 'length', 'filter', 'refusal', 'other'];
  const newMeter = () => ({ attempts: 0, mode: null, finish: null, repairs: null });

  // A provider's word for how it ended -> one of FINISHES, or null when it said nothing.
  const ENDINGS = new Map([
    ['stop', 'stop'], ['end_turn', 'stop'], ['stop_sequence', 'stop'], ['completed', 'stop'],
    ['length', 'length'], ['max_tokens', 'length'], ['max_output_tokens', 'length'], ['model_context_window_exceeded', 'length'],
    ['content_filter', 'filter'], ['refusal', 'refusal'],
  ]);
  const finishFrom = (word) => (word === undefined || word === null || word === '' ? null : ENDINGS.get(word) || 'other');

  // Under 20 samples the nearest-rank p95 is simply the slowest one: labelled sparse.
  const SPARSE = 20;
  function spread(values) {
    const v = values.slice().sort((a, b) => a - b);
    const n = v.length;
    if (!n) return { n, median: null, p95: null, sparse: true };
    const median = n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
    return { n, median: Math.round(median), p95: v[Math.ceil(n * 0.95) - 1], sparse: n < SPARSE };
  }

  const TIMES = ['queueMs', 'roundTripMs', 'displayMs', 'speechMs'];
  const MAX_MS = DAY;
  // Out of range is unknown, not the limit: a made-up number would be counted as real.
  const bounded = (n, max) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n) : null);
  const oneOf = (list, word) => (list.includes(word) ? word : null);

  // cap: how many turns, and how many calls, are kept of each kind, so that ticks never push
  // out what the user asked.
  function createTimings({ cap = CAP } = {}) {
    let on = false;
    const turns = new Map(); // kind -> samples, oldest first
    const calls = new Map(); // kind -> meters, oldest first
    let given = new WeakSet(); // meters of calls that began since it was switched on
    const keep = (map, kind, item) => {
      if (!map.has(kind)) map.set(kind, []);
      const list = map.get(kind);
      list.push(item);
      if (list.length > cap) list.shift();
      return true;
    };

    function kindSummary(kind) {
      const samples = turns.get(kind) || [];
      const meters = calls.get(kind) || [];
      const ended = { replied: 0, silent: 0 };
      for (const o of TurnTiming.OUTCOMES) ended[o] = samples.filter((s) => s.outcome === o).length;
      // only actions, or nothing at all: also counted in replied
      ended.silent = samples.filter((s) => s.outcome === 'replied' && s.finished && !s.words && s.displayMs === null && s.speechMs === null).length;
      const tally = (words, field) => Object.fromEntries(words.map((w) => [w, meters.filter((m) => m[field] === w).length]));
      return {
        kind,
        turns: samples.length,
        ended,
        ...Object.fromEntries(TIMES.map((t) => [t, spread(samples.map((s) => s[t]).filter((ms) => ms !== null))])),
        calls: {
          n: meters.length,
          again: meters.filter((m) => m.attempts > 1).length,
          repaired: meters.filter((m) => m.repairs > 0).length,
          repairs: meters.reduce((sum, m) => sum + (m.repairs || 0), 0),
          modes: tally(MODES, 'mode'),
          finishes: tally(FINISHES, 'finish'),
        },
      };
    }

    return {
      get on() { return on; },
      enable(want) {
        if ((want === true) === on) return;
        on = want === true;
        turns.clear();
        calls.clear();
        given = new WeakSet(); // a call still out belongs to the numbers just forgotten
      },
      // A meter for a call that begins now, or null while it is off.
      meter() {
        if (!on) return null;
        const meter = newMeter();
        given.add(meter);
        return meter;
      },
      // A sample from the overlay's turn timeline. It comes from a page, so only known words
      // and sane numbers are taken over, field by field. Returns whether it was counted.
      add(raw) {
        if (!on || !raw || typeof raw !== 'object') return false;
        const kind = oneOf(TurnTiming.KINDS, raw.kind);
        const outcome = oneOf(TurnTiming.OUTCOMES, raw.outcome);
        if (!kind || !outcome) return false;
        const sample = { outcome, finished: raw.finished === true, words: raw.words === true };
        for (const t of TIMES) sample[t] = bounded(raw[t], MAX_MS);
        return keep(turns, kind, sample);
      },
      // One brain call that ended, with its meter() filled in by brain.js. Counted once, and
      // only if it also began since the switch.
      call(rawKind, meter) {
        const kind = oneOf(TurnTiming.KINDS, rawKind);
        if (!on || !kind || !given.delete(meter)) return false;
        return keep(calls, kind, {
          attempts: bounded(meter.attempts, MODES.length),
          mode: oneOf(MODES, meter.mode),
          finish: oneOf(FINISHES, meter.finish),
          repairs: bounded(meter.repairs, 1000),
        });
      },
      summary() {
        return { on, kinds: TurnTiming.KINDS.filter((k) => turns.has(k) || calls.has(k)).map(kindSummary) };
      },
    };
  }

  return { CAP, FIELDS, MODES, FINISHES, SPARSE, roleFor, resolveRole, usageFrom, createLog, failed, subscribe, newMeter, finishFrom, spread, createTimings };
});
