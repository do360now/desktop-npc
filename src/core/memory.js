// Long-term memory (S17): short notes about the user that the model asked to keep,
// across restarts and fresh conversations. Pure list logic, no files: main keeps the
// list in userData/memory.json through src/store.js. Runs in Node and the renderer.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcMemory = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MAX_NOTES = 40;
  const MAX_CHARS = 140;
  const HEADER = 'Things you remember about the user (from earlier conversations):';

  // Lowercase, collapse spaces, no trailing full stop: "The user's  name is Sam." and
  // "the user's name is sam" are the same note.
  const normalize = (text) => String(text ?? '').toLowerCase().replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');

  // Same normalised text, or one contains the other.
  function similar(a, b) {
    const x = normalize(a), y = normalize(b);
    return Boolean(x && y) && (x === y || x.includes(y) || y.includes(x));
  }

  // A clean list from whatever memory.json held: notes with text, at most MAX_NOTES, newest kept.
  function clean(notes) {
    if (!Array.isArray(notes)) return [];
    return notes
      .filter((n) => n && typeof n.text === 'string' && n.text.trim())
      .map((n) => ({ id: String(n.id || ''), text: n.text.trim().slice(0, MAX_CHARS), at: Number(n.at) || 0 }))
      .slice(-MAX_NOTES);
  }

  // notes plus text, oldest first. { notes, added: note | null }. A near-duplicate is
  // skipped, except that a longer note replaces a shorter one it contains (it says
  // more): "The user is building a robot." -> "The user is building a robot called Ai-01."
  // When full, the oldest note goes.
  function add(notes, text, { at = Date.now(), id } = {}) {
    const said = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_CHARS);
    if (!normalize(said)) return { notes, added: null };
    const twin = notes.find((n) => similar(n.text, said));
    if (twin && normalize(said).length <= normalize(twin.text).length) return { notes, added: null };
    const note = { id: id || `${at.toString(36)}-${Math.random().toString(36).slice(2, 8)}`, text: said, at };
    const kept = notes.filter((n) => n !== twin);
    kept.push(note);
    return { notes: kept.slice(-MAX_NOTES), added: note };
  }

  const remove = (notes, id) => notes.filter((n) => n.id !== id);

  // The block for the system prompt, or '' when there is nothing to say.
  function promptBlock(notes) {
    if (!notes || !notes.length) return '';
    return `${HEADER}\n${notes.map((n) => `- ${n.text}`).join('\n')}`;
  }

  return { MAX_NOTES, MAX_CHARS, HEADER, normalize, similar, clean, add, remove, promptBlock };
});
