// Commands typed in Ai-01's text box: /look and /clip. Pure logic, loads with require()
// and with a <script> tag.
//
// parse(text) -> { command: 'look' | 'clip', question } or null for an ordinary message.
// clip(text) caps clipboard text and flags what looks like a secret, for the preview.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcCommands = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const CLIP_MAX = 4000; // characters of clipboard text sent at most
  const KEY_PREFIXES = ['sk-', 'ghp_', 'gho_', 'github_pat_', 'xox', 'AKIA'];

  // "/look what am I holding?" -> { command: 'look', question: 'what am I holding?' }
  function parse(text) {
    const m = /^\/(look|clip)(?:\s+([\s\S]*))?$/i.exec(String(text).trim());
    if (!m) return null;
    return { command: m[1].toLowerCase(), question: (m[2] || '').trim() };
  }

  // A key or token pasted by mistake: one that starts like a known key, or a long run
  // with no spaces at all.
  function looksSecret(text) {
    const t = String(text).trim();
    if (!t) return false;
    if (KEY_PREFIXES.some((p) => t.startsWith(p))) return true;
    if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(t)) return true;
    return t.length >= 32 && !/\s/.test(t);
  }

  // Clipboard text as it will be sent: { text, length, cut, secret }.
  // length is the original length; cut says it was shortened to CLIP_MAX.
  function clip(raw) {
    const full = String(raw ?? '');
    const text = full.slice(0, CLIP_MAX);
    return { text, length: full.length, cut: full.length > CLIP_MAX, secret: looksSecret(full) };
  }

  // What the preview chip says. Plain text; the overlay shows it in the bubble.
  function preview(c) {
    if (!c.text.trim()) return 'The clipboard has no text. Copy some text first, then try /clip again.';
    const n = (k) => k.toLocaleString('en-US');
    const size = c.cut ? `the first ${n(CLIP_MAX)} of ${n(c.length)} characters` : `${n(c.length)} character${c.length === 1 ? '' : 's'}`;
    const warn = c.secret ? ' It looks like a password or key: are you sure?' : '';
    return `Send clipboard (${size})?${warn} Enter sends, Esc cancels.`;
  }

  return { parse, looksSecret, clip, preview, CLIP_MAX };
});
