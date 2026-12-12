// Ai-01's pixel art (a small humanoid robot), drawn procedurally into a raw RGBA buffer so the same code
// runs in the renderer (canvas) and in Node (tray icon, installer icon).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcSprite = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const W = 32;
  const H = 40;
  const FOOT_Y = 39; // first row below the feet
  const CHAR_H = 33; // raised claw aside, head top to sole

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

  // Lens colours by brain health (pose.status.health): ok is the usual cyan,
  // limited (backing off) is dimmed, offline (not responding) is amber.
  const LENS = {
    ok: { lens: C.lens, hi: C.lensHi, lo: C.lensLo },
    limited: { lens: hex('#2a9ba1'), hi: hex('#86c9cc'), lo: hex('#0f565d') },
    offline: { lens: hex('#ffad33'), hi: hex('#ffe3a6'), lo: hex('#a35f0e') },
  };
  const SEAT = 4; // how much lower the body sits when seated
  const clampLook = (v) => Math.max(-1, Math.min(1, Math.round(v || 0)));
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const STEPS = 8; // status.t runs 0..STEPS-1; the renderer quantises time to it
  const SWEEP = [0, 1, 2, 3, 3, 2, 1, 0]; // thinking: the scan line goes there and back

  // The scope light: without a status it is plain red (icons, the README picture).
  // With one, it is unlit while the microphone and camera are off, and glows, with a
  // soft halo and a slow breathing brightness, while either is on.
  // Returns { light, halo }; null means leave the housing as it is.
  function scope(status, back) {
    if (!status) return { light: back ? null : C.red, halo: null };
    if (!status.sensing) return { light: back ? null : mix(C.redLo, C.darkHi, 0.45), halo: null };
    const breath = (1 - Math.cos((2 * Math.PI * (status.t || 0)) / STEPS)) / 2;
    return { light: mix(C.red, C.redHi, 0.2 + 0.7 * breath), halo: mix(C.darkHi, C.red, 0.35 + 0.3 * breath) };
  }
  function drawScope(g, s, x, y, haloX) {
    if (s.halo) g.px(haloX, y, s.halo);
    if (s.light) g.px(x, y, s.light);
  }

  // Moods (S16) shape the lens; status sets its colour; lensGlow its brightness.
  const MOODS = ['neutral', 'happy', 'curious', 'sleepy', 'surprised', 'concerned'];
  // Where the lens sits for a mood, from its neutral rectangle and its housing.
  function lensBox(mood, box, housing) {
    if (mood === 'surprised') return { x: housing.x, y: housing.y, w: housing.w, h: box.h + 1 }; // wide open
    if (mood === 'curious') return { ...box, y: box.y - 1, h: box.h + 1 }; // a little bigger
    return box;
  }

  // The lens rectangle (x, y, w, h), in the health colours, with the thinking scan line,
  // then cut to the mood's shape. hiAt: the column of the highlight.
  function lens(g, p, x, y, w, h, hiAt = x) {
    const status = p.status || {};
    let L = LENS[status.health] || LENS.ok;
    if (p.dim) L = { lens: mix(L.lens, L.lo, 0.45), hi: mix(L.hi, L.lens, 0.5), lo: L.lo };
    if (p.blink) { g.rect(x + (w > 2 ? 0 : 1), y + 1, w > 2 ? w : 1, 1, L.lo); return; }
    // talking: a flash per syllable; with a real voice (S14) lensGlow 0..1 follows its loudness
    const lit = typeof p.lensGlow === 'number' ? mix(L.lens, L.hi, Math.min(1, Math.max(0, p.lensGlow))) : p.mouth ? L.hi : L.lens;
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

  // Props (S18): small things held in the claw, in front of the body. Each has its own
  // outline ring so it reads against the torso. f face, e edge, l shade, k ink, r red.
  const PROPS = {
    clock: ['r...r', '.eee.', 'efkfe', 'efkke', 'efffe', '.eee.'], // a little alarm clock (reminders)
    envelope: ['lffffl', 'flfflf', 'ffrrff', 'ffffff'], // a sealed letter (S22: messages from agents)
  };
  const PROP_INK = { f: C.silverHi, e: C.silver, l: C.silverLo, k: C.outline, r: C.red };
  function drawProp(g, kind, x, y) {
    const rows = PROPS[kind];
    if (!rows) return;
    const at = (i, j) => j >= 0 && j < rows.length && i >= 0 && i < rows[j].length && rows[j][i] !== '.';
    for (let j = -1; j <= rows.length; j++) {
      for (let i = -1; i <= rows[0].length; i++) {
        if (!at(i, j) && (at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1))) g.px(x + i, y + j, C.outline);
      }
    }
    rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') g.px(x + i, y + j, PROP_INK[ch]); }));
  }
  const propSize = (kind) => ({ w: PROPS[kind][0].length, h: PROPS[kind].length });

  function makeCanvas() {
    const buf = new Uint8ClampedArray(W * H * 4);
    const px = (x, y, c) => {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const i = (y * W + x) * 4;
      buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255;
    };
    const rect = (x, y, w, h, c) => {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, c);
    };
    // rows of the given widths, centred on cx
    const rows = (cx, y, widths, c) => {
      widths.forEach((w, j) => rect(cx - w / 2, y + j, w, 1, c));
    };
    return { buf, px, rect, rows };
  }

  // ---- front and back ----
  function legsFront(g, top, liftL, liftR, spread, dx = 0, seated = false) {
    const leg = (x, lift, footX) => {
      const bottom = FOOT_Y - lift;
      g.rect(x, top, 4, bottom - 3 - top, C.dark);
      g.rect(x + 3, top, 1, bottom - 3 - top, C.darkLo);
      g.rect(x, top + 1, 4, 1, C.darkHi); // knee joint
      g.rect(x + 1, bottom - 6, 2, 2, C.silver); // shin plate
      g.rect(footX, bottom - 3, 7, 3, C.dark);
      g.rect(footX + 2, bottom - 3, 3, 2, C.silver); // toe plate
      g.rect(footX + 2, bottom - 3, 3, 1, C.silverHi);
      g.rect(footX, bottom - 1, 7, 1, C.silverLo); // sole rim
      if (seated) { // thighs coming toward us: knees as wide caps
        g.rect(x - 1, top, 6, 2, C.dark);
        g.rect(x, top, 4, 1, C.darkHi);
      }
    };
    leg(10 - spread + dx, liftL, 8 - spread + dx);
    leg(18 + spread + dx, liftR, 17 + spread + dx);
  }

  function drawFront(g, p, back) {
    const f = p.frame;
    const bob = p.jumping || p.held ? 0 : p.walking ? (f % 2 ? -1 : 0) : p.breathe ? -1 : 0;
    const y0 = 7 + bob + (p.seated ? SEAT : 0) - (p.jolt ? 2 : 0);

    if (p.held) legsFront(g, y0 + 20, 0, 0, -1, p.sway || 0); // dangling, feet together
    else if (p.seated) legsFront(g, y0 + 20, 0, 0, 1, 0, true);
    else if (p.jumping) legsFront(g, y0 + 20, 3, 3, 1);
    else if (p.walking) legsFront(g, y0 + 20, f === 0 ? 2 : 0, f === 2 ? 2 : 0, 0);
    else legsFront(g, y0 + 20, 0, 0, 0);

    // arms: dark shoulder and upper arm, silver forearm, dark claw
    const swing = p.walking ? (f === 0 ? 1 : f === 2 ? -1 : 0) : 0;
    const arm = (x, dy) => {
      g.rect(x, y0 + 8, 3, 3, C.darkHi);
      g.rect(x, y0 + 11, 3, 3 + dy, C.dark);
      g.rect(x, y0 + 14 + dy, 3, 3, C.silver);
      g.rect(x, y0 + 14 + dy, 1, 3, C.silverHi);
      g.rect(x, y0 + 17 + dy, 3, 2, C.darkLo);
      g.px(x + 1, y0 + 18 + dy, C.outline);
    };
    const armUp = (x, out, wob) => {
      g.rect(x, y0 + 8, 3, 3, C.darkHi);
      g.rect(x + out, y0 + 6, 3, 3, C.dark);
      g.rect(x + out * 2 + wob, y0 + 2, 3, 4, C.silver);
      g.rect(x + out * 2 + wob, y0 + 2, 1, 4, C.silverHi);
      g.rect(x + out * 2 + wob, y0 - 1, 3, 3, C.darkLo);
      g.px(x + out * 2 + wob + 1, y0 - 1, C.outline);
    };
    // holding a prop: the left arm (screen right) bends forward; claw and prop come after the torso
    const holdArm = (x) => {
      g.rect(x, y0 + 8, 3, 3, C.darkHi);
      g.rect(x, y0 + 11, 3, 2, C.dark);
    };
    const prop = PROPS[p.prop] ? p.prop : null;
    if (p.jumping || p.held) { armUp(5, -1, 0); if (prop) holdArm(24); else armUp(24, 1, 0); }
    else {
      arm(5, swing);
      if (prop) holdArm(24);
      else if (p.waving) armUp(24, 1, f % 2);
      else arm(24, -swing);
    }

    // pelvis
    g.rect(10, y0 + 18, 12, 2, C.darkLo);
    g.rect(12, y0 + 18, 8, 3, C.silver);
    g.rect(12, y0 + 18, 8, 1, C.silverHi);
    g.rect(15, y0 + 19, 2, 2, C.darkLo);

    // torso: dark box with silver side plates
    g.rect(8, y0 + 8, 16, 10, C.dark);
    g.rect(8, y0 + 8, 16, 1, C.darkHi);
    g.rect(8, y0 + 17, 16, 1, C.darkLo);
    for (const x of [8, 22]) {
      g.rect(x, y0 + 9, 2, 8, C.silver);
      g.rect(x, y0 + 9, 1, 8, x === 8 ? C.silverHi : C.silverLo);
    }
    if (!back) {
      g.rows(16, y0 + 10, [2, 4, 6], C.red); // chest emblem
      g.rect(13, y0 + 12, 6, 1, C.redLo);
      g.px(15, y0 + 12, C.dark); g.px(16, y0 + 12, C.dark);
      g.rect(12, y0 + 14, 8, 1, C.silver);
      g.rect(13, y0 + 15, 6, 1, C.silverLo);
    } else {
      g.rect(12, y0 + 10, 8, 6, C.darkHi); // battery hatch
      g.rect(12, y0 + 15, 8, 1, C.darkLo);
      g.px(13, y0 + 11, C.silver); g.px(18, y0 + 11, C.silver);
    }

    // neck and head: one big camera lens, with a small red scope on the side.
    // Curious cocks the head a pixel toward the scope.
    g.rect(14, y0 + 7, 4, 1, C.darkLo);
    const hx = p.mood === 'curious' ? (back ? -1 : 1) : 0;
    g.rect(12 + hx, y0, 8, 7, C.dark);
    g.rect(12 + hx, y0, 8, 1, C.darkHi);
    g.rect(19 + hx, y0 + 1, 1, 6, C.darkLo);
    const scopeX = (back ? 9 : 20) + hx;
    g.rect(scopeX, y0 + 1, 3, 3, C.darkHi);
    g.rect(scopeX, y0 + 3, 3, 1, C.darkLo);
    const sc = scope(p.status, back);
    if (!back) {
      drawScope(g, sc, 21 + hx, y0 + 2, 22 + hx);
      const housing = { x: 13 + hx, y: y0 + 1, w: 6, h: 5 };
      g.rect(housing.x, housing.y, housing.w, housing.h, C.darkLo);
      const b = lensBox(p.mood, { x: 14 + hx, y: y0 + 2, w: 4, h: 3 }, housing);
      if (b.w < housing.w) b.x += clampLook(p.look); // glance: the lens slides in its housing
      lens(g, p, b.x, b.y, b.w, b.h);
    } else {
      drawScope(g, sc, 10 + hx, y0 + 2, 9 + hx); // only the sensing light shows from behind
      g.rect(14 + hx, y0 + 2, 4, 1, C.darkLo);
      g.rect(14 + hx, y0 + 4, 4, 1, C.darkLo);
    }

    // the prop, held up in front of the body (hidden by it from behind)
    if (prop && !back) {
      const { w, h } = propSize(prop);
      drawProp(g, prop, 24 - w, y0 + 15 - h);
      g.rect(24, y0 + 12, 2, 3, C.darkLo); // the claw gripping its side
    }
  }

  // ---- side (drawn facing right, mirrored for left) ----
  function drawSide(g, p) {
    const f = p.frame;
    const bob = p.jumping || p.held ? 0 : p.walking ? (f % 2 ? -1 : 0) : p.breathe ? -1 : 0;
    const y0 = 7 + bob + (p.seated ? SEAT : 0) - (p.jolt ? 2 : 0);
    const top = y0 + 20;

    const leg = (x, lift, far) => {
      const bottom = FOOT_Y - lift;
      g.rect(x, top, 5, bottom - 3 - top, far ? C.darkLo : C.dark);
      g.rect(x - 1, bottom - 3, 9, 3, far ? C.darkLo : C.dark);
      g.rect(x + 5, bottom - 3, 3, 2, far ? C.silverLo : C.silver);
      if (far) return;
      g.rect(x, top + 1, 5, 1, C.darkHi);
      g.rect(x + 1, bottom - 6, 3, 2, C.silver);
      g.rect(x + 5, bottom - 3, 3, 1, C.silverHi);
      g.rect(x - 1, bottom - 1, 9, 1, C.silverLo);
    };
    // seated: thigh forward from the hip, shin down to the foot
    const sitLeg = (x, far) => {
      const body = far ? C.darkLo : C.dark;
      g.rect(x, top - 1, 8, 3, body);
      g.rect(x + 5, top + 2, 4, FOOT_Y - 3 - top - 2, body);
      g.rect(x + 4, FOOT_Y - 3, 9, 3, body);
      g.rect(x + 10, FOOT_Y - 3, 3, 2, far ? C.silverLo : C.silver);
      if (far) return;
      g.rect(x + 6, top + 2, 2, 1, C.silver); // knee plate
      g.rect(x + 4, FOOT_Y - 1, 9, 1, C.silverLo);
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
    g.rect(12, y0 + 18, 8, 3, C.darkLo);
    g.rect(17, y0 + 18, 3, 2, C.silver);
    g.rect(10, y0 + 8, 12, 10, C.dark);
    g.rect(10, y0 + 8, 12, 1, C.darkHi);
    g.rect(10, y0 + 17, 12, 1, C.darkLo);
    g.rect(12, y0 + 9, 9, 8, C.silver);
    g.rect(12, y0 + 9, 9, 1, C.silverHi);
    g.rect(12, y0 + 16, 9, 1, C.silverLo);
    g.px(19, y0 + 11, C.silverLo); g.px(19, y0 + 14, C.silverLo);

    // neck and head
    g.rect(14, y0 + 7, 4, 1, C.darkLo);
    g.rect(12, y0, 8, 7, C.dark);
    g.rect(12, y0, 8, 1, C.darkHi);
    g.rect(12, y0 + 1, 1, 6, C.darkLo);
    g.rect(13, y0 + 3, 4, 2, C.darkHi); // scope
    drawScope(g, scope(p.status, false), 17, y0 + 3, 16);
    const housing = { x: 19, y: y0 + 1, w: 3, h: 5 };
    g.rect(housing.x, housing.y, housing.w, housing.h, C.darkLo); // lens housing
    const b = lensBox(p.mood, { x: 20, y: y0 + 2, w: 2, h: 3 }, housing);
    // glance: from the side the highlight moves to the front edge when looking ahead
    lens(g, p, b.x, b.y, b.w, b.h, clampLook(p.look) > 0 ? b.x + b.w - 1 : b.x);

    // near arm, edged in dark so it reads against the plate
    const s = p.walking ? (f === 0 ? -2 : f === 2 ? 2 : 0) : 0;
    g.rect(13, y0 + 8, 5, 4, C.darkLo);
    g.rect(14, y0 + 9, 3, 2, C.darkHi);
    const prop = PROPS[p.prop] ? p.prop : null;
    if (prop) { // holding it out in front, at chest height
      g.rect(17, y0 + 10, 5, 3, C.darkLo); // upper arm forward
      g.rect(18, y0 + 11, 3, 1, C.darkHi);
      drawProp(g, prop, 23, y0 + 13 - propSize(prop).h); // bottom edge level with the arm
      g.rect(21, y0 + 9, 2, 4, C.darkLo); // claw
    } else if (p.waving || p.jumping || p.held) {
      g.rect(17, y0 + 9, 6, 3, C.darkLo); // upper arm reaching forward
      g.rect(23, y0 + 5, 3, 6, C.darkLo);
      g.rect(23, y0 + 6, 3, 4, C.silver);
      g.rect(23, y0 + 6, 1, 4, C.silverHi);
      g.rect(23 + (f % 2), y0 + 2, 3, 3, C.darkLo); // claw
    } else {
      g.rect(13, y0 + 12, 5, 3, C.darkLo);
      g.rect(14, y0 + 12, 3, 3, C.dark);
      g.rect(13 + s / 2, y0 + 15, 5, 4, C.darkLo);
      g.rect(14 + s / 2, y0 + 15, 3, 3, C.silver);
      g.rect(14 + s / 2, y0 + 15, 1, 3, C.silverHi);
      g.rect(14 + s, y0 + 18, 3, 2, C.darkLo);
    }
  }

  function outline(buf) {
    const solid = (x, y) => x >= 0 && y >= 0 && x < W && y < H && buf[(y * W + x) * 4 + 3] === 255;
    const edge = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (solid(x, y)) continue;
        if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) edge.push(y * W + x);
      }
    }
    for (const i of edge) {
      buf[i * 4] = C.outline[0]; buf[i * 4 + 1] = C.outline[1]; buf[i * 4 + 2] = C.outline[2];
      buf[i * 4 + 3] = 254; // not 255, so the pass above never treats outline as body
    }
    for (const i of edge) buf[i * 4 + 3] = 255;
  }

  function mirror(buf) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W / 2; x++) {
        const a = (y * W + x) * 4;
        const b = (y * W + (W - 1 - x)) * 4;
        for (let k = 0; k < 4; k++) { const t = buf[a + k]; buf[a + k] = buf[b + k]; buf[b + k] = t; }
      }
    }
  }

  // pose: { dir: 'front'|'back'|'left'|'right', frame: 0..3, walking, jumping,
  //         waving, blink, mouth, breathe, lensGlow (0..1, optional: overrides mouth on the lens),
  //         status: { sensing, health: 'ok'|'limited'|'offline', thinking, t: 0..7 },
  //         mood: one of MOODS (shapes the lens), look: -1|0|1 (where the lens glances, in
  //         screen terms), jolt (a brief 2 px start), dim (lens dimmed),
  //         held: dangling from the cursor, sway: -1|0|1 (feet swing, screen terms),
  //         seated: sitting down, SEAT px lower,
  //         prop: null | 'clock' | 'envelope' (S18: held in the claw, front and side views) }
  //         Everything is optional; without it Ai-01 looks as it always did.
  //         Body parts are drawn in a fixed order (legs, arms, torso, head, lens); a prop
  //         comes last, over the body, with its own outline ring.
  function draw(pose) {
    const p = Object.assign({ dir: 'front', frame: 0 }, pose);
    // side views are drawn facing right, then mirrored: flip screen-space directions first
    if (p.dir === 'left') { p.look = -(p.look || 0); p.sway = -(p.sway || 0); }
    const g = makeCanvas();
    if (p.dir === 'front') drawFront(g, p, false);
    else if (p.dir === 'back') drawFront(g, p, true);
    else drawSide(g, p);
    outline(g.buf);
    if (p.dir === 'left') mirror(g.buf);
    return g.buf;
  }

  return { W, H, FOOT_Y, CHAR_H, STEPS, SEAT, MOODS, PROPS: Object.keys(PROPS), draw };
});
