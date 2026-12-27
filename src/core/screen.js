// Look at the front window (S30): "/screen" or "look at this" for one picture of the
// window in front. Pure logic, no Electron and no pixels: main.js hands in the window
// helper's last line and the function that captures. Loads with require() and with a
// <script> tag (after winctx.js and courier.js).
//
// The promises it keeps:
// - Only text the user typed or said can ask: every other event kind gives null.
// - preview() calls capture only when every check passes, and checks again after it.
// - A refusal is a fixed sentence. It never carries the window's title.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./winctx.js'), require('./courier.js'));
  else root.NpcScreen = factory(root.NpcWinCtx, root.NpcCourier);
})(typeof self !== 'undefined' ? self : this, function (WinCtx, Courier) {
  const MAX_EDGE = 1280; // the picture's long edge, at most
  const DEFAULT_QUESTION = 'What is this?';

  const WHY = Object.freeze({
    off: 'See the screen is off. Tick it in my tray menu first, then ask me again.',
    quiet: `I'm being quiet, so I won't look at your screen. Type "wake up" and ask again.`,
    locked: "The screen is locked, so I won't look.",
    none: "I can't tell which window is in front, so I didn't look. Click the window and ask me again.",
    minimized: 'That window is minimized, so there is nothing to look at.',
    shell: "That's the desktop, the taskbar or a system window, not an app. Click the window you mean and ask me again.",
    own: "That's one of my own windows, and I don't look at those. Click the window you mean and ask me again.",
    excluded: "That window is on your private list, so I won't look at it.",
    browser: "I can't tell whether that browser window is private, so I won't look at it.",
    call: "That looks like a video call, so I won't look at it.",
    blind: "My brain can't see pictures. Choose a model with vision in Brain settings, then try /screen again.",
    permission: "I'm not allowed to see the screen. Allow Ai-01 under Screen Recording in System Settings, Privacy & Security.",
    moved: "The window in front changed while I was looking, so I kept nothing. Ask me again.",
    changed: 'Another window is in front now, so I sent nothing. Ask me again.',
    gone: "That picture isn't waiting any more (cancelled, replaced or 30 seconds passed), so I sent nothing.",
    failed: "I couldn't take a picture of that window.",
  });

  // ---- what the user asked for ----
  // "/screen", "/screen what is this", "look at this", "look at this, the red button":
  // { command, question } or null. One line. After "look at this" a question needs a comma
  // or a colon, so "look at this please" stays an ordinary sentence.
  const COMMAND = /^\/screen(?:\s+(\S.*))?$/i;
  const WORDS = /^look at this(?:[.!?]*|\s*[,:]\s*(\S.*))$/i;
  function asks(event) {
    if (!event || (event.kind !== 'typed' && event.kind !== 'heard')) return null;
    const text = String(event.text == null ? '' : event.text);
    if (/[\r\n]/.test(text)) return null;
    let m = COMMAND.exec(text.trim());
    if (m) return { command: true, question: (m[1] || '').trim() };
    m = WORDS.exec(text.trim());
    return m ? { command: false, question: (m[1] || '').trim() } : null;
  }

  // ---- may this window be looked at? ----
  // Asking for a password or for permission: not shell windows by class, never an app to show.
  const SYSTEM_EXES = new Set(['consent', 'credentialuibroker', 'lockapp', 'logonui']);
  // Private windows are known by their title. A browser whose title is unknown (always, on
  // a Mac) might be one.
  const BROWSER = /\b(?:chrome|chromium|firefox|safari|edge|msedge|brave|opera|vivaldi|arc|tor browser|duckduckgo|librewolf|zen)\b/i;

  // info: a WinCtx.parseLine result, or null when the helper isn't running.
  // { ok: true, app } or { ok: false, why } with a sentence from WHY.
  function allow(info, { quiet = false, locked = false, ownPid = null, exclusions = WinCtx.DEFAULT_EXCLUSIONS } = {}) {
    const no = (why) => ({ ok: false, why: WHY[why] });
    if (quiet) return no('quiet');
    if (locked) return no('locked');
    if (!info || info.none) return no('none');
    if (ownPid !== null && info.pid === ownPid) return no('own');
    const exe = String(info.exe || '').toLowerCase().replace(/\.exe$/, '');
    if (info.shell || SYSTEM_EXES.has(exe)) return no('shell');
    if (info.minimized) return no('minimized');
    if (WinCtx.isExcluded(info, exclusions)) return no('excluded');
    if (WinCtx.inCall(info)) return no('call');
    if (!info.title && BROWSER.test(`${info.app || ''} ${exe}`)) return no('browser');
    const app = String(info.app || info.exe || '').slice(0, 60);
    return app ? { ok: true, app } : no('none');
  }

  const sameApp = (a, b) => Boolean(a && b) && a.pid === b.pid && a.app === b.app;
  const sameWindow = (a, b) => sameApp(a, b) && ['x', 'y', 'width', 'height'].every((k) => a.bounds?.[k] === b.bounds?.[k]);

  // ---- which part of the picture ----
  // screen: { bounds, thumb: { width, height } }, the monitor and the size of its picture;
  // window: its rectangle, in the same units as bounds. Gives { x, y, width, height } in
  // the picture's pixels, inside it, and out, the size to scale that to (maxEdge at most,
  // never larger). null: the window is not on that monitor, or there is no picture.
  function crop(screen, window, { maxEdge = MAX_EDGE } = {}) {
    const b = screen?.bounds, t = screen?.thumb;
    if (!b || !t || !window || !(b.width > 0 && b.height > 0 && t.width > 0 && t.height > 0)) return null;
    const left = Math.max(window.x, b.x), top = Math.max(window.y, b.y);
    const right = Math.min(window.x + window.width, b.x + b.width), bottom = Math.min(window.y + window.height, b.y + b.height);
    if (!(right > left && bottom > top)) return null;
    const sx = t.width / b.width, sy = t.height / b.height;
    // rounded inwards: nothing from next to the window
    const x = Math.ceil((left - b.x) * sx), y = Math.ceil((top - b.y) * sy);
    const width = Math.min(t.width, Math.floor((right - b.x) * sx)) - x, height = Math.min(t.height, Math.floor((bottom - b.y) * sy)) - y;
    if (width < 1 || height < 1) return null;
    const k = Math.min(1, maxEdge / Math.max(width, height));
    return { x, y, width, height, out: { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) } };
  }

  // ---- which part of the picture the user boxed (C3) ----
  // from, to: { x, y } fractions of the picture's own area; size: its natural { width, height }.
  // Fractions are first limited to 0..1. Gives whole pixels { x, y, width, height } inside the
  // picture and inside the drawn box: the smaller fraction's edge rounds up, the larger's rounds
  // down, so nothing outside the box is included. null when any number isn't finite, size isn't
  // positive whole numbers, or a side is under 32 pixels.
  function box(from, to, size) {
    const num = (n) => typeof n === 'number' && Number.isFinite(n);
    if (!from || !to || !size || !num(from.x) || !num(from.y) || !num(to.x) || !num(to.y)) return null;
    if (!Number.isInteger(size.width) || !Number.isInteger(size.height) || size.width <= 0 || size.height <= 0) return null;
    const x0 = Math.min(Math.max(from.x, 0), 1), x1 = Math.min(Math.max(to.x, 0), 1);
    const y0 = Math.min(Math.max(from.y, 0), 1), y1 = Math.min(Math.max(to.y, 0), 1);
    const x = Math.ceil(Math.min(x0, x1) * size.width);
    const right = Math.floor(Math.max(x0, x1) * size.width);
    const y = Math.ceil(Math.min(y0, y1) * size.height);
    const bottom = Math.floor(Math.max(y0, y1) * size.height);
    const width = right - x, height = bottom - y;
    return width >= 32 && height >= 32 ? { x, y, width, height } : null;
  }

  // ---- the one shot ----
  // front() -> the window now; state() -> allow's options now; canSee() and permitted()
  // may be async; capture(info) -> an image, or null; settle() waits until the helper has
  // looked again: it reports once a second, so what it said before the shot can be old.
  // Gives { ok: true, app, pid, image } or { ok: false, why }.
  async function preview({ front, state, canSee, permitted, capture, settle }) {
    const no = (why) => ({ ok: false, why });
    let verdict = allow(front(), state());
    if (!verdict.ok) return verdict;
    if (!(await permitted())) return no(WHY.permission);
    if (!(await canSee())) return no(WHY.blind);
    const info = front(); // asking the brain took a moment
    verdict = allow(info, state());
    if (!verdict.ok) return verdict;
    let image;
    try { image = await capture(info); } catch { image = null; }
    if (!image) return no(WHY.failed);
    await settle();
    const after = allow(front(), state());
    if (!after.ok) return after;
    if (!sameWindow(info, front())) return no(WHY.moved);
    return { ok: true, app: verdict.app, pid: info.pid, image };
  }

  // ---- the offer ----
  // One at a time, 30 s, taken once, with ids of its own (s1, s2...). It holds which app,
  // never the picture. seen (S31): { window, crop }, where the window was and what part of the
  // desktop the picture shows, so a reply can point at a spot in it.
  const createConfirm = (options = {}) => Courier.createConfirm({
    ...options, prefix: 's', keep: ({ app, pid, seen }) => ({ app: String(app), pid, ...(seen ? { seen } : {}) }),
  });
  // The yes: may it still be sent? null when it may, else why not.
  function refuseSend(offer, info, state) {
    if (!offer) return WHY.gone;
    const verdict = allow(info, state);
    if (!verdict.ok) return verdict.why;
    return sameApp(offer, { pid: info.pid, app: verdict.app }) ? null : WHY.changed;
  }

  const offerText = (app) => `${app}. Send this picture? Enter sends, Esc cancels.`;
  const OFFER_SPOKEN = 'Should I send this picture?'; // not the app's name: the voice may be a cloud one

  return {
    MAX_EDGE, DEFAULT_QUESTION, WHY, OFFER_SPOKEN,
    asks, allow, sameWindow, crop, box, preview, createConfirm, refuseSend, offerText,
  };
});
