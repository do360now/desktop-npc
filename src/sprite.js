// Ai-01's pixel art (a small humanoid robot), drawn procedurally into a raw RGBA buffer so the same code
// runs in the renderer (canvas) and in Node (tray icon, installer icon).
//
// S20b: drawn at twice the old resolution (64x80). The layout is still written in the old
// 32x40 units; each unit becomes a 2x2 block, then detail passes work in hi-res pixels:
// bevels and chamfered corners on every part, a 1-px outline, and hand-placed detail
// (lens glass, chevron, rivets, vents, props). draw(pose, 1) gives the old 32x40 art,
// for 16-px icons.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcSprite = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const RES = 2; // hi-res pixels per layout unit
  const W1 = 32, H1 = 40; // layout units
  const W = W1 * RES;
  const H = H1 * RES;
  const FOOT = 39; // layout: first row below the feet
  const FOOT_Y = H - 1; // hi-res: the outline row under the soles
  const CHAR_H = 65; // hi-res, raised claw aside: head top to the bottom row
  const SEAT_U = 4; // layout units the body sits lower when seated
  const SEAT = SEAT_U * RES;

  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const C = {
    outline: hex('#0c0d12'),
    dark: hex('#3a3d49'),
    darkHi: hex('#5a5e6d'),
    darkLo: hex('#24262e'),
    silver: hex('#b7c3cf'),
    silverHi: hex('#eaf1f7'),
    silverLo: hex('#7d8996'),
    lens: hex('#35dfe6'),
    lensHi: hex('#d4ffff'),
    lensLo: hex('#14808a'),
    red: hex('#e23a40'),
    redLo: hex('#93222a'),
    redHi: hex('#ff9a8c'),
  };
  const WHITE = [255, 255, 255];

  // Lens colours by brain health (pose.status.health): ok is the usual cyan,
  // limited (backing off) is dimmed, offline (not responding) is amber.
  const LENS = {
    ok: { lens: C.lens, hi: C.lensHi, lo: C.lensLo },
    limited: { lens: hex('#2a9ba1'), hi: hex('#86c9cc'), lo: hex('#0f565d') },
    offline: { lens: hex('#ffad33'), hi: hex('#ffe3a6'), lo: hex('#a35f0e') },
  };
  const clampLook = (v) => Math.max(-1, Math.min(1, Math.round(v || 0)));
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const STEPS = 8; // status.t runs 0..STEPS-1; the renderer quantises time to it
  const SWEEP = [0, 1, 2, 3, 3, 2, 1, 0]; // thinking: the scan line goes there and back

  // Bevel tones (hi-res): the lit top-left edge and the shaded bottom-right edge of a part.
  const key = (c) => (c[0] << 16) | (c[1] << 8) | c[2];
  const TONE = new Map([
    [key(C.dark), { hi: C.darkHi, lo: C.darkLo }],
    [key(C.darkHi), { hi: mix(C.darkHi, C.silverLo, 0.4), lo: C.dark }],
    [key(C.darkLo), { hi: C.dark, lo: mix(C.darkLo, C.outline, 0.55) }],
    [key(C.silver), { hi: C.silverHi, lo: C.silverLo }],
    [key(C.silverHi), { hi: mix(C.silverHi, WHITE, 0.6), lo: C.silver }],
    [key(C.silverLo), { hi: C.silver, lo: mix(C.silverLo, C.darkHi, 0.5) }],
  ]);

  // The scope light: without a status it is plain red (icons, the README picture).
  // With one, it is unlit while the microphone and camera are off, and glows, with a
  // soft halo and a slow breathing brightness, while either is on.
  // Returns { light, halo }; null means leave the housing as it is.
  function scope(status, back) {
    if (!status) return { light: back ? null : C.red, halo: null };
    if (!status.sensing) return { light: back ? null : mix(C.redLo, C.darkHi, 0.45), halo: null };
    const breath = (1 - Math.cos((2 * Math.PI * (status.t || 0)) / STEPS)) / 2;
    return { light: mix(C.red, C.redHi, 0.2 + 0.7 * breath), halo: mix(C.darkHi, C.red, 0.35 + 0.3 * breath), lit: true };
  }
  function drawScope(g, s, x, y, haloX) {
    g.flat();
    if (s.halo) g.px(haloX, y, s.halo);
    if (s.light) g.px(x, y, s.light);
    if (g.D && s.lit) g.hp(x * 2, y * 2, mix(s.light, WHITE, 0.5)); // a glint on the glowing light
  }

  // Moods (S16) shape the lens; status sets its colour; lensGlow its brightness.
  const MOODS = ['neutral', 'happy', 'curious', 'sleepy', 'surprised', 'concerned'];
  // Where the lens sits for a mood, from its neutral rectangle and its housing.
  function lensBox(mood, box, housing) {
    if (mood === 'surprised') return { x: housing.x, y: housing.y, w: housing.w, h: box.h + 1 }; // wide open
    if (mood === 'curious') return { ...box, y: box.y - 1, h: box.h + 1 }; // a little bigger
    return box;
  }

  // The lens rectangle (x, y, w, h, layout units), in the health colours, with the
  // thinking scan line, then cut to the mood's shape. hiAt: the column of the highlight.
  function lens(g, p, x, y, w, h, hiAt = x) {
    const status = p.status || {};
    let L = LENS[status.health] || LENS.ok;
    if (p.dim) L = { lens: mix(L.lens, L.lo, 0.45), hi: mix(L.hi, L.lens, 0.5), lo: L.lo };
    // talking: a flash per syllable; with a real voice (S14) lensGlow 0..1 follows its loudness
    const lit = typeof p.lensGlow === 'number' ? mix(L.lens, L.hi, Math.min(1, Math.max(0, p.lensGlow))) : p.mouth ? L.hi : L.lens;
    g.flat();
    if (g.D) { lensHi(g, p, L, lit, x, y, w, h, hiAt); return; }
    if (p.blink) { g.rect(x + (w > 2 ? 0 : 1), y + 1, w > 2 ? w : 1, 1, L.lo); return; }
    g.rect(x, y, w, h, lit);
    if (w > 2) g.rect(x + 1, y + 1, w - 2, 1, L.lo); else g.px(x + 1, y + h - 1, L.lo);
    g.px(hiAt, y, L.hi);
    if (status.thinking) {
      const col = Math.min(w - 1, Math.floor((SWEEP[(status.t || 0) % STEPS] * w) / 4));
      g.rect(x + col, y, 1, h, L.hi);
    }
    const shut = C.darkLo, lid = C.darkHi;
    if (p.mood === 'happy') { // narrowed from below into an arch
      g.rect(x, y + h - 1, w, 1, shut);
      if (w > 2) g.rect(x + 1, y + h - 2, w - 2, 1, shut); else g.px(x, y + h - 2, shut);
    } else if (p.mood === 'concerned') { // a slanted lid from above
      g.rect(x, y, w, 1, lid);
      g.px(w > 2 ? x : x + 1, y + 1, lid);
    } else if (p.mood === 'sleepy') { // half closed
      g.rect(x, y, w, h - 1, lid);
      g.rect(x, y + h - 2, w, 1, C.outline);
    }
  }

  // The hi-res lens: glass with rounded corners, shaded bottom and right, an iris ring
  // on the front, a glint, and mood lids with smooth steps.
  function lensHi(g, p, L, lit, x, y, w, h, hiAt) {
    const X = Math.round(x * 2), Y = Math.round(y * 2), Wd = w * 2, Ht = h * 2;
    const status = p.status || {};
    if (p.blink) { // a thin line where the lens was, in the middle
      g.hrect(w > 2 ? X : X + 1, Y + (Ht >> 1) - 1, w > 2 ? Wd : 2, 2, L.lo);
      return;
    }
    g.hrect(X, Y, Wd, Ht, lit);
    g.hrect(X + 1, Y + Ht - 1, Wd - 1, 1, L.lo); // glass depth: bottom and right
    g.hrect(X + Wd - 1, Y + 1, 1, Ht - 1, L.lo);
    if (Wd >= 8 && Ht >= 6) { // the iris ring, centred
      const rw = Wd >> 1, rh = Ht - 2, rx = X + ((Wd - rw) >> 1), ry = Y + 1;
      g.hrect(rx, ry, rw, 1, L.lo); g.hrect(rx, ry + rh - 1, rw, 1, L.lo);
      g.hrect(rx, ry, 1, rh, L.lo); g.hrect(rx + rw - 1, ry, 1, rh, L.lo);
    }
    if (status.thinking) {
      const col = Math.round((SWEEP[(status.t || 0) % STEPS] * (Wd - 2)) / 3);
      g.hrect(X + col, Y, 2, Ht, L.hi);
    }
    // the glint, at the top corner on the highlight's side
    const right = hiAt > x;
    const gx = right ? X + Wd - 2 : X + 1;
    g.hp(gx, Y + 1, mix(L.hi, WHITE, 0.6));
    g.hp(gx + (right ? -1 : 1), Y + 1, L.hi);
    g.hp(gx, Y + 2, L.hi);
    // round the corners into the housing
    for (const [cx, cy] of [[X, Y], [X + Wd - 1, Y], [X, Y + Ht - 1], [X + Wd - 1, Y + Ht - 1]]) g.hp(cx, cy, C.darkLo);

    const shut = C.darkLo, lid = C.darkHi;
    if (p.mood === 'happy') { // an arch from below: ^
      for (let k = 0; k < 3 && Wd - 2 * k > 0; k++) g.hrect(X + k, Y + Ht - 1 - k, Wd - 2 * k, 1, shut);
    } else if (p.mood === 'concerned') { // a lid slanting down toward the back of the head
      const n = Ht >> 1;
      for (let k = 0; k <= n; k++) {
        const cw = Math.round((Wd * (n + 1 - k)) / (n + 1));
        g.hrect(X, Y + k, cw, 1, lid);
        if (cw > 0) g.hp(X + cw - 1, Y + k, C.darkLo); // the lid's edge
      }
    } else if (p.mood === 'sleepy') { // half closed, the lid's edge dark
      g.hrect(X, Y, Wd, Ht - 2, lid);
      g.hrect(X, Y + Ht - 3, Wd, 1, C.outline);
      g.hrect(X, Y, Wd, 1, mix(lid, C.silverLo, 0.4));
    }
  }

  // Props (S18): small things held in the claw, in front of the body, each with its own
  // outline ring so it reads against the torso. f face, e edge, l shade, k ink, r red.
  // PROPS1 is the old 32x40 art; PROPS2 the hi-res art.
  const PROPS1 = {
    clock: ['r...r', '.eee.', 'efkfe', 'efkke', 'efffe', '.eee.'], // a little alarm clock (reminders)
    envelope: ['lffffl', 'flfflf', 'ffrrff', 'ffffff'], // a sealed letter (S22: messages from agents)
  };
  const PROPS2 = {
    clock: [
      '.rr.....rr.',
      'rrr.....rrr',
      '.rreeeeerr.',
      '.efffkfffe.',
      'effffkffffe',
      'effffkffffe',
      'effffkkkffe',
      'efffffffffl',
      '.effffffll.',
      '..eelllll..',
      '.l.......l.',
    ],
    envelope: [
      'lffffffffffl',
      'fllffffffllf',
      'fffllffllfff',
      'ffffllllffff',
      'fffffrrfffff',
      'ffffrrrrffff',
      'fffffrrfffff',
      'eeeeeeeeeeel',
    ],
  };
  const PROP_INK = { f: C.silverHi, e: C.silver, l: C.silverLo, k: C.outline, r: C.red };
  // Draws the prop with its top-left at hi-res (X, Y). At hi-res the ring is drawn only
  // over the body: the outline pass rings it where it stands against nothing.
  function drawProp(g, rows, X, Y) {
    g.flat();
    const at = (i, j) => j >= 0 && j < rows.length && i >= 0 && i < rows[j].length && rows[j][i] !== '.';
    for (let j = -1; j <= rows.length; j++) {
      for (let i = -1; i <= rows[0].length; i++) {
        if (at(i, j) || !(at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1))) continue;
        if (!g.D || g.solid(X + i, Y + j)) g.hp(X + i, Y + j, C.outline);
      }
    }
    rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') g.hp(X + i, Y + j, PROP_INK[ch]); }));
  }
  const propArt = (g, kind) => (g.D ? PROPS2 : PROPS1)[kind];

  // A canvas in layout units (rect, px, rows) and hi-res pixels (hp, hrect). Every pixel
  // remembers the part it belongs to (newPart), for the bevel pass; part 0 is flat detail
  // (lens, lights, emblem, rivets, props), never bevelled and invisible to its neighbours.
  // An inset part (a housing, a hatch) is shaded the other way round and doesn't edge
  // the part it sits in.
  function makeCanvas(res) {
    const w = W1 * res, h = H1 * res;
    const buf = new Uint8ClampedArray(w * h * 4);
    const part = new Uint16Array(w * h);
    const inset = [false];
    let cur = 0;
    const hp = (x, y, c) => {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const i = y * w + x;
      buf[i * 4] = c[0]; buf[i * 4 + 1] = c[1]; buf[i * 4 + 2] = c[2]; buf[i * 4 + 3] = 255;
      part[i] = cur;
    };
    const hrect = (x, y, ww, hh, c) => {
      for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) hp(x + i, y + j, c);
    };
    const rect = (x, y, ww, hh, c) => {
      const x0 = Math.round(x * res), y0 = Math.round(y * res);
      hrect(x0, y0, Math.round((x + ww) * res) - x0, Math.round((y + hh) * res) - y0, c);
    };
    const px = (x, y, c) => (res === 1 ? rect(Math.round(x), Math.round(y), 1, 1, c) : rect(x, y, 1, 1, c));
    // rows of the given widths, centred on cx
    const rows = (cx, y, widths, c) => {
      widths.forEach((ww, j) => rect(cx - ww / 2, y + j, ww, 1, c));
    };
    const newPart = (opts = {}) => { inset.push(!!opts.inset); cur = inset.length - 1; };
    const flat = () => { cur = 0; };
    const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && buf[(y * w + x) * 4 + 3] === 255;
    return { res, D: res > 1, w, h, buf, part, inset, hp, hrect, rect, px, rows, newPart, flat, solid };
  }

  // ---- hi-res passes ----
  // Bevels: a part's pixels along its top and left edges take the lit tone, along its
  // bottom and right edges the shaded tone. Chamfers: a part's outer corner pixel, where
  // nothing is above or below and nothing beside it, is cut off.
  function shade(g) {
    const { w, h, buf, part, inset, solid } = g;
    const changes = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x, p = part[i];
        if (!p || buf[i * 4 + 3] !== 255) continue;
        const ins = inset[p];
        // 0: same surface; 1: another part; 2: nothing there
        const other = (xx, yy) => {
          if (!solid(xx, yy)) return 2;
          const q = part[yy * w + xx];
          if (q === p || q === 0) return 0;
          if (!ins && inset[q]) return 0;
          return 1;
        };
        const u = other(x, y - 1), d = other(x, y + 1), l = other(x - 1, y), r = other(x + 1, y);
        if (!ins) {
          const same = (xx, yy) => solid(xx, yy) && part[yy * w + xx] === p;
          let cut = false;
          for (const [vy, hx] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
            if ((vy < 0 ? u : d) !== 2 || (hx < 0 ? l : r) !== 2) continue;
            if (same(x - hx, y) && same(x - 2 * hx, y) && same(x, y - vy) && same(x, y - 2 * vy)) cut = true;
          }
          if (cut) { changes.push([i, null]); continue; }
        }
        let score = (u ? 1 : 0) + (l ? 1 : 0) - (d ? 1 : 0) - (r ? 1 : 0);
        if (ins) score = -score;
        if (!score) continue;
        const t = TONE.get((buf[i * 4] << 16) | (buf[i * 4 + 1] << 8) | buf[i * 4 + 2]);
        if (t) changes.push([i, score > 0 ? t.hi : t.lo]);
      }
    }
    for (const [i, c] of changes) {
      if (!c) { buf[i * 4 + 3] = 0; part[i] = 0; continue; }
      buf[i * 4] = c[0]; buf[i * 4 + 1] = c[1]; buf[i * 4 + 2] = c[2];
    }
  }

  // ---- front and back ----
  function legsFront(g, top, liftL, liftR, spread, dx = 0, seated = false) {
    const leg = (x, lift, footX) => {
      const bottom = FOOT - lift;
      g.newPart();
      g.rect(x, top, 4, bottom - 3 - top, C.dark);
      g.rect(x + 3, top, 1, bottom - 3 - top, C.darkLo);
      g.rect(x, top + 1, 4, 1, C.darkHi); // knee joint
      g.newPart();
      g.rect(x + 1, bottom - 6, 2, 2, C.silver); // shin plate
      g.newPart();
      g.rect(footX, bottom - 3, 7, 3, C.dark);
      g.rect(footX, bottom - 1, 7, 1, C.silverLo); // sole rim
      g.newPart();
      g.rect(footX + 2, bottom - 3, 3, 2, C.silver); // toe plate
      g.rect(footX + 2, bottom - 3, 3, 1, C.silverHi);
      if (g.D) { // ankle bolts and a seam across the sole
        g.flat();
        g.hp(footX * 2 + 1, (bottom - 3) * 2 + 2, C.darkHi);
        g.hp(footX * 2 + 12, (bottom - 3) * 2 + 2, C.darkLo);
      }
      if (seated) { // thighs coming toward us: knees as wide caps
        g.newPart();
        g.rect(x - 1, top, 6, 2, C.dark);
        g.rect(x, top, 4, 1, C.darkHi);
      }
    };
    leg(10 - spread + dx, liftL, 8 - spread + dx);
    leg(18 + spread + dx, liftR, 17 + spread + dx);
  }

  function drawFront(g, p, back) {
    const f = p.frame, D = g.D;
    const bob = p.jumping || p.held ? 0 : p.walking ? (f % 2 ? -1 : 0) : p.breathe ? (D ? -0.5 : -1) : 0;
    const y0 = 7 + bob + (p.seated ? SEAT_U : 0) - (p.jolt ? 2 : 0);

    if (p.held) legsFront(g, y0 + 20, 0, 0, -1, p.sway || 0); // dangling, feet together
    else if (p.seated) legsFront(g, y0 + 20, 0, 0, 1, 0, true);
    else if (p.jumping) legsFront(g, y0 + 20, 3, 3, 1);
    else if (p.walking) legsFront(g, y0 + 20, f === 0 ? 2 : 0, f === 2 ? 2 : 0, 0);
    else legsFront(g, y0 + 20, 0, 0, 0);

    // arms: dark shoulder and upper arm, silver forearm, dark claw with two fingers
    const swing = p.walking ? (f === 0 ? 1 : f === 2 ? -1 : 0) : 0;
    const shoulder = (x) => {
      g.newPart(); g.rect(x, y0 + 8, 3, 3, C.darkHi);
      if (D) { g.flat(); g.hp(x * 2 + 2, y0 * 2 + 18, C.silverLo); g.hp(x * 2 + 3, y0 * 2 + 18, C.silverLo); }
    };
    const arm = (x, dy) => {
      shoulder(x);
      g.newPart(); g.rect(x, y0 + 11, 3, 3 + dy, C.dark);
      g.newPart();
      g.rect(x, y0 + 14 + dy, 3, 3, C.silver);
      g.rect(x, y0 + 14 + dy, 1, 3, C.silverHi);
      g.newPart();
      g.rect(x, y0 + 17 + dy, 3, 2, C.darkLo);
      g.px(x + 1, y0 + 18 + dy, C.outline);
    };
    const armUp = (x, out, wob) => {
      shoulder(x);
      g.newPart(); g.rect(x + out, y0 + 6, 3, 3, C.dark);
      g.newPart();
      g.rect(x + out * 2 + wob, y0 + 2, 3, 4, C.silver);
      g.rect(x + out * 2 + wob, y0 + 2, 1, 4, C.silverHi);
      g.newPart();
      g.rect(x + out * 2 + wob, y0 - 1, 3, 3, C.darkLo);
      g.px(x + out * 2 + wob + 1, y0 - 1, C.outline);
    };
    // holding a prop: the left arm (screen right) bends forward; claw and prop come after the torso
    const holdArm = (x) => {
      shoulder(x);
      g.newPart(); g.rect(x, y0 + 11, 3, 2, C.dark);
    };
    const prop = PROPS1[p.prop] ? p.prop : null;
    if (p.jumping || p.held) { armUp(5, -1, 0); if (prop) holdArm(24); else armUp(24, 1, 0); }
    else {
      arm(5, swing);
      if (prop) holdArm(24);
      else if (p.waving) armUp(24, 1, f % 2);
      else arm(24, -swing);
    }

    // pelvis
    g.newPart();
    g.rect(10, y0 + 18, 12, 2, C.darkLo);
    g.newPart();
    g.rect(12, y0 + 18, 8, 3, C.silver);
    g.rect(12, y0 + 18, 8, 1, C.silverHi);
    g.newPart({ inset: true });
    g.rect(15, y0 + 19, 2, 2, C.darkLo);

    // torso: dark box with silver side plates
    g.newPart();
    g.rect(8, y0 + 8, 16, 10, C.dark);
    g.rect(8, y0 + 8, 16, 1, C.darkHi);
    g.rect(8, y0 + 17, 16, 1, C.darkLo);
    for (const x of [8, 22]) {
      g.newPart();
      g.rect(x, y0 + 9, 2, 8, C.silver);
      g.rect(x, y0 + 9, 1, 8, x === 8 ? C.silverHi : C.silverLo);
      if (D) { // two rivets on each plate
        g.flat();
        const rx = x * 2 + (x === 8 ? 2 : 1);
        g.hp(rx, (y0 + 9) * 2 + 2, C.silverLo); g.hp(rx, (y0 + 17) * 2 - 3, C.silverLo);
      }
    }
    if (!back) {
      g.flat();
      if (D) chevron(g, 32, (y0 + 10) * 2);
      else {
        g.rows(16, y0 + 10, [2, 4, 6], C.red); // chest emblem
        g.rect(13, y0 + 12, 6, 1, C.redLo);
        g.px(15, y0 + 12, C.dark); g.px(16, y0 + 12, C.dark);
      }
      g.newPart(); // the vent bar under the emblem
      g.rect(12, y0 + 14, 8, 1, C.silver);
      g.rect(13, y0 + 15, 6, 1, C.silverLo);
      if (D) { g.flat(); for (let vx = 27; vx <= 37; vx += 2) g.hp(vx, (y0 + 15) * 2, C.darkHi); }
    } else {
      g.newPart({ inset: true });
      g.rect(12, y0 + 10, 8, 6, C.darkHi); // battery hatch
      g.rect(12, y0 + 15, 8, 1, C.darkLo);
      g.flat();
      if (D) { // screws, and a ridged grip
        for (const sx of [26, 37]) g.hp(sx, (y0 + 11) * 2, C.silver), g.hp(sx, (y0 + 15) * 2 - 1, C.silverLo);
        for (let ry = (y0 + 12) * 2; ry <= (y0 + 14) * 2; ry += 2) g.hrect(29, ry, 6, 1, C.dark);
      } else { g.px(13, y0 + 11, C.silver); g.px(18, y0 + 11, C.silver); }
    }

    // neck and head: one big camera lens, with a small red scope on the side.
    // Curious cocks the head a pixel toward the scope.
    g.newPart();
    g.rect(14, y0 + 7, 4, 1, C.darkLo);
    if (D) { g.flat(); for (const nx of [29, 31, 33]) g.hp(nx, (y0 + 7) * 2, C.darkHi); }
    const hx = p.mood === 'curious' ? (back ? -1 : 1) : 0;
    g.newPart();
    g.rect(12 + hx, y0, 8, 7, C.dark);
    g.rect(12 + hx, y0, 8, 1, C.darkHi);
    g.rect(19 + hx, y0 + 1, 1, 6, C.darkLo);
    const scopeX = (back ? 9 : 20) + hx;
    g.newPart();
    g.rect(scopeX, y0 + 1, 3, 3, C.darkHi);
    g.rect(scopeX, y0 + 3, 3, 1, C.darkLo);
    const sc = scope(p.status, back);
    if (!back) {
      drawScope(g, sc, 21 + hx, y0 + 2, 22 + hx);
      const housing = { x: 13 + hx, y: y0 + 1, w: 6, h: 5 };
      g.newPart({ inset: true });
      g.rect(housing.x, housing.y, housing.w, housing.h, C.darkLo);
      const b = lensBox(p.mood, { x: 14 + hx, y: y0 + 2, w: 4, h: 3 }, housing);
      if (b.w < housing.w) b.x += clampLook(p.look); // glance: the lens slides in its housing
      lens(g, p, b.x, b.y, b.w, b.h);
    } else {
      drawScope(g, sc, 10 + hx, y0 + 2, 9 + hx); // only the sensing light shows from behind
      g.newPart({ inset: true });
      g.rect(14 + hx, y0 + 2, 4, 1, C.darkLo);
      g.newPart({ inset: true });
      g.rect(14 + hx, y0 + 4, 4, 1, C.darkLo);
      if (D) { g.flat(); g.hp((12 + hx) * 2 + 3, y0 * 2 + 12, C.darkHi); g.hp((12 + hx) * 2 + 12, y0 * 2 + 12, C.darkHi); }
    }

    // the prop, held up in front of the body (hidden by it from behind)
    if (prop && !back) {
      const rows = propArt(g, prop);
      drawProp(g, rows, 24 * g.res - rows[0].length, Math.round((y0 + 15) * g.res) - rows.length);
      g.newPart();
      g.rect(24, y0 + 12, 2, 3, C.darkLo); // the claw gripping its side
    }
  }

  // The chest chevron at hi-res: a ^ pointing up, lit on its left edge, shaded underneath.
  function chevron(g, cx, y) {
    for (let j = 0; j < 6; j++) {
      const half = j + 1, gap = j >= 3 ? j - 2 : 0;
      for (let i = -half; i < half; i++) {
        if (i >= -gap && i < gap) continue;
        const c = j === 5 ? C.redLo : i === -half || (gap && i === gap) ? C.redHi : C.red;
        g.hp(cx + i, y + j, c);
      }
    }
  }

  // ---- side (drawn facing right, mirrored for left) ----
  function drawSide(g, p) {
    const f = p.frame, D = g.D;
    const bob = p.jumping || p.held ? 0 : p.walking ? (f % 2 ? -1 : 0) : p.breathe ? (D ? -0.5 : -1) : 0;
    const y0 = 7 + bob + (p.seated ? SEAT_U : 0) - (p.jolt ? 2 : 0);
    const top = y0 + 20;

    const leg = (x, lift, far) => {
      const bottom = FOOT - lift;
      g.newPart();
      g.rect(x, top, 5, bottom - 3 - top, far ? C.darkLo : C.dark);
      if (!far) g.rect(x, top + 1, 5, 1, C.darkHi);
      g.newPart();
      g.rect(x - 1, bottom - 3, 9, 3, far ? C.darkLo : C.dark);
      if (!far) g.rect(x - 1, bottom - 1, 9, 1, C.silverLo);
      g.newPart();
      g.rect(x + 5, bottom - 3, 3, 2, far ? C.silverLo : C.silver);
      if (far) return;
      g.rect(x + 5, bottom - 3, 3, 1, C.silverHi);
      g.newPart();
      g.rect(x + 1, bottom - 6, 3, 2, C.silver);
      if (D) { g.flat(); g.hp(x * 2 + 1, (bottom - 2) * 2, C.darkHi); }
    };
    // seated: thigh forward from the hip, shin down to the foot
    const sitLeg = (x, far) => {
      const body = far ? C.darkLo : C.dark;
      g.newPart();
      g.rect(x, top - 1, 8, 3, body);
      g.newPart();
      g.rect(x + 5, top + 2, 4, FOOT - 3 - top - 2, body);
      g.newPart();
      g.rect(x + 4, FOOT - 3, 9, 3, body);
      if (!far) g.rect(x + 4, FOOT - 1, 9, 1, C.silverLo);
      g.newPart();
      g.rect(x + 10, FOOT - 3, 3, 2, far ? C.silverLo : C.silver);
      if (far) return;
      g.newPart();
      g.rect(x + 6, top + 2, 2, 1, C.silver); // knee plate
    };
    if (p.seated) { sitLeg(11, true); sitLeg(12, false); }
    else if (p.held) { const d = p.sway || 0; leg(12 + d, 0, true); leg(13 + d, 0, false); }
    else if (p.jumping) { leg(9, 4, true); leg(15, 2, false); }
    else if (p.walking) {
      if (f === 0) { leg(9, 0, true); leg(16, 0, false); }
      else if (f === 1) { leg(13, 2, true); leg(13, 0, false); }
      else if (f === 2) { leg(16, 0, true); leg(9, 0, false); }
      else { leg(13, 0, true); leg(13, 2, false); }
    } else { leg(11, 0, true); leg(14, 0, false); }

    // pelvis and torso: from the side the silver plate dominates
    g.newPart();
    g.rect(12, y0 + 18, 8, 3, C.darkLo);
    g.newPart();
    g.rect(17, y0 + 18, 3, 2, C.silver);
    g.newPart();
    g.rect(10, y0 + 8, 12, 10, C.dark);
    g.rect(10, y0 + 8, 12, 1, C.darkHi);
    g.rect(10, y0 + 17, 12, 1, C.darkLo);
    g.newPart();
    g.rect(12, y0 + 9, 9, 8, C.silver);
    g.rect(12, y0 + 9, 9, 1, C.silverHi);
    g.rect(12, y0 + 16, 9, 1, C.silverLo);
    g.flat();
    if (D) { // rivets and a panel seam on the plate
      for (const ry of [11, 14]) g.hp(39, (y0 + ry) * 2, C.silverLo), g.hp(39, (y0 + ry) * 2 - 1, C.silverHi);
      g.hrect(26, (y0 + 13) * 2 - 1, 10, 1, C.silverLo);
    } else { g.px(19, y0 + 11, C.silverLo); g.px(19, y0 + 14, C.silverLo); }

    // neck and head
    g.newPart();
    g.rect(14, y0 + 7, 4, 1, C.darkLo);
    g.newPart();
    g.rect(12, y0, 8, 7, C.dark);
    g.rect(12, y0, 8, 1, C.darkHi);
    g.rect(12, y0 + 1, 1, 6, C.darkLo);
    g.newPart();
    g.rect(13, y0 + 3, 4, 2, C.darkHi); // scope
    drawScope(g, scope(p.status, false), 17, y0 + 3, 16);
    if (D) { g.flat(); g.hrect(27, y0 * 2 + 11, 4, 1, C.dark); } // its barrel grooves
    const housing = { x: 19, y: y0 + 1, w: 3, h: 5 };
    g.newPart({ inset: true });
    g.rect(housing.x, housing.y, housing.w, housing.h, C.darkLo); // lens housing
    const b = lensBox(p.mood, { x: 20, y: y0 + 2, w: 2, h: 3 }, housing);
    // glance: from the side the highlight moves to the front edge when looking ahead
    lens(g, p, b.x, b.y, b.w, b.h, clampLook(p.look) > 0 ? b.x + b.w - 1 : b.x);

    // near arm, edged in dark so it reads against the plate
    const s = p.walking ? (f === 0 ? -2 : f === 2 ? 2 : 0) : 0;
    g.newPart();
    g.rect(13, y0 + 8, 5, 4, C.darkLo);
    g.rect(14, y0 + 9, 3, 2, C.darkHi);
    const prop = PROPS1[p.prop] ? p.prop : null;
    if (prop) { // holding it out in front, at chest height
      g.newPart();
      g.rect(17, y0 + 10, 5, 3, C.darkLo); // upper arm forward
      g.rect(18, y0 + 11, 3, 1, C.darkHi);
      const rows = propArt(g, prop);
      drawProp(g, rows, 23 * g.res, Math.round((y0 + 13) * g.res) - rows.length); // bottom edge level with the arm
      g.newPart();
      g.rect(21, y0 + 9, 2, 4, C.darkLo); // claw
    } else if (p.waving || p.jumping || p.held) {
      g.newPart();
      g.rect(17, y0 + 9, 6, 3, C.darkLo); // upper arm reaching forward
      g.newPart();
      g.rect(23, y0 + 5, 3, 6, C.darkLo);
      g.rect(23, y0 + 6, 3, 4, C.silver);
      g.rect(23, y0 + 6, 1, 4, C.silverHi);
      g.newPart();
      g.rect(23 + (f % 2), y0 + 2, 3, 3, C.darkLo); // claw
      if (D) { g.flat(); g.hrect((23 + (f % 2)) * 2 + 2, y0 * 2 + 4, 2, 2, C.outline); } // between its fingers
    } else {
      g.newPart();
      g.rect(13, y0 + 12, 5, 3, C.darkLo);
      g.rect(14, y0 + 12, 3, 3, C.dark);
      g.newPart();
      g.rect(13 + s / 2, y0 + 15, 5, 4, C.darkLo);
      g.rect(14 + s / 2, y0 + 15, 3, 3, C.silver);
      g.rect(14 + s / 2, y0 + 15, 1, 3, C.silverHi);
      g.newPart();
      g.rect(14 + s, y0 + 18, 3, 2, C.darkLo);
      if (D) { g.flat(); g.hrect((14 + s) * 2 + 2, (y0 + 19) * 2, 2, 2, C.outline); } // two fingers
    }
  }

  function outline(buf, w, h) {
    const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && buf[(y * w + x) * 4 + 3] === 255;
    const edge = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (solid(x, y)) continue;
        if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) edge.push(y * w + x);
      }
    }
    for (const i of edge) {
      buf[i * 4] = C.outline[0]; buf[i * 4 + 1] = C.outline[1]; buf[i * 4 + 2] = C.outline[2]; buf[i * 4 + 3] = 255;
    }
  }

  function mirror(buf, w, h) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w / 2; x++) {
        const a = (y * w + x) * 4;
        const b = (y * w + (w - 1 - x)) * 4;
        for (let k = 0; k < 4; k++) { const t = buf[a + k]; buf[a + k] = buf[b + k]; buf[b + k] = t; }
      }
    }
  }

  // pose: { dir: 'front'|'back'|'left'|'right', frame: 0..3, walking, jumping,
  //         waving, blink, mouth, breathe, lensGlow (0..1, optional: overrides mouth on the lens),
  //         status: { sensing, health: 'ok'|'limited'|'offline', thinking, t: 0..7 },
  //         mood: one of MOODS (shapes the lens), look: -1|0|1 (where the lens glances, in
  //         screen terms), jolt (a brief start upward), dim (lens dimmed),
  //         held: dangling from the cursor, sway: -1|0|1 (feet swing, screen terms),
  //         seated: sitting down, SEAT px lower,
  //         prop: null | 'clock' | 'envelope' (S18: held in the claw, front and side views) }
  //         Everything is optional; without it Ai-01 looks as it always did.
  //         Body parts are drawn in a fixed order (legs, arms, torso, head, lens); a prop
  //         comes last, over the body, with its own outline ring.
  // res: 2 (default) gives W x H; 1 gives the old 32 x 40 art.
  function draw(pose, res = RES) {
    const p = Object.assign({ dir: 'front', frame: 0 }, pose);
    // side views are drawn facing right, then mirrored: flip screen-space directions first
    if (p.dir === 'left') { p.look = -(p.look || 0); p.sway = -(p.sway || 0); }
    const g = makeCanvas(res === 1 ? 1 : 2);
    if (p.dir === 'front') drawFront(g, p, false);
    else if (p.dir === 'back') drawFront(g, p, true);
    else drawSide(g, p);
    if (g.D) shade(g);
    outline(g.buf, g.w, g.h);
    if (g.D) { // one row down, so the outline under the soles is the bottom row
      g.buf.copyWithin(g.w * 4, 0, g.w * (g.h - 1) * 4);
      g.buf.fill(0, 0, g.w * 4);
    }
    if (p.dir === 'left') mirror(g.buf, g.w, g.h);
    return g.buf;
  }

  return { W, H, RES, FOOT_Y, CHAR_H, STEPS, SEAT, MOODS, PROPS: Object.keys(PROPS1), draw };
});
