// One click inside a ticked app (S33). The user asks for it with a picture of the window
// ("/screen click the Format menu"), the brain points at a spot (S31), a card shows the
// picture with the mark, and only the Click chip or "click it" clicks there, once. Pure
// logic, no Electron: main.js hands in the window helper's last line, the desk's ticked
// entries and the call that clicks. Loads with require() and with a <script> tag (after
// winctx.js, courier.js, screen.js and point.js).
//
// The promises it keeps:
// - Every floor is checked here before the system is asked to click, and again at the yes.
// - A refusal is a fixed sentence. It never carries a title, a path or a place.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./courier.js'), require('./screen.js'), require('./point.js'));
  else root.NpcClick = factory(root.NpcCourier, root.NpcScreen, root.NpcPoint);
})(typeof self !== 'undefined' ? self : this, function (Courier, FrontShot, Point) {
  const CORNER = Object.freeze({ width: 48, height: 32 }); // DIP: the usual close corner, a blunt floor

  const WHY = Object.freeze({
    off: 'Clicks are off. Tick Clicks in my tray menu first, then ask me again.',
    platform: 'Clicking is not supported on this computer yet.',
    quiet: "I'm being quiet, so I won't click.",
    desk: "I only click in an app that's ticked under Desk in my tray menu, so I didn't click.",
    outside: "That spot isn't inside the window, so I didn't click.",
    corner: "That's the corner where windows close, so I won't click there.",
    moved: 'The window moved or changed, so I clicked nothing. Ask me again.',
    unticked: "That app was unticked, changed or removed under Desk after I asked, so I didn't click.",
    gone: "That click isn't waiting any more (cancelled, replaced or 30 seconds passed), so I clicked nothing.",
    busy: 'A key or a mouse button was held down, so I clicked nothing. Ask me again.',
    admin: "That app runs as administrator, and I don't click there.",
    secret: "That's a password box, and I don't click in those.",
    unsure: "I couldn't tell whether that's a password box, so I didn't click.",
    failed: "I couldn't click there.",
    unknown: "I couldn't confirm the click. Check the app before trying again.",
    part: "I don't click from a part of the picture. Ask again and send the whole one.", // C3: the picture was boxed
  });

  // ---- which ticked app is it? ----
  const program = (path) => String(path || '').split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, '');
  // entries: the desk's, each app with exe: the program it starts (a shortcut's target). The
  // window helper reports the program's name only; the system call compares the whole path.
  const matches = (info, entry) => Boolean(info && entry) && entry.kind === 'app' && entry.on === true
    && program(entry.exe) !== '' && program(entry.exe) === program(info.exe);
  const entryFor = (info, entries) => (Array.isArray(entries) ? entries : []).find((e) => matches(info, e)) || null;

  // ---- may it click there? ----
  const inside = (p, r) => Boolean(p && r) && [p.x, p.y, r.x, r.y, r.width, r.height].every(Number.isFinite)
    && p.x >= r.x && p.y >= r.y && p.x < r.x + r.width && p.y < r.y + r.height;
  // info: the window in front now (WinCtx.parseLine); entry: the ticked app it should be;
  // point: 0 to 1 in the picture; crop: what the picture shows and frame: the whole window,
  // both in the desktop's DIPs. { ok: true, at: { x, y } } or { ok: false, why }.
  function allowClick({ on = false, supported = true, quiet = false, locked = false, ownPid = null, exclusions, info, entry, point, crop, frame } = {}) {
    const no = (why) => ({ ok: false, why });
    if (!supported) return no(WHY.platform);
    if (on !== true) return no(WHY.off);
    if (quiet) return no(WHY.quiet);
    const seen = FrontShot.allow(info, { locked, ownPid, ...(exclusions ? { exclusions } : {}) });
    if (!seen.ok) return no(seen.why);
    if (!matches(info, entry)) return no(WHY.desk);
    const spot = Point.fromReply({ point }, { screen: true });
    const at = spot && Point.toScreen(spot, crop);
    if (!inside(at, crop) || !inside(at, frame)) return no(WHY.outside);
    if (at.x >= frame.x + frame.width - CORNER.width && at.y < frame.y + CORNER.height) return no(WHY.corner);
    return { ok: true, at };
  }

  // The very same window, where it was: the window itself (hwnd), not only its program, since
  // two windows of one browser can lie exactly on top of each other.
  const sameWindow = (before, after) => Boolean(before && after) && Boolean(before.hwnd)
    && before.hwnd === after.hwnd && before.pid === after.pid && Point.stillThere(before, after);

  // ---- the offer ----
  // One at a time, 30 s, taken once, ids of its own (k1...). It holds the app's entry, the
  // window as it was, and the spot; none of that goes to a log or the bus.
  const createConfirm = (options = {}) => Courier.createConfirm({
    ...options, prefix: 'k',
    keep: ({ entry, seen, point }) => ({
      entryId: String(entry.id), name: String(entry.name), kind: String(entry.kind), path: String(entry.path), seen, point,
    }),
  });

  // ---- the yes ----
  // Only "click it". A plain yes, or the yes of another offer, is answered with HINT.
  const YES = /^click it(?:,? please)?[.!]*$/i;
  const NO = /^don['\u2019]?t click(?: it)?[.!]*$/i;
  const OTHER_YES = /^(?:send|open|bring|post)(?: it)?(?:,? please)?[.!]*$/i;
  const HINT = "Say 'click it' or press Click.";
  // 'yes' | 'no' | 'hint' | null (not an answer)
  function answer(text) {
    const t = String(text == null ? '' : text).trim();
    if (YES.test(t)) return 'yes';
    if (NO.test(t) || Courier.isNo(t)) return 'no';
    return Courier.isYes(t) || OTHER_YES.test(t) ? 'hint' : null;
  }

  const offerSpoken = (name) => `Click this in ${name}?`;
  const offerText = (name) => `${offerSpoken(name)} One click, at the mark. ${HINT}`;
  const done = (name) => `I clicked there once, in ${name}.`;

  // What the system call answered -> a sentence, or null when the click was delivered.
  const refused = (word) => (word === 'clicked' ? null : WHY[word] || WHY.failed);

  // What one click's outcome means, for the record, the bus, the log and Ai-01's words.
  // 'clicked' is a confirmed click (ok, no refusal sentence); a refusal word is a definite
  // no, each with its own sentence; 'unknown' means the click may or may not have happened,
  // so it is neither a success nor a refusal. say is null only for a confirmed click: main
  // adds the app name itself.
  const outcome = (word) => {
    const ok = word === 'clicked';
    return { ok, say: refused(word), log: ok ? 'clicked once' : word === 'unknown' ? 'unconfirmed' : 'not clicked' };
  };

  // ---- delivered, and for how long Ai-01 may say so ----
  // The record is the offer's id and a time, nothing else.
  const SAY_MS = 2 * 60 * 1000;
  const said = (record, now) => Boolean(record) && now - record.at >= 0 && now - record.at < SAY_MS;

  return { CORNER, WHY, HINT, SAY_MS, entryFor, matches, allowClick, sameWindow, createConfirm, answer, offerSpoken, offerText, done, refused, outcome, said };
});
