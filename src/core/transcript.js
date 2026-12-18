// Conversation export (S17): the conversation as Markdown or JSON. Text only: the
// record never holds pictures or clipboard text (S09), only a note that they were shared.
// entry: { at (ms), kind: 'typed' | 'heard' | 'tick' | 'back', said (what the user
// typed or said; '' for ticks and welcome-backs), shared ('picture' | 'clipboard' | 'screen' | ''),
// reply: { say, actions: [{ type, x, depth }], mood } }
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcTranscript = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const WARNING = 'This file contains your personal conversation with Ai-01.';
  const SHARED = { picture: 'showed a picture', clipboard: 'shared their clipboard', screen: 'showed one window' };
  const EVENT = { typed: 'You (typed)', heard: 'You (said)', tick: 'Ai-01 on its own', back: 'You came back' };

  const pad = (n) => String(n).padStart(2, '0');
  // Local time, sortable: 2026-12-12 14:05:09.
  function stamp(ms) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function actionText(a) {
    if (a.type === 'move') return `move to x ${round(a.x)}, depth ${round(a.depth)}`;
    return a.type;
  }
  const round = (v) => Math.round(Number(v) * 100) / 100;

  // Quiet ticks where Ai-01 neither spoke nor did anything are left out.
  const worthShowing = (e) => e.kind !== 'tick' || e.reply?.say || e.reply?.actions?.length;

  function toMarkdown(entries, { exportedAt = Date.now() } = {}) {
    const lines = ['# Conversation with Ai-01', '', `Exported ${stamp(exportedAt)}. ${WARNING}`, ''];
    for (const e of entries.filter(worthShowing)) {
      lines.push(`**${stamp(e.at)} · ${EVENT[e.kind] || e.kind}**`);
      if (e.said) lines.push(`> ${e.said.replace(/\n/g, '\n> ')}`);
      if (SHARED[e.shared]) lines.push(`> [${SHARED[e.shared]}]`);
      if (e.said || SHARED[e.shared]) lines.push(''); // or the next line would continue the quote
      const reply = e.reply || {};
      const acts = (reply.actions || []).map(actionText);
      const words = [reply.say, acts.length ? `[${acts.join(', ')}]` : ''].filter(Boolean).join(' ');
      if (words) lines.push(`Ai-01: ${words}`);
      lines.push('');
    }
    return lines.join('\n');
  }

  function toJson(entries, { exportedAt = Date.now() } = {}) {
    const turns = entries.filter(worthShowing).map((e) => ({
      at: new Date(e.at).toISOString(),
      event: e.kind,
      user: e.said || null,
      shared: e.shared || null,
      ai01: { say: e.reply?.say || '', actions: e.reply?.actions || [], mood: e.reply?.mood || 'neutral' },
    }));
    return `${JSON.stringify({ note: WARNING, exported: new Date(exportedAt).toISOString(), turns }, null, 2)}\n`;
  }

  return { WARNING, stamp, toMarkdown, toJson };
});
