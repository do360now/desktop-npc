// The foreground window, as the window helper reports it (S19): parsing its JSON lines,
// the full-screen rule, which display a rectangle is on, the cursor's 3-second dwell,
// the private-app list and the app line in the note. No Electron here, so it is tested
// in Node. Rectangles are { x, y, width, height }.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcWinCtx = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const TOLERANCE = 2; // px: a full-screen window may miss its monitor's edges by this much
  const DWELL_MS = 3000; // the cursor must stay on another display this long (helper off)
  const TITLE_MAX = 80;

  // The desktop, the taskbar and the task switcher cover a whole monitor without being
  // full-screen apps; these Windows class names are never ducked for (or followed).
  const SHELL_CLASSES = new Set(['Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd',
    'MultitaskingViewFrame', 'XamlExplorerHostIslandWindow', 'ForegroundStaging', 'LockScreenControllerProxyWindow']);

  // Password managers and private browser windows. An entry matches the app's name or
  // its program name (whole, any case) or appears anywhere in the window title.
  const DEFAULT_EXCLUSIONS = Object.freeze(['1Password', 'Bitwarden', 'KeePass', 'KeePassXC', 'LastPass',
    'Dashlane', 'Keeper', 'NordPass', 'Enpass', 'Proton Pass', 'RoboForm',
    'InPrivate', 'Incognito', 'Private Browsing']);

  const CALL_PATTERN = /zoom meeting|zoom workplace|microsoft teams|google meet|\bmeet - |webex|facetime|slack huddle/i;

  const rect = (a) => {
    if (Array.isArray(a) && a.length === 4 && a.every(Number.isFinite)) return { x: a[0], y: a[1], width: a[2], height: a[3] };
    if (a && [a.x, a.y, a.width, a.height].every(Number.isFinite)) return { x: a.x, y: a.y, width: a.width, height: a.height };
    return null;
  };

  // A window covers its whole monitor (allowing TOLERANCE px on each edge).
  function isFullscreen(bounds, monitor, tol = TOLERANCE) {
    const b = rect(bounds), m = rect(monitor);
    if (!b || !m || m.width <= 0 || m.height <= 0) return false;
    return Math.abs(b.x - m.x) <= tol && Math.abs(b.y - m.y) <= tol
      && Math.abs(b.x + b.width - (m.x + m.width)) <= tol && Math.abs(b.y + b.height - (m.y + m.height)) <= tol;
  }

  const clean = (s) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();

  // One line from the helper -> { none } | { pid, app, exe, title, cls, minimized, bounds,
  // monitorBounds, shell, fullscreen }, or null for anything that isn't a helper line.
  function parseLine(line) {
    let o;
    try { o = JSON.parse(String(line).trim()); } catch { return null; }
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    if (o.none) return { none: true };
    const bounds = rect(o.bounds), monitorBounds = rect(o.monitor);
    if (!bounds || !monitorBounds) return null;
    const exe = clean(o.exe);
    const info = {
      pid: Number.isFinite(o.pid) ? o.pid : null,
      exe,
      app: clean(o.app) || exe,
      title: clean(o.title),
      cls: clean(o.cls),
      minimized: Boolean(o.min),
      bounds, monitorBounds,
    };
    // the visible part, where the helper reports it (S30); bounds stays the full-screen rule's
    const frame = rect(o.frame);
    if (frame && frame.width > 0 && frame.height > 0) info.frame = frame;
    if (Number.isSafeInteger(o.hwnd) && o.hwnd > 0) info.hwnd = o.hwnd; // this very window (S33)
    info.shell = SHELL_CLASSES.has(info.cls);
    info.fullscreen = !info.shell && !info.minimized && isFullscreen(bounds, monitorBounds);
    return info;
  }

  // Area two rectangles share.
  function overlap(a, b) {
    const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
    return w > 0 && h > 0 ? w * h : 0;
  }

  // The display ({ id, bounds }) a rectangle is mostly on; none overlapping: the one whose
  // centre is nearest. null for no displays.
  function displayFor(displays, r) {
    r = rect(r);
    if (!r || !displays || !displays.length) return null;
    let best = null, bestArea = 0;
    for (const d of displays) {
      const area = overlap(rect(d.bounds), r);
      if (area > bestArea) { best = d; bestArea = area; }
    }
    if (best) return best;
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    const dist = (d) => { const b = rect(d.bounds); return (b.x + b.width / 2 - cx) ** 2 + (b.y + b.height / 2 - cy) ** 2; };
    return displays.reduce((a, b) => (dist(b) < dist(a) ? b : a));
  }

  // With the helper off: the cursor has to stay on another display for DWELL_MS.
  // update(displayId, nowMs) -> the id to move to, once, or null.
  function createDwell(dwellMs = DWELL_MS) {
    let current = null, candidate = null, since = 0;
    return {
      set(id) { current = id; candidate = null; },
      update(id, now) {
        if (id == null || id === current) { candidate = null; return null; }
        if (id !== candidate) { candidate = id; since = now; return null; }
        if (now - since < dwellMs) return null;
        current = id; candidate = null;
        return id;
      },
    };
  }

  // The user's list, from the settings box: one entry per line, trimmed, no duplicates.
  function normalizeExclusions(list) {
    const raw = Array.isArray(list) ? list : String(list == null ? '' : list).split(/\r?\n/);
    const seen = new Set(), out = [];
    for (const item of raw) {
      const entry = clean(item).slice(0, 60);
      if (!entry || seen.has(entry.toLowerCase())) continue;
      seen.add(entry.toLowerCase());
      out.push(entry);
      if (out.length >= 100) break;
    }
    return out;
  }

  function isExcluded(info, exclusions = DEFAULT_EXCLUSIONS) {
    if (!info) return false;
    const app = (info.app || '').toLowerCase(), exe = (info.exe || '').toLowerCase().replace(/\.exe$/, '');
    const title = (info.title || '').toLowerCase();
    return normalizeExclusions(exclusions).some((e) => {
      const k = e.toLowerCase();
      return k === app || k.replace(/\.exe$/, '') === exe || (title && title.includes(k));
    });
  }

  const inCall = (info) => Boolean(info) && CALL_PATTERN.test(`${info.app || ''} ${info.title || ''}`);

  // What goes in the note: app: Code, window: "brain.js - desktop-npc". The title is cut to
  // TITLE_MAX characters, double quotes become single; withTitle false (the Mac) gives the
  // app only. Excluded apps: app: (private). Nothing known: ''.
  function contextNote(info, { exclusions = DEFAULT_EXCLUSIONS, withTitle = true } = {}) {
    if (!info || info.none || info.shell) return '';
    if (isExcluded(info, exclusions)) return 'app: (private)';
    const app = (info.app || info.exe || '').replace(/"/g, "'").slice(0, 60);
    if (!app) return '';
    let line = `app: ${app}`;
    let title = withTitle ? (info.title || '').replace(/"/g, "'") : '';
    if (title) {
      if (title.length > TITLE_MAX) title = `${title.slice(0, TITLE_MAX - 1)}…`;
      line += `, window: "${title}"`;
    }
    if (inCall(info)) line += ' (video call app)';
    return line;
  }

  return { TOLERANCE, DWELL_MS, TITLE_MAX, SHELL_CLASSES, DEFAULT_EXCLUSIONS, isFullscreen, parseLine, overlap, displayFor, createDwell, normalizeExclusions, isExcluded, inCall, contextNote };
});
