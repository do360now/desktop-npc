// Point at a spot in the picture of the front window (S31). The brain gives two fractions of
// the picture; here they are checked, turned into a place on the desktop, and the window is
// compared with how it was when the picture was taken. Nothing here moves the pointer
// or clicks; what may (S33) is in click.js. Pure logic, no Electron. Loads with require() and
// with a <script> tag.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcPoint = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const SLACK = 8; // px: each edge of the window may have moved by this much
  const MOVED = "The window moved, so I'm not pointing at it.";

  // S33: does the question ask for a click? "click the Format menu", "please click Save". Not
  // "where do I click", "don't click", "double-click it" or "click twice": there is one click.
  const CLICK_ASK = /^(?:(?:please|now|then|ok(?:ay)?|can you|could you|will you|would you)[,\s]+)*click\b(?![-\s]*(?:twice|and drag|and hold)\b)/i;
  const wantsClick = (question) => CLICK_ASK.test(String(question == null ? '' : question).trim());

  const fraction = (n) => typeof n === 'number' && n >= 0 && n <= 1; // NaN fails both

  // reply: the parsed object. screen: true only on a turn that carried a picture from S30.
  // { x, y }, each 0 to 1 in the picture's own width and height, or null. Nothing is
  // repaired: a spot that has to be guessed is no spot.
  function fromReply(reply, { screen = false } = {}) {
    const p = reply?.point;
    if (screen !== true || !p || typeof p !== 'object') return null;
    return fraction(p.x) && fraction(p.y) ? { x: p.x, y: p.y } : null;
  }

  // What part of the desktop the picture shows, in the units of screen.bounds. screen and cut
  // are what NpcScreen.crop() was given and gave. Scaling the picture changes no fraction.
  function area(screen, cut) {
    const b = screen?.bounds, t = screen?.thumb;
    if (!b || !t || !cut || !(b.width > 0 && b.height > 0 && t.width > 0 && t.height > 0)) return null;
    const sx = b.width / t.width, sy = b.height / t.height;
    return { x: b.x + cut.x * sx, y: b.y + cut.y * sy, width: cut.width * sx, height: cut.height * sy };
  }

  // crop: that area, in the desktop's DIP coordinates. Gives a whole pixel inside it, or null.
  function toScreen(point, crop) {
    if (!point || !crop) return null;
    const at = (start, size, f) => Math.round(start + f * Math.max(0, size - 1));
    return { x: at(crop.x, crop.width, point.x), y: at(crop.y, crop.height, point.y) };
  }

  // C3: the brain answered in fractions of the part it saw (the box). Turn those back into
  // fractions of the whole picture: box.x + point.x * (box.width - 1), over size.width - 1;
  // the same for y. null for anything invalid, also a size side of 1 or less.
  function fromBox(point, box, size) {
    if (!point || !box || !size) return null;
    if (!fraction(point.x) || !fraction(point.y)) return null;
    const fin = (n) => typeof n === 'number' && Number.isFinite(n);
    if (!fin(box.x) || !fin(box.y) || !fin(box.width) || !fin(box.height)) return null;
    if (box.x < 0 || box.y < 0 || box.width < 1 || box.height < 1) return null;
    if (!fin(size.width) || !fin(size.height) || size.width <= 1 || size.height <= 1) return null;
    return { x: (box.x + point.x * (box.width - 1)) / (size.width - 1), y: (box.y + point.y * (box.height - 1)) / (size.height - 1) };
  }

  const edges = (w) => {
    const r = w?.frame || w?.bounds;
    return r ? [r.x, r.y, r.x + r.width, r.y + r.height] : null;
  };
  const program = (w) => String(w?.exe || w?.app || '').toLowerCase(); // a Mac reports the app only
  // before, after: WinCtx.parseLine results (or their exe and bounds). The same program, not
  // minimized, and every edge within SLACK.
  function stillThere(before, after) {
    const a = edges(before), b = edges(after);
    if (!a || !b || after.minimized || !program(before) || program(before) !== program(after)) return false;
    return a.every((edge, i) => Math.abs(edge - b[i]) <= SLACK);
  }

  return { SLACK, MOVED, wantsClick, fromReply, fromBox, area, toScreen, stillThere };
});
