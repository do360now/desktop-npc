// Which build this is: the version plus the commit it was made from. A packaged app has
// no .git, so `npm run dist` writes the commit into build/build.json first
// (scripts/stamp-build.mjs) and the app reads it back; from a checkout the app asks git.
// Two installers with the same version number can then still be told apart.
// Loads with a <script> tag and with require().
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcBuildId = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const COMMIT = /^[0-9a-f]{7,40}$/;

  // From git's own output: `git rev-parse --short HEAD` and `git status --porcelain`.
  // Returns { commit, dirty, built } or null when the first isn't a commit.
  function make(revParseOut, statusOut, now = new Date()) {
    const commit = String(revParseOut || '').trim().toLowerCase();
    if (!COMMIT.test(commit)) return null;
    return { commit, dirty: String(statusOut || '').trim() !== '', built: now.toISOString() };
  }

  // Whatever was read from build.json, or made above: the same shape, or null.
  function clean(info) {
    if (!info || typeof info !== 'object') return null;
    const commit = String(info.commit || '').trim().toLowerCase();
    if (!COMMIT.test(commit)) return null;
    return { commit, dirty: Boolean(info.dirty), built: typeof info.built === 'string' ? info.built : '' };
  }

  // "0.9.0, commit 1a2b3c4" · "0.9.0, commit 1a2b3c4 with uncommitted changes" ·
  // "0.9.0, commit unknown"
  function describe(version, info) {
    const c = clean(info);
    if (!c) return `${version}, commit unknown`;
    return `${version}, commit ${c.commit}${c.dirty ? ' with uncommitted changes' : ''}`;
  }

  return { make, clean, describe };
});
