// The size a settings window opens at: what it asks for, but never larger than the
// part of the screen that windows may use (the work area: the screen minus the
// taskbar). A 860 px window on a 768 px laptop screen otherwise opens with its buttons
// below the edge. Loads with a <script> tag and with require().
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcWinSize = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MIN = 320; // never asked to open smaller than this, whatever the screen claims

  // want: { width, height }; area: { width, height } of the work area, or nothing known.
  function fit(want, area) {
    const side = (wanted, room) => {
      const limit = Number.isFinite(room) && room > 0 ? Math.max(MIN, Math.floor(room)) : Infinity;
      return Math.min(wanted, limit);
    };
    return { width: side(want.width, area && area.width), height: side(want.height, area && area.height) };
  }

  return { MIN, fit };
});
