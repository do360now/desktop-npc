// Reminders (S18): "remind me in 20 minutes to call Sam". Main process only, but no
// Electron in here: main gives it a store (store.js's jsonStore) and an onFire callback,
// so tests can run it under node:test's mock timers.
//
// reminders.json: { reminders: [{ id, at, text, created }] }, the pending ones only.
// A reminder leaves the list when it fires (main keeps it in memory for Snooze) or is
// cancelled. Overdue ones (the app was off) fire at once on load, marked missed.
const MAX_PENDING = 50;
const MAX_DELAY = 2 ** 31 - 1; // setTimeout's limit (about 24.8 days); longer waits re-arm in chunks
const SNOOZE_SECONDS = 600;

function clean(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const r of list) {
    if (!r || typeof r.id !== 'string' || seen.has(r.id) || !Number.isFinite(r.at)) continue;
    if (typeof r.text !== 'string' || !r.text.trim()) continue;
    seen.add(r.id);
    out.push({ id: r.id, at: r.at, text: r.text.trim().slice(0, 120), created: Number.isFinite(r.created) ? r.created : r.at });
  }
  return out.sort((a, b) => a.at - b.at).slice(0, MAX_PENDING);
}

// store: { load() -> { reminders }, save(value) }. onFire({ id, at, text, created, missed }).
// onChange(): the pending list changed (for the Reminders window). maxDelay: for tests.
function createReminders({ store, onFire, onChange = () => {}, maxDelay = MAX_DELAY } = {}) {
  let pending = [];
  const timers = new Map();
  let counter = 0;
  const newId = () => `r${Date.now().toString(36)}${(counter++).toString(36)}`;

  const save = () => { store?.save({ reminders: pending }); onChange(); };

  function disarm(id) {
    clearTimeout(timers.get(id));
    timers.delete(id);
  }

  function arm(r) {
    disarm(r.id);
    const wait = r.at - Date.now();
    if (wait <= 0) return fire(r.id, false);
    // too far for one timer: wait as long as allowed, then work out the rest again
    timers.set(r.id, setTimeout(() => (wait > maxDelay ? arm(r) : fire(r.id, false)), Math.min(wait, maxDelay)));
  }

  function fire(id, missed) {
    disarm(id);
    const r = pending.find((x) => x.id === id);
    if (!r) return;
    pending = pending.filter((x) => x.id !== id);
    save();
    onFire({ ...r, missed });
  }

  return {
    // Read the file and arm every reminder; the overdue ones fire now, marked missed.
    load() {
      pending = clean(store?.load().reminders);
      const now = Date.now();
      const overdue = pending.filter((r) => r.at <= now);
      for (const r of pending) if (r.at > now) arm(r);
      for (const r of overdue) fire(r.id, true);
    },
    // A new reminder seconds from now. Returns it, or null when the list is full or it is unusable.
    add(seconds, text) {
      text = String(text ?? '').trim();
      if (!Number.isFinite(seconds) || seconds <= 0 || !text) return null;
      if (pending.length >= MAX_PENDING) return null;
      const created = Date.now();
      const r = { id: newId(), at: created + Math.round(seconds * 1000), text: text.slice(0, 120), created };
      pending = [...pending, r].sort((a, b) => a.at - b.at);
      save();
      arm(r);
      return { ...r };
    },
    cancel(id) {
      if (!pending.some((r) => r.id === id)) return false;
      disarm(id);
      pending = pending.filter((r) => r.id !== id);
      save();
      return true;
    },
    // The same text again, seconds from now (a delivered reminder's Snooze chip).
    snooze(reminder, seconds = SNOOZE_SECONDS) {
      return reminder ? this.add(seconds, reminder.text) : null;
    },
    list: () => pending.map((r) => ({ ...r })),
    stop() {
      for (const id of [...timers.keys()]) disarm(id);
    },
  };
}

module.exports = { createReminders, clean, MAX_PENDING, MAX_DELAY, SNOOZE_SECONDS };
