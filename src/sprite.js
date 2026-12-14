// Ai-01's pixel art (a small humanoid robot), drawn procedurally into a raw RGBA buffer so the same code
// runs in the renderer (canvas) and in Node (tray icon, installer icon).
//
// Full size is the 128x160 machined-mecha art in src/sprite-hd.js (draw(pose) or res 4).
// This file keeps the older art as icon art: draw(pose, 2) gives the 64x80 PS1 2.5D sprite
// (the Mac menu bar) and draw(pose, 1) the compact 32x40 one (the 20-px tray icon).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./sprite-hd.js'));
  else root.NpcSprite = factory(root.NpcSpriteHD);
})(typeof self !== 'undefined' ? self : this, function (HD) {
  const RES = 2; // hi-res pixels per legacy layout unit
  const W1 = 32, H1 = 40; // legacy 1x icon dimensions
  const W = W1 * RES; // 64
  const H = H1 * RES; // 80
  const FOOT = 39; // legacy 1x: first row below the feet
  const FOOT_Y = H - 1; // hi-res: bottom outline row under the soles (79)
  const CHAR_H = 72; // hi-res, standing still: head top body row (y=8) to FOOT_Y (y=79)
  const SEAT_U = 4; // legacy 1x layout units lower when seated
  const SEAT = SEAT_U * RES; // 8 hi-res px lower when seated

  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const C = {
    outline: hex('#0c0d12'),
    rimLit: hex('#232734'), // directional metallic rim on lit top/left silhouette edges
    rimShd: hex('#11131b'), // deep shadow rim on bottom/right silhouette edges
    dark: hex('#3a3d49'),
    darkHi: hex('#5a5e6d'),
    darkTop: hex('#6b7284'), // lit 2.5D top plane on dark steel blocks
    darkLo: hex('#24262e'),
    darkDeep: hex('#181a22'), // recessed joints, waist grooves, eye chamber
    silver: hex('#b7c3cf'),
    silverHi: hex('#eaf1f7'),
    silverTop: hex('#f2f7fc'), // crisp 2.5D top plane on silver trim/armor
    silverLo: hex('#7d8996'),
    silverDeep: hex('#5a6472'),
    lens: hex('#35dfe6'),
    lensMid: hex('#6af2f6'),
    lensHi: hex('#d4ffff'),
    lensLo: hex('#14808a'),
    lensDeep: hex('#0c4f57'),
    red: hex('#e23a40'),
    redLo: hex('#93222a'),
    redHi: hex('#ff8a7a'),
  };
  const WHITE = [255, 255, 255];

  // Lens colours by brain health (pose.status.health): ok is the usual cyan,
  // limited (backing off) is dimmed, offline (not responding) is amber.
  const LENS = {
    ok: { lens: C.lens, mid: C.lensMid, hi: C.lensHi, lo: C.lensLo, deep: C.lensDeep },
    limited: { lens: hex('#2a9ba1'), mid: hex('#56bcc0'), hi: hex('#86c9cc'), lo: hex('#0f565d'), deep: hex('#0a393e') },
    offline: { lens: hex('#ffad33'), mid: hex('#ffca70'), hi: hex('#ffe3a6'), lo: hex('#a35f0e'), deep: hex('#613607') },
  };
  const clampLook = (v) => Math.max(-1, Math.min(1, Math.round(v || 0)));
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const STEPS = 8; // status.t runs 0..STEPS-1; the renderer quantises time to it
  const SWEEP = [0, 1, 2, 3, 3, 2, 1, 0]; // thinking: the scan line goes there and back

  // Palettes for 2.5D faceted blocks (top plane, lit left edge, front face, shaded right/bottom)
  const PAL = {
    dark: { top: C.darkTop, hi: C.darkHi, mid: C.dark, lo: C.darkLo, deep: C.darkDeep },
    darkFar: { top: C.dark, hi: C.dark, mid: C.darkLo, lo: C.darkDeep, deep: C.outline },
    silver: { top: C.silverTop, hi: C.silverHi, mid: C.silver, lo: C.silverLo, deep: C.silverDeep },
    silverFar: { top: C.silver, hi: C.silver, mid: C.silverLo, lo: C.silverDeep, deep: C.darkLo },
  };

  // The scope light: without a status it is plain red (icons, the README picture).
  // With one, it is unlit while the microphone and camera are off, and glows, with a
  // soft halo and a slow breathing brightness, while either is on.
  function scope(status, back) {
    if (!status) return { light: back ? null : C.red, halo: null };
    if (!status.sensing) return { light: back ? null : mix(C.redLo, C.darkHi, 0.45), halo: null };
    const breath = (1 - Math.cos((2 * Math.PI * (status.t || 0)) / STEPS)) / 2;
    return { light: mix(C.red, C.redHi, 0.2 + 0.7 * breath), halo: mix(C.darkHi, C.red, 0.35 + 0.3 * breath), lit: true };
  }

  // Moods (S16) shape the lens; status sets its colour; lensGlow its brightness.
  const MOODS = ['neutral', 'happy', 'curious', 'sleepy', 'surprised', 'concerned'];

  // Props (S18): small things held in the claw, in front of the body, each with its own
  // outline ring so it reads against the torso. f face, e edge, l shade, k ink, r red.
  const PROPS1 = {
    clock: ['r...r', '.eee.', 'efkfe', 'efkke', 'efffe', '.eee.'],
    envelope: ['lffffl', 'flfflf', 'ffrrff', 'ffffff'],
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

  function makeCanvas(w, h) {
    const buf = new Uint8ClampedArray(w * h * 4);
    const hp = (x, y, c) => {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const i = (y * w + x) * 4;
      buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255;
    };
    const clear = (x, y) => {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      buf[(y * w + x) * 4 + 3] = 0;
    };
    const rect = (x, y, ww, hh, c) => {
      const x0 = Math.round(x), y0 = Math.round(y), w0 = Math.round(ww), h0 = Math.round(hh);
      for (let j = 0; j < h0; j++) for (let i = 0; i < w0; i++) hp(x0 + i, y0 + j, c);
    };
    const rows = (cx, y, widths, c) => {
      widths.forEach((ww, j) => rect(cx - ww / 2, y + j, ww, 1, c));
    };
    const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && buf[(y * w + x) * 4 + 3] === 255;

    // 2.5D faceted metallic block: visible top plane, lit left edge, shaded right/bottom, optional corner chamfer.
    const box = (x, y, ww, hh, pal, opts = {}) => {
      const x0 = Math.round(x), y0 = Math.round(y), w0 = Math.round(ww), h0 = Math.round(hh);
      if (w0 <= 0 || h0 <= 0) return;
      const topH = opts.topH !== undefined ? opts.topH : (h0 >= 6 ? 2 : 1);
      rect(x0, y0, w0, h0, pal.mid);
      // lit left edge
      if (w0 >= 3 && !opts.noLeft) rect(x0, y0, 1, h0, pal.hi);
      // shaded right edge
      if (w0 >= 3 && !opts.noRight) rect(x0 + w0 - 1, y0, 1, h0, pal.lo);
      // shaded bottom edge
      if (h0 >= 3 && !opts.noBottom) rect(x0, y0 + h0 - 1, w0, 1, pal.lo);
      // 2.5D lit top plane
      if (topH > 0) {
        rect(x0, y0, w0, 1, pal.top);
        if (topH >= 2 && h0 >= 4) rect(x0, y0 + 1, w0, 1, pal.hi);
        if (w0 >= 3 && !opts.noRight) hp(x0 + w0 - 1, y0, pal.hi);
      }
      // optional chamfered corners
      if (opts.chamferTop && w0 >= 4 && h0 >= 4) { clear(x0, y0); clear(x0 + w0 - 1, y0); }
      if (opts.chamferBot && w0 >= 4 && h0 >= 4) { clear(x0, y0 + h0 - 1); clear(x0 + w0 - 1, y0 + h0 - 1); }
    };

    return { w, h, buf, hp, px: hp, clear, rect, hrect: rect, rows, solid, box };
  }

  function drawProp(g, rows, X, Y, hiRes) {
    const at = (i, j) => j >= 0 && j < rows.length && i >= 0 && i < rows[j].length && rows[j][i] !== '.';
    for (let j = -1; j <= rows.length; j++) {
      for (let i = -1; i <= rows[0].length; i++) {
        if (at(i, j) || !(at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1))) continue;
        if (!hiRes || g.solid(X + i, Y + j)) g.hp(X + i, Y + j, C.rimShd);
      }
    }
    rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') g.hp(X + i, Y + j, PROP_INK[ch]); }));
  }

  // =========================================================================
  // HI-RES 64x80 PS1-INSPIRED 2.5D RENDERER
  // =========================================================================

  function lensColors(p) {
    const status = p.status || {};
    let L = LENS[status.health] || LENS.ok;
    if (p.dim) L = { lens: mix(L.lens, L.lo, 0.48), mid: mix(L.mid, L.lens, 0.5), hi: mix(L.hi, L.lens, 0.55), lo: L.lo, deep: L.deep };
    const glow = typeof p.lensGlow === 'number' ? Math.min(1, Math.max(0, p.lensGlow)) : p.mouth ? 1 : 0;
    const base = glow > 0 ? mix(L.lens, L.hi, glow * 0.65) : L.lens;
    const core = glow > 0 ? mix(L.mid, WHITE, glow * 0.55) : L.mid;
    return { L, base, core, glow };
  }

  // Draws the glowing faceted PS1 cyan lens inside its recessed chamber.
  function drawLens2(g, p, x, y, w, h, hiRight = false) {
    const { L, base, core } = lensColors(p);
    const status = p.status || {};

    if (p.blink) {
      const my = y + ((h - 1) >> 1);
      g.rect(x, my, w, 1, L.lo);
      if (w >= 4) g.rect(x + 1, my, w - 2, 1, base);
      return;
    }

    // Outer glass fill + deep rim bevel
    g.rect(x, y, w, h, base);
    g.rect(x, y, w, 1, L.lo);
    g.rect(x, y + h - 1, w, 1, L.deep);
    g.rect(x, y, 1, h, L.lo);
    g.rect(x + w - 1, y, 1, h, L.deep);

    // Bright glowing faceted core (PS1 glowing pixel-eye look)
    if (w >= 6 && h >= 5) {
      g.rect(x + 2, y + 1, w - 4, h - 2, core);
      g.rect(x + 1, y + 2, w - 2, h - 4, core);
      if (w >= 8 && h >= 6) {
        g.rect(x + 3, y + 2, w - 6, h - 4, mix(core, L.hi, 0.55));
      }
    } else if (w >= 3 && h >= 4) {
      g.rect(x + 1, y + 1, w - 2, h - 2, core);
    }

    // Thinking scan sweep
    if (status.thinking) {
      const span = Math.max(1, w - 2);
      const col = Math.round((SWEEP[(status.t || 0) % STEPS] * span) / 3);
      g.rect(x + col, y, Math.min(2, w), h, L.hi);
    }

    // Specular pixel glint
    const gx = hiRight ? x + w - 2 : x + 1;
    g.hp(gx, y + 1, mix(L.hi, WHITE, 0.7));
    if (w >= 4) g.hp(gx + (hiRight ? -1 : 1), y + 1, L.hi);
    if (h >= 4) g.hp(gx, y + 2, L.hi);

    // Octagonal PS1 corners cut back to the dark chamber
    if (w >= 4 && h >= 4) {
      g.hp(x, y, C.darkDeep); g.hp(x + w - 1, y, C.darkDeep);
      g.hp(x, y + h - 1, C.darkDeep); g.hp(x + w - 1, y + h - 1, C.darkDeep);
    }

    // Mood lids / shapes
    const shut = C.darkDeep, lid = C.darkHi;
    if (p.mood === 'happy') {
      const steps = Math.min(3, Math.floor(h / 2));
      for (let k = 0; k < steps; k++) {
        const cw = w - 2 * k;
        if (cw > 0) g.rect(x + k, y + h - 1 - k, cw, 1, shut);
      }
    } else if (p.mood === 'concerned') {
      const n = Math.max(2, h >> 1);
      for (let k = 0; k <= n; k++) {
        const cw = Math.round((w * (n + 1 - k)) / (n + 1));
        if (cw > 0) {
          g.rect(x, y + k, cw, 1, k === 0 ? C.darkTop : lid);
          g.hp(x + cw - 1, y + k, C.darkLo);
        }
      }
    } else if (p.mood === 'sleepy') {
      const cover = Math.max(2, h - 2);
      g.rect(x, y, w, cover, lid);
      g.rect(x, y, w, 1, C.darkTop);
      g.rect(x, y + cover - 1, w, 1, C.outline);
    }
  }

  // Draws the PS1 pixelated red chevron (^) centred at cx, top at y (6px tall, 12px wide)
  function drawChevron2(g, cx, y) {
    for (let j = 0; j < 6; j++) {
      const half = j + 1;
      const gap = j >= 2 ? j - 1 : 0;
      for (let i = -half; i < half; i++) {
        if (i >= -gap && i < gap) continue;
        const lit = j === 0 || (i === -half && j <= 3);
        const shd = j === 5 || (gap > 0 && i === -gap - 1 && j >= 4) || (gap > 0 && i === gap && j >= 4);
        const c = shd ? C.redLo : lit ? C.redHi : C.red;
        g.hp(cx + i, y + j, c);
      }
    }
    // subtle shadow beneath the chevron legs
    g.rect(cx - 6, y + 6, 2, 1, C.darkLo);
    g.rect(cx + 4, y + 6, 2, 1, C.darkLo);
  }

  // Draws the PS1 recessed multi-slat silver chest grille under the chevron (12x5)
  function drawChestGrille2(g, cx, y) {
    g.rect(cx - 6, y, 12, 1, C.silverHi);
    g.rect(cx - 6, y + 1, 12, 1, C.darkDeep);
    for (let x = cx - 5; x <= cx + 5; x += 2) g.hp(x, y + 1, C.silverLo);
    g.rect(cx - 6, y + 2, 12, 1, C.silver);
    g.hp(cx - 6, y + 2, C.silverHi); g.hp(cx + 5, y + 2, C.silverLo);
    g.rect(cx - 5, y + 3, 10, 1, C.darkDeep);
    for (let x = cx - 4; x <= cx + 4; x += 2) g.hp(x, y + 3, C.silverLo);
    g.rect(cx - 5, y + 4, 10, 1, C.silverLo);
    g.rect(cx - 4, y + 4, 8, 1, C.silver);
  }

  // Draws the 2.5D head (front or back) at top y0, horizontal shift hx
  function drawHeadFront2(g, p, y0, back) {
    const hx = p.mood === 'curious' ? (back ? -1 : 1) : 0;
    const x = 24 + hx;

    // Neck (3px tall, segmented hydraulic struts)
    g.rect(29, y0 + 13, 6, 3, C.darkLo);
    g.rect(29, y0 + 13, 6, 1, C.darkDeep); // chin cast shadow
    g.rect(30, y0 + 14, 1, 2, C.darkHi);
    g.rect(33, y0 + 14, 1, 2, C.darkHi);

    // Side ear-cap (screen-left on front, screen-right on back)
    const earX = back ? x + 16 : x - 3;
    g.box(earX, y0 + 4, 3, 6, PAL.dark, { topH: 1, chamferTop: false });
    g.rect(back ? earX + 1 : earX, y0 + 5, 2, 4, C.silverLo);
    g.hp(back ? earX + 1 : earX, y0 + 5, C.silver);
    g.hp(back ? earX + 2 : earX, y0 + 8, C.darkLo);

    // Scope sensor pod (screen-right on front, screen-left on back)
    const scX = back ? x - 4 : x + 16;
    g.box(scX, y0 + 2, 4, 5, PAL.dark, { topH: 1 });
    g.rect(scX + 1, y0 + 3, 2, 3, C.darkDeep);
    const sc = scope(p.status, back);
    const lightX = scX + 1;
    const haloX = back ? scX : scX + 3;
    if (sc.halo) {
      g.rect(scX + 1, y0 + 3, 2, 3, mix(C.darkDeep, sc.halo, 0.75));
      g.hp(haloX, y0 + 4, sc.halo);
    }
    if (sc.light) {
      g.rect(lightX, y0 + 4, 2, 2, sc.light);
      if (sc.lit) g.hp(lightX, y0 + 4, mix(sc.light, WHITE, 0.55));
    }

    // Main head cube (16x13) with 2.5D top plane & subtle corner chamfers
    g.box(x, y0, 16, 13, PAL.dark, { topH: 2, chamferTop: true });
    // inner bevel edge under the lit top plane
    g.rect(x + 1, y0 + 2, 14, 1, C.darkLo);

    if (!back) {
      // Recessed bezel frame
      g.rect(x + 2, y0 + 2, 12, 9, C.darkDeep);
      // inset bevel: bottom & right catch light inside the recess
      g.rect(x + 2, y0 + 10, 12, 1, C.darkHi);
      g.rect(x + 13, y0 + 2, 1, 9, C.darkHi);
      g.rect(x + 3, y0 + 3, 10, 7, C.darkDeep); // inner dark chamber

      // Lens placement by mood & glance
      let lx = x + 4, ly = y0 + 3, lw = 8, lh = 7;
      if (p.mood === 'surprised') { lx = x + 3; ly = y0 + 2; lw = 10; lh = 8; }
      else if (p.mood === 'curious') { lx = x + 4; ly = y0 + 2; lw = 8; lh = 8; }
      if (lw < 10) lx += clampLook(p.look); // slide inside the 10px chamber
      drawLens2(g, p, lx, ly, lw, lh, false);
    } else {
      // Back of head: recessed rear panel + two cooling vent slots + bolts
      g.rect(x + 3, y0 + 3, 10, 8, C.darkLo);
      g.rect(x + 3, y0 + 10, 10, 1, C.darkHi);
      g.rect(x + 4, y0 + 5, 8, 1, C.darkDeep);
      g.rect(x + 4, y0 + 7, 8, 1, C.darkDeep);
      g.hp(x + 4, y0 + 9, C.silverLo);
      g.hp(x + 11, y0 + 9, C.silverLo);
    }
  }

  // Draws one articulated front/back leg (top at hipY, foot bottom body row at FOOT_BODY - lift)
  function drawLegFront2(g, hipX, footX, hipY, lift, seated, back) {
    const footBot = 78 - lift; // bottom solid pixel row of sole (outline sits at 79)
    const kneeY = seated ? hipY + 2 : Math.min(footBot - 15, hipY + 9);

    if (seated) {
      // Foreshortened thighs coming forward toward viewer + prominent silver knee caps
      const shinTop = kneeY + 5;
      const shinH = Math.max(4, footBot - 4 - shinTop);
      g.box(footX + 2, shinTop, 6, shinH, PAL.dark, { topH: 1 });
      g.rect(footX + 3, footBot - 6, 4, 2, C.darkHi); // subtle ankle collar
      // Faceted 3D boot
      drawBootFront2(g, footX, footBot, footX < 32, back);
      // Forward knee block over the top of the shin
      g.box(hipX - 1, hipY, 8, 6, PAL.dark, { topH: 2, chamferTop: true });
      if (!back) g.box(hipX, hipY + 1, 6, 4, PAL.silver, { topH: 1 });
      return;
    }

    // Upper thigh (hipY .. kneeY)
    const thighH = Math.max(4, kneeY - hipY + 2);
    g.box(hipX, hipY, 6, thighH, PAL.dark, { topH: 1 });
    g.rect(hipX, hipY, 6, 1, C.darkDeep); // cast shadow from pelvis

    // Lower shin (kneeY + 3 .. footBot - 4), slight A-stance shift toward footX
    const shinX = Math.round((hipX + footX + 2) / 2);
    const shinTop = kneeY + 3;
    const shinH = Math.max(4, footBot - 4 - shinTop);
    g.box(shinX, shinTop, 6, shinH, PAL.dark, { topH: 1 });
    // vertical armored bevel line down shin + subtle dark ankle joint (keeps silver knee & boot distinct!)
    if (shinH >= 4) g.rect(shinX + 2, shinTop + 1, 1, shinH - 2, C.darkHi);
    g.rect(shinX + 1, footBot - 6, 4, 2, C.darkLo);
    g.rect(shinX + 2, footBot - 6, 2, 1, C.darkHi);

    // Knee joint & signature PS1 silver knee pad
    g.rect(hipX, kneeY, 6, 4, C.darkDeep);
    if (!back) {
      g.box(shinX + 1, kneeY - 1, 4, 5, PAL.silver, { topH: 1 });
      g.hp(shinX, kneeY + 1, C.darkHi);
      g.hp(shinX + 5, kneeY + 1, C.darkLo);
    } else {
      // back of knee hinge
      g.rect(shinX + 1, kneeY, 4, 3, C.darkLo);
      g.rect(shinX + 1, kneeY + 1, 4, 1, C.darkDeep);
    }

    // Faceted 3D boot
    drawBootFront2(g, footX, footBot, footX < 32, back);
  }

  function drawBootFront2(g, fx, footBot, isLeft, back) {
    // 9px wide, 5px tall (footBot-4 .. footBot): dark heel collar + bright silver faceted toe wedge + sole
    const y = footBot - 4;
    const bx = isLeft ? fx + 1 : fx;
    g.box(bx, y, 9, 5, PAL.dark, { topH: 1, chamferTop: true });
    // Sole rim
    g.rect(bx, footBot - 1, 9, 1, C.silverLo);
    g.rect(bx, footBot, 9, 1, C.darkLo);
    if (!back) {
      // Faceted bright silver toe slope angled slightly outward
      const tx = isLeft ? bx + 1 : bx + 2;
      g.box(tx, y, 6, 4, PAL.silver, { topH: 1 });
      g.rect(tx + 1, y, 4, 1, C.silverTop);
      g.rect(tx + 1, y + 1, 4, 1, C.silverHi);
      g.rect(tx, y + 3, 6, 1, C.silverLo);
      // subtle ankle bolt on outer collar
      g.hp(isLeft ? bx + 7 : bx + 1, y + 2, C.darkHi);
    } else {
      // Back heel plate
      g.rect(bx + 2, y + 1, 5, 2, C.darkHi);
      g.rect(bx + 2, y + 2, 5, 1, C.silverLo);
    }
  }

  // Draws one articulated front/back arm hanging down (side: -1 left, +1 right)
  function drawArmDown2(g, side, y0, swing) {
    const shX = side < 0 ? 12 : 46;
    const ax = side < 0 ? 18 : 44; // shoulder axle connecting to torso

    // Axle joint linking torso to shoulder
    g.rect(ax, y0 + 17, 2, 4, C.darkDeep);
    g.rect(ax, y0 + 18, 2, 1, C.darkHi);

    // Shoulder block (6x7) with 2.5D top plane & rivet
    g.box(shX, y0 + 16, 6, 7, PAL.dark, { topH: 2, chamferTop: true });
    g.hp(shX + (side < 0 ? 2 : 3), y0 + 19, C.silverLo);

    // Upper arm + signature PS1 silver upper-arm band
    const uaX = shX + (side < 0 ? 0 : 1);
    const uaH = 6 + swing;
    g.box(uaX, y0 + 23, 5, Math.max(4, uaH), PAL.dark, { topH: 1 });
    g.box(uaX, y0 + 26 + swing, 5, 2, PAL.silver, { topH: 1 });

    // Recessed elbow joint
    const elY = y0 + 28 + swing;
    g.rect(uaX + (side < 0 ? 1 : 0), elY, 4, 3, C.darkDeep);
    g.rect(uaX + (side < 0 ? 1 : 0), elY + 1, 4, 1, C.darkHi);

    // Forearm + bright silver wrist cuff (angled subtly outward by 1px)
    const faX = shX + (side < 0 ? -1 : 2);
    const faY = elY + 3;
    g.box(faX, faY, 5, 2, PAL.dark, { topH: 1 });
    g.box(faX, faY + 2, 5, 5, PAL.silver, { topH: 1 });

    // Splayed 3-finger / claw mechanical hand
    const hy = faY + 7;
    g.box(faX, hy, 5, 2, PAL.dark, { topH: 1 });
    if (side < 0) {
      g.rect(faX, hy + 2, 2, 3, C.darkLo); // outer fingers
      g.hp(faX, hy + 2, C.darkHi);
      g.rect(faX + 3, hy + 2, 2, 2, C.dark); // inner thumb
    } else {
      g.rect(faX + 3, hy + 2, 2, 3, C.darkLo); // outer fingers
      g.hp(faX + 3, hy + 2, C.darkHi);
      g.rect(faX, hy + 2, 2, 2, C.dark); // inner thumb
    }
  }

  // Draws a raised / waving arm (side: -1 left, +1 right, wob: 0|1)
  function drawArmUp2(g, side, y0, wob) {
    const shX = side < 0 ? 12 : 46;
    const ax = side < 0 ? 18 : 44;

    // Axle + raised shoulder
    g.rect(ax, y0 + 17, 2, 4, C.darkDeep);
    g.box(shX, y0 + 16, 6, 6, PAL.dark, { topH: 2, chamferTop: true });
    g.hp(shX + (side < 0 ? 2 : 3), y0 + 19, C.silverLo);

    // Upper arm angled outward & up
    const uaX = side < 0 ? 9 : 50;
    g.box(uaX, y0 + 12, 5, 5, PAL.dark, { topH: 1 });
    g.box(uaX, y0 + 13, 5, 2, PAL.silver, { topH: 1 });

    // Solid elbow joint + raised silver forearm (clean 1px wobble so elbow never detaches)
    const wx = side < 0 ? -wob : wob;
    const elX = side < 0 ? 8 : 51;
    g.rect(elX, y0 + 10, 5, 3, C.darkDeep);
    g.rect(elX + 1, y0 + 11, 3, 1, C.darkHi);
    const faX = (side < 0 ? 7 : 52) + wx;
    g.box(faX, y0 + 4, 5, 6, PAL.silver, { topH: 1 });
    g.box(faX, y0 + 9, 5, 2, PAL.dark, { topH: 0 });

    // Open waving claw at top
    const hy = y0 - 2;
    g.box(faX, hy + 3, 5, 3, PAL.dark, { topH: 1 });
    g.rect(faX, hy, 2, 3, C.darkLo);
    g.hp(faX, hy, C.darkHi);
    g.rect(faX + 3, hy, 2, 3, C.dark);
    g.hp(faX + 3, hy, C.darkHi);
  }

  // Upper arm bent forward to hold a prop (screen-right arm)
  function drawHoldArmFront2(g, y0) {
    g.rect(44, y0 + 17, 2, 4, C.darkDeep);
    g.box(46, y0 + 16, 6, 7, PAL.dark, { topH: 2, chamferTop: true });
    g.hp(49, y0 + 19, C.silverLo);
    g.box(47, y0 + 23, 5, 6, PAL.dark, { topH: 1 });
    g.box(47, y0 + 26, 5, 2, PAL.silver, { topH: 1 });
    g.rect(47, y0 + 29, 4, 3, C.darkDeep);
  }

  function drawFront2(g, p, back) {
    const f = p.frame;
    const bob = p.jumping || p.held ? 0 : p.walking ? (f % 2 ? -1 : 0) : p.breathe ? -1 : 0;
    const y0 = 8 + bob + (p.seated ? SEAT : 0) - (p.jolt ? 3 : 0);

    // ---- Legs ----
    const hipY = y0 + 43;
    if (p.held) {
      const dx = (p.sway || 0) * 2;
      drawLegFront2(g, 24 + dx, 21 + dx, hipY, 2, false, back);
      drawLegFront2(g, 34 + dx, 33 + dx, hipY, 2, false, back);
    } else if (p.seated) {
      drawLegFront2(g, 20, 16, hipY, 0, true, back);
      drawLegFront2(g, 38, 38, hipY, 0, true, back);
    } else if (p.jumping) {
      drawLegFront2(g, 20, 16, hipY, 6, false, back);
      drawLegFront2(g, 38, 38, hipY, 6, false, back);
    } else if (p.walking) {
      const liftL = f === 0 ? 4 : 0;
      const liftR = f === 2 ? 4 : 0;
      drawLegFront2(g, 21, 17, hipY, liftL, false, back);
      drawLegFront2(g, 37, 37, hipY, liftR, false, back);
    } else {
      drawLegFront2(g, 21, 17, hipY, 0, false, back);
      drawLegFront2(g, 37, 37, hipY, 0, false, back);
    }

    // ---- Arms ----
    const prop = PROPS2[p.prop] ? p.prop : null;
    const swing = p.walking ? (f === 0 ? 2 : f === 2 ? -2 : 0) : 0;
    if (p.jumping || p.held) {
      drawArmUp2(g, -1, y0, 0);
      if (prop) drawHoldArmFront2(g, y0); else drawArmUp2(g, 1, y0, 0);
    } else {
      drawArmDown2(g, -1, y0, swing);
      if (prop) drawHoldArmFront2(g, y0);
      else if (p.waving) drawArmUp2(g, 1, y0, f % 2);
      else drawArmDown2(g, 1, y0, -swing);
    }

    // ---- Pelvis (sculpted PS1 silver armor over dark hip frame) ----
    const pelY = y0 + 39;
    g.rect(22, pelY, 20, 6, C.darkDeep); // hip socket backing
    g.box(22, pelY, 20, 3, PAL.silver, { topH: 1 }); // bright top pelvis belt
    g.box(25, pelY + 2, 14, 3, PAL.silver, { topH: 0 }); // tapered mid armor
    g.box(28, pelY + 4, 8, 3, PAL.silver, { topH: 0 }); // center guard
    // dark central pelvis seam / codpiece recess
    g.rect(30, pelY + 3, 4, 4, C.darkLo);
    g.rect(31, pelY + 4, 2, 3, C.darkDeep);
    // hip socket bolts
    g.hp(23, pelY + 4, C.darkHi);
    g.hp(40, pelY + 4, C.darkHi);

    // ---- Ribbed Dark Waist (separates chest from pelvis!) ----
    const waistY = y0 + 35;
    g.rect(24, waistY, 16, 4, C.darkDeep);
    g.box(25, waistY + 1, 14, 1, PAL.dark, { topH: 0, noBottom: true });
    g.rect(25, waistY + 1, 14, 1, C.darkHi);
    g.hp(38, waistY + 1, C.darkLo);
    g.rect(25, waistY + 3, 14, 1, C.dark);
    g.hp(25, waistY + 3, C.darkHi);
    g.hp(38, waistY + 3, C.darkLo);

    // ---- Torso / Chest (24x19, x=20..43, y=y0+16..y0+34) ----
    const ty = y0 + 16;
    g.box(20, ty, 24, 19, PAL.dark, { topH: 2, chamferTop: true });
    // recessed inner frame shadow around front panel
    g.rect(23, ty + 2, 18, 1, C.darkLo);
    g.rect(23, ty + 17, 18, 1, C.darkDeep);

    // Silver vertical side trim plates (left x=20..22, right x=41..43)
    g.box(20, ty + 1, 3, 17, PAL.silver, { topH: 1 });
    g.rect(23, ty + 2, 1, 15, C.darkDeep); // inner seam
    g.hp(21, ty + 3, C.silverLo); g.hp(21, ty + 15, C.silverLo); // rivets

    g.box(41, ty + 1, 3, 17, PAL.silver, { topH: 1 });
    g.rect(40, ty + 2, 1, 15, C.darkDeep); // inner seam
    g.hp(42, ty + 3, C.silverLo); g.hp(42, ty + 15, C.silverLo); // rivets

    if (!back) {
      drawChevron2(g, 32, ty + 3);
      drawChestGrille2(g, 32, ty + 11);
    } else {
      // Recessed rear battery hatch with screws & cooling ribs
      g.rect(25, ty + 4, 14, 12, C.darkDeep);
      g.box(26, ty + 5, 12, 10, PAL.dark, { topH: 0 });
      for (const sx of [27, 36]) {
        g.hp(sx, ty + 6, C.silver);
        g.hp(sx, ty + 13, C.silverLo);
      }
      for (const ry of [8, 10, 12]) g.rect(29, ty + ry, 6, 1, C.darkDeep);
    }

    // ---- Head & Neck ----
    drawHeadFront2(g, p, y0, back);

    // ---- Prop held in screen-right claw (hidden from behind) ----
    if (prop && !back) {
      const rows = PROPS2[prop];
      const px0 = 51 - rows[0].length;
      const py0 = y0 + 32 - rows.length;
      drawProp(g, rows, px0, py0, true);
      // Silver wrist cuff & dark claw gripping the prop's right side
      g.box(49, y0 + 27, 4, 5, PAL.silver, { topH: 1 });
      g.box(49, y0 + 25, 4, 3, PAL.dark, { topH: 1 });
    }
  }

  // ---- Side view (drawn facing right, mirrored for left) ----

  function drawLegSide2(g, hipX, footX, hipY, lift, far, bendKnee = 0) {
    const pal = far ? PAL.darkFar : PAL.dark;
    const sPal = far ? PAL.silverFar : PAL.silver;
    const footBot = 78 - lift;
    const kneeY = Math.min(footBot - 15, hipY + 9);
    const kneeX = Math.round((hipX + footX) / 2) + (footX > hipX ? 1 : 0) + bendKnee;

    // Upper thigh connecting hipX -> kneeX
    const thighH = Math.max(4, kneeY - hipY + 2);
    for (let j = 0; j < thighH; j++) {
      const t = thighH > 1 ? j / (thighH - 1) : 0;
      const x = Math.round(hipX + (kneeX - hipX) * t);
      g.rect(x, hipY + j, 7, 1, pal.mid);
      g.hp(x, hipY + j, pal.lo);
      g.hp(x + 6, hipY + j, pal.hi);
    }
    if (!far) g.rect(hipX, hipY, 7, 1, C.darkDeep);

    // Lower shin connecting kneeX -> footX
    const shinTop = kneeY + 3;
    const shinH = Math.max(4, footBot - 4 - shinTop);
    for (let j = 0; j < shinH; j++) {
      const t = shinH > 1 ? j / (shinH - 1) : 0;
      const x = Math.round(kneeX + (footX - kneeX) * t);
      g.rect(x, shinTop + j, 7, 1, pal.mid);
      g.hp(x, shinTop + j, pal.lo);
      g.hp(x + 6, shinTop + j, pal.hi);
    }

    // Knee hinge + silver knee pad on front edge
    g.rect(kneeX, kneeY, 7, 4, C.darkDeep);
    g.box(kneeX + 4, kneeY - 1, 4, 5, sPal, { topH: 1 });
    if (!far) g.hp(kneeX + 2, kneeY + 1, C.darkHi);

    // Subtle ankle joint collar (keeps silver knee pad and silver toe distinct)
    g.rect(footX + 1, footBot - 6, 5, 2, far ? C.outline : C.darkLo);

    // Faceted 3D boot (11px long facing right: dark heel + bright silver sloped toe + sole)
    const by = footBot - 4;
    g.box(footX - 1, by, 11, 5, pal, { topH: 1, chamferTop: true });
    if (!far) g.rect(footX - 1, footBot - 1, 11, 1, C.silverLo);
    g.rect(footX - 1, footBot, 11, 1, far ? C.outline : C.darkLo);
    g.box(footX + 5, by, 5, 4, sPal, { topH: 1 });
    if (!far) {
      g.rect(footX + 6, by, 3, 1, C.silverTop);
      g.hp(footX + 1, by + 2, C.darkHi); // ankle bolt
    }
  }

  function drawSitLegSide2(g, x, hipY, far) {
    const pal = far ? PAL.darkFar : PAL.dark;
    const sPal = far ? PAL.silverFar : PAL.silver;
    const footBot = 78;
    // Horizontal thigh forward
    g.box(x, hipY - 1, 14, 6, pal, { topH: 1 });
    // Vertical shin down
    const shinX = x + 9;
    g.box(shinX, hipY + 4, 6, footBot - 4 - (hipY + 4), pal, { topH: 0 });
    // Silver knee cap at the front corner
    g.box(shinX + 3, hipY, 4, 5, sPal, { topH: 1 });
    // Faceted 3D boot planted on the floor
    const by = footBot - 4;
    g.box(shinX - 1, by, 12, 5, pal, { topH: 1, chamferTop: true });
    if (!far) g.rect(shinX - 1, footBot - 1, 12, 1, C.silverLo);
    g.rect(shinX - 1, footBot, 12, 1, far ? C.outline : C.darkLo);
    g.box(shinX + 6, by, 5, 4, sPal, { topH: 1 });
    if (!far) g.rect(shinX + 7, by, 3, 1, C.silverTop);
  }

  function drawSide2(g, p) {
    const f = p.frame;
    const bob = p.jumping || p.held ? 0 : p.walking ? (f % 2 ? -1 : 0) : p.breathe ? -1 : 0;
    const y0 = 8 + bob + (p.seated ? SEAT : 0) - (p.jolt ? 3 : 0);
    const hipY = y0 + 43;

    // ---- Far arm peeking slightly behind torso when walking ----
    const armSwing = p.walking ? (f === 0 ? -4 : f === 2 ? 4 : 0) : 0;
    if (p.walking && armSwing !== 0 && !p.waving && !p.jumping && !p.held && !PROPS2[p.prop]) {
      const fx = 29 - armSwing;
      g.box(fx, y0 + 29, 5, 9, PAL.darkFar, { topH: 0 });
      g.box(fx, y0 + 34, 5, 4, PAL.silverFar, { topH: 0 });
      g.rect(fx + 1, y0 + 38, 4, 4, C.darkDeep);
    }

    // ---- Legs (far first, then near) ----
    if (p.seated) {
      drawSitLegSide2(g, 24, hipY, true);
      drawSitLegSide2(g, 27, hipY, false);
    } else if (p.held) {
      const d = (p.sway || 0) * 2;
      drawLegSide2(g, 27, 26 + d, hipY, 2, true);
      drawLegSide2(g, 29, 28 + d, hipY, 2, false);
    } else if (p.jumping) {
      drawLegSide2(g, 27, 21, hipY, 7, true);
      drawLegSide2(g, 29, 34, hipY, 4, false, 1);
    } else if (p.walking) {
      if (f === 0) { drawLegSide2(g, 28, 21, hipY, 0, true); drawLegSide2(g, 28, 35, hipY, 0, false); }
      else if (f === 1) { drawLegSide2(g, 28, 27, hipY, 4, true, 3); drawLegSide2(g, 28, 28, hipY, 0, false); }
      else if (f === 2) { drawLegSide2(g, 28, 35, hipY, 0, true); drawLegSide2(g, 28, 21, hipY, 0, false); }
      else { drawLegSide2(g, 28, 28, hipY, 0, true); drawLegSide2(g, 28, 27, hipY, 4, false, 3); }
    } else {
      drawLegSide2(g, 26, 26, hipY, 0, true);
      drawLegSide2(g, 29, 29, hipY, 0, false);
    }

    // ---- Pelvis & Ribbed Waist ----
    const pelY = y0 + 39;
    g.box(25, pelY, 14, 6, PAL.dark, { topH: 1 });
    g.box(31, pelY, 8, 4, PAL.silver, { topH: 1 });
    g.rect(26, y0 + 35, 11, 4, C.darkDeep);
    g.rect(26, y0 + 36, 11, 1, C.darkHi);
    g.rect(26, y0 + 38, 11, 1, C.dark);

    // ---- Torso (sleek side box with dominant silver side plate) ----
    const ty = y0 + 16;
    g.box(22, ty, 19, 19, PAL.dark, { topH: 2, chamferTop: true });
    // front chest grille lip peeking on right edge
    g.rect(40, ty + 11, 1, 5, C.silver);
    // Silver side armor plate with panel seam & rivets
    g.box(25, ty + 2, 13, 15, PAL.silver, { topH: 1 });
    g.rect(26, ty + 9, 11, 1, C.silverLo);
    g.hp(35, ty + 4, C.silverLo); g.hp(35, ty + 3, C.silverHi);
    g.hp(35, ty + 13, C.silverLo); g.hp(35, ty + 12, C.silverHi);

    // ---- Neck & Head (facing right) ----
    g.rect(28, y0 + 13, 6, 3, C.darkLo);
    g.rect(28, y0 + 13, 6, 1, C.darkDeep);
    g.rect(31, y0 + 14, 2, 2, C.darkHi);

    // Head cube (16x13)
    g.box(24, y0, 16, 13, PAL.dark, { topH: 2, chamferTop: true });
    // Rear head chamfer detail
    g.rect(25, y0 + 4, 1, 6, C.darkLo);
    // Side scope barrel mounted on side of head
    g.box(27, y0 + 4, 8, 4, PAL.dark, { topH: 1 });
    g.rect(28, y0 + 6, 5, 1, C.darkDeep); // barrel groove
    const sc = scope(p.status, false);
    if (sc.halo) g.rect(33, y0 + 4, 2, 3, sc.halo);
    if (sc.light) {
      g.rect(34, y0 + 5, 2, 2, sc.light);
      if (sc.lit) g.hp(34, y0 + 5, mix(sc.light, WHITE, 0.55));
    }

    // Protruding front eye bezel & glowing cyan lens on the right side of head
    g.box(38, y0 + 2, 5, 9, PAL.dark, { topH: 1 });
    g.rect(39, y0 + 3, 4, 7, C.darkDeep);
    let ly = y0 + 3, lh = 7, lw = 4, lx = 39;
    if (p.mood === 'surprised') { ly = y0 + 2; lh = 8; }
    else if (p.mood === 'curious') { ly = y0 + 2; lh = 8; }
    drawLens2(g, p, lx, ly, lw, lh, clampLook(p.look) > 0);

    // ---- Near Arm (edged in dark shadow so it pops off the silver side plate) ----
    const prop = PROPS2[p.prop] ? p.prop : null;
    // Shoulder cap
    g.rect(27, ty, 9, 8, C.darkDeep);
    g.box(28, ty + 1, 7, 6, PAL.dark, { topH: 2, chamferTop: true });
    g.hp(31, ty + 4, C.silverLo);

    if (prop) {
      // Holding prop out in front at chest height
      g.rect(34, ty + 4, 9, 6, C.darkDeep);
      g.box(35, ty + 5, 7, 4, PAL.dark, { topH: 1 });
      g.box(39, ty + 5, 4, 4, PAL.silver, { topH: 1 });
      const rows = PROPS2[prop];
      drawProp(g, rows, 45, y0 + 27 - rows.length, true);
      g.box(42, ty + 4, 4, 5, PAL.dark, { topH: 1 });
    } else if (p.waving || p.jumping || p.held) {
      // Upper arm forward + raised silver forearm + waving claw
      g.rect(34, ty + 2, 10, 6, C.darkDeep);
      g.box(35, ty + 3, 9, 4, PAL.dark, { topH: 1 });
      g.box(38, ty + 3, 3, 4, PAL.silver, { topH: 1 });
      const wx = (f % 2) * 2;
      g.box(43 + wx, y0 + 10, 6, 9, PAL.silver, { topH: 1 });
      g.box(43 + wx, y0 + 17, 6, 2, PAL.dark, { topH: 0 });
      // Waving claw
      g.box(43 + wx, y0 + 6, 6, 4, PAL.dark, { topH: 1 });
      g.rect(45 + wx, y0 + 6, 2, 2, C.darkDeep); // between fingers
    } else {
      // Articulated hanging / swinging near arm
      const s = armSwing;
      const uaX = 28 + Math.round(s * 0.4);
      g.rect(uaX - 1, ty + 7, 8, 6, C.darkDeep);
      g.box(uaX, ty + 7, 6, 6, PAL.dark, { topH: 1 });
      g.box(uaX, ty + 10, 6, 2, PAL.silver, { topH: 1 }); // upper-arm band

      const faX = 28 + s;
      const faY = ty + 13;
      g.rect(faX - 1, faY, 8, 8, C.darkDeep);
      g.box(faX, faY, 6, 2, PAL.dark, { topH: 0 });
      g.box(faX, faY + 2, 6, 5, PAL.silver, { topH: 1 }); // silver forearm cuff

      const hy = faY + 7;
      g.box(faX, hy, 6, 3, PAL.dark, { topH: 1 });
      g.rect(faX + 2, hy + 2, 2, 2, C.darkDeep); // claw notch
      g.rect(faX, hy + 3, 2, 2, C.darkLo);
      g.rect(faX + 4, hy + 3, 2, 2, C.dark);
    }
  }

  // Directional metallic silhouette rim (PS1-style crisp edge that reads cleanly on both
  // dark and light desktops without looking like a heavy flat cartoon ink outline).
  function outlinePS1(buf, w, h) {
    const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && buf[(y * w + x) * 4 + 3] === 255;
    const edge = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (solid(x, y)) continue;
        const u = solid(x, y - 1), d = solid(x, y + 1), l = solid(x - 1, y), r = solid(x + 1, y);
        if (!u && !d && !l && !r) continue;
        // Bottom/right shadow edges (or under soles at y = h-1) get deep shadow rim;
        // top/left lit edges get cool metallic steel rim.
        const shadow = u || l || y === h - 1;
        edge.push([y * w + x, shadow ? C.rimShd : C.rimLit]);
      }
    }
    for (const [i, c] of edge) {
      buf[i * 4] = c[0]; buf[i * 4 + 1] = c[1]; buf[i * 4 + 2] = c[2]; buf[i * 4 + 3] = 255;
    }
  }

  // =========================================================================
  // COMPACT 32x40 LEGACY ICON RENDERER (res = 1, for 16-20 px icons)
  // =========================================================================

  function lensBox1(mood, box, housing) {
    if (mood === 'surprised') return { x: housing.x, y: housing.y, w: housing.w, h: box.h + 1 };
    if (mood === 'curious') return { ...box, y: box.y - 1, h: box.h + 1 };
    return box;
  }

  function lens1(g, p, x, y, w, h, hiAt = x) {
    const status = p.status || {};
    let L = LENS[status.health] || LENS.ok;
    if (p.dim) L = { lens: mix(L.lens, L.lo, 0.45), hi: mix(L.hi, L.lens, 0.5), lo: L.lo };
    const lit = typeof p.lensGlow === 'number' ? mix(L.lens, L.hi, Math.min(1, Math.max(0, p.lensGlow))) : p.mouth ? L.hi : L.lens;
    if (p.blink) { g.rect(x + (w > 2 ? 0 : 1), y + 1, w > 2 ? w : 1, 1, L.lo); return; }
    g.rect(x, y, w, h, lit);
    if (w > 2) g.rect(x + 1, y + 1, w - 2, 1, L.lo); else g.px(x + 1, y + h - 1, L.lo);
    g.px(hiAt, y, L.hi);
    if (status.thinking) {
      const col = Math.min(w - 1, Math.floor((SWEEP[(status.t || 0) % STEPS] * w) / 4));
      g.rect(x + col, y, 1, h, L.hi);
    }
    const shut = C.darkLo, lid = C.darkHi;
    if (p.mood === 'happy') {
      g.rect(x, y + h - 1, w, 1, shut);
      if (w > 2) g.rect(x + 1, y + h - 2, w - 2, 1, shut); else g.px(x, y + h - 2, shut);
    } else if (p.mood === 'concerned') {
      g.rect(x, y, w, 1, lid);
      g.px(w > 2 ? x : x + 1, y + 1, lid);
    } else if (p.mood === 'sleepy') {
      g.rect(x, y, w, h - 1, lid);
      g.rect(x, y + h - 2, w, 1, C.outline);
    }
  }

  function drawScope1(g, s, x, y, haloX) {
    if (s.halo) g.px(haloX, y, s.halo);
    if (s.light) g.px(x, y, s.light);
  }

  function legsFront1(g, top, liftL, liftR, spread, dx = 0, seated = false) {
    const leg = (x, lift, footX) => {
      const bottom = FOOT - lift;
      g.rect(x, top, 4, bottom - 3 - top, C.dark);
      g.rect(x + 3, top, 1, bottom - 3 - top, C.darkLo);
      g.rect(x, top + 1, 4, 1, C.darkHi);
      g.rect(x + 1, bottom - 6, 2, 2, C.silver);
      g.rect(footX, bottom - 3, 7, 3, C.dark);
      g.rect(footX, bottom - 1, 7, 1, C.silverLo);
      g.rect(footX + 2, bottom - 3, 3, 2, C.silver);
      g.rect(footX + 2, bottom - 3, 3, 1, C.silverHi);
      if (seated) {
        g.rect(x - 1, top, 6, 2, C.dark);
        g.rect(x, top, 4, 1, C.darkHi);
      }
    };
    leg(10 - spread + dx, liftL, 8 - spread + dx);
    leg(18 + spread + dx, liftR, 17 + spread + dx);
  }

  function drawFront1(g, p, back) {
    const f = p.frame;
    const bob = p.jumping || p.held ? 0 : p.walking ? (f % 2 ? -1 : 0) : p.breathe ? -1 : 0;
    const y0 = 7 + bob + (p.seated ? SEAT_U : 0) - (p.jolt ? 2 : 0);

    if (p.held) legsFront1(g, y0 + 20, 0, 0, -1, p.sway || 0);
    else if (p.seated) legsFront1(g, y0 + 20, 0, 0, 1, 0, true);
    else if (p.jumping) legsFront1(g, y0 + 20, 3, 3, 1);
    else if (p.walking) legsFront1(g, y0 + 20, f === 0 ? 2 : 0, f === 2 ? 2 : 0, 0);
    else legsFront1(g, y0 + 20, 0, 0, 0);

    const swing = p.walking ? (f === 0 ? 1 : f === 2 ? -1 : 0) : 0;
    const shoulder = (x) => g.rect(x, y0 + 8, 3, 3, C.darkHi);
    const arm = (x, dy) => {
      shoulder(x);
      g.rect(x, y0 + 11, 3, 3 + dy, C.dark);
      g.rect(x, y0 + 14 + dy, 3, 3, C.silver);
      g.rect(x, y0 + 14 + dy, 1, 3, C.silverHi);
      g.rect(x, y0 + 17 + dy, 3, 2, C.darkLo);
      g.px(x + 1, y0 + 18 + dy, C.outline);
    };
    const armUp = (x, out, wob) => {
      shoulder(x);
      g.rect(x + out, y0 + 6, 3, 3, C.dark);
      g.rect(x + out * 2 + wob, y0 + 2, 3, 4, C.silver);
      g.rect(x + out * 2 + wob, y0 + 2, 1, 4, C.silverHi);
      g.rect(x + out * 2 + wob, y0 - 1, 3, 3, C.darkLo);
      g.px(x + out * 2 + wob + 1, y0 - 1, C.outline);
    };
    const holdArm = (x) => { shoulder(x); g.rect(x, y0 + 11, 3, 2, C.dark); };
    const prop = PROPS1[p.prop] ? p.prop : null;
    if (p.jumping || p.held) { armUp(5, -1, 0); if (prop) holdArm(24); else armUp(24, 1, 0); }
    else {
      arm(5, swing);
      if (prop) holdArm(24);
      else if (p.waving) armUp(24, 1, f % 2);
      else arm(24, -swing);
    }

    g.rect(10, y0 + 18, 12, 2, C.darkLo);
    g.rect(12, y0 + 18, 8, 3, C.silver);
    g.rect(12, y0 + 18, 8, 1, C.silverHi);
    g.rect(15, y0 + 19, 2, 2, C.darkLo);

    g.rect(8, y0 + 8, 16, 10, C.dark);
    g.rect(8, y0 + 8, 16, 1, C.darkHi);
    g.rect(8, y0 + 17, 16, 1, C.darkLo);
    for (const x of [8, 22]) {
      g.rect(x, y0 + 9, 2, 8, C.silver);
      g.rect(x, y0 + 9, 1, 8, x === 8 ? C.silverHi : C.silverLo);
    }
    if (!back) {
      g.rows(16, y0 + 10, [2, 4, 6], C.red);
      g.rect(13, y0 + 12, 6, 1, C.redLo);
      g.px(15, y0 + 12, C.dark); g.px(16, y0 + 12, C.dark);
      g.rect(12, y0 + 14, 8, 1, C.silver);
      g.rect(13, y0 + 15, 6, 1, C.silverLo);
    } else {
      g.rect(12, y0 + 10, 8, 6, C.darkHi);
      g.rect(12, y0 + 15, 8, 1, C.darkLo);
      g.px(13, y0 + 11, C.silver); g.px(18, y0 + 11, C.silver);
    }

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
      drawScope1(g, sc, 21 + hx, y0 + 2, 22 + hx);
      const housing = { x: 13 + hx, y: y0 + 1, w: 6, h: 5 };
      g.rect(housing.x, housing.y, housing.w, housing.h, C.darkLo);
      const b = lensBox1(p.mood, { x: 14 + hx, y: y0 + 2, w: 4, h: 3 }, housing);
      if (b.w < housing.w) b.x += clampLook(p.look);
      lens1(g, p, b.x, b.y, b.w, b.h);
    } else {
      drawScope1(g, sc, 10 + hx, y0 + 2, 9 + hx);
      g.rect(14 + hx, y0 + 2, 4, 1, C.darkLo);
      g.rect(14 + hx, y0 + 4, 4, 1, C.darkLo);
    }

    if (prop && !back) {
      const rows = PROPS1[prop];
      drawProp(g, rows, 24 - rows[0].length, y0 + 15 - rows.length, false);
      g.rect(24, y0 + 12, 2, 3, C.darkLo);
    }
  }

  function drawSide1(g, p) {
    const f = p.frame;
    const bob = p.jumping || p.held ? 0 : p.walking ? (f % 2 ? -1 : 0) : p.breathe ? -1 : 0;
    const y0 = 7 + bob + (p.seated ? SEAT_U : 0) - (p.jolt ? 2 : 0);
    const top = y0 + 20;

    const leg = (x, lift, far) => {
      const bottom = FOOT - lift;
      g.rect(x, top, 5, bottom - 3 - top, far ? C.darkLo : C.dark);
      if (!far) g.rect(x, top + 1, 5, 1, C.darkHi);
      g.rect(x - 1, bottom - 3, 9, 3, far ? C.darkLo : C.dark);
      if (!far) g.rect(x - 1, bottom - 1, 9, 1, C.silverLo);
      g.rect(x + 5, bottom - 3, 3, 2, far ? C.silverLo : C.silver);
      if (far) return;
      g.rect(x + 5, bottom - 3, 3, 1, C.silverHi);
      g.rect(x + 1, bottom - 6, 3, 2, C.silver);
    };
    const sitLeg = (x, far) => {
      const body = far ? C.darkLo : C.dark;
      g.rect(x, top - 1, 8, 3, body);
      g.rect(x + 5, top + 2, 4, FOOT - 3 - top - 2, body);
      g.rect(x + 4, FOOT - 3, 9, 3, body);
      if (!far) g.rect(x + 4, FOOT - 1, 9, 1, C.silverLo);
      g.rect(x + 10, FOOT - 3, 3, 2, far ? C.silverLo : C.silver);
      if (!far) g.rect(x + 6, top + 2, 2, 1, C.silver);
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

    g.rect(12, y0 + 18, 8, 3, C.darkLo);
    g.rect(17, y0 + 18, 3, 2, C.silver);
    g.rect(10, y0 + 8, 12, 10, C.dark);
    g.rect(10, y0 + 8, 12, 1, C.darkHi);
    g.rect(10, y0 + 17, 12, 1, C.darkLo);
    g.rect(12, y0 + 9, 9, 8, C.silver);
    g.rect(12, y0 + 9, 9, 1, C.silverHi);
    g.rect(12, y0 + 16, 9, 1, C.silverLo);
    g.px(19, y0 + 11, C.silverLo); g.px(19, y0 + 14, C.silverLo);

    g.rect(14, y0 + 7, 4, 1, C.darkLo);
    g.rect(12, y0, 8, 7, C.dark);
    g.rect(12, y0, 8, 1, C.darkHi);
    g.rect(12, y0 + 1, 1, 6, C.darkLo);
    g.rect(13, y0 + 3, 4, 2, C.darkHi);
    drawScope1(g, scope(p.status, false), 17, y0 + 3, 16);
    const housing = { x: 19, y: y0 + 1, w: 3, h: 5 };
    g.rect(housing.x, housing.y, housing.w, housing.h, C.darkLo);
    const b = lensBox1(p.mood, { x: 20, y: y0 + 2, w: 2, h: 3 }, housing);
    lens1(g, p, b.x, b.y, b.w, b.h, clampLook(p.look) > 0 ? b.x + b.w - 1 : b.x);

    const s = p.walking ? (f === 0 ? -2 : f === 2 ? 2 : 0) : 0;
    g.rect(13, y0 + 8, 5, 4, C.darkLo);
    g.rect(14, y0 + 9, 3, 2, C.darkHi);
    const prop = PROPS1[p.prop] ? p.prop : null;
    if (prop) {
      g.rect(17, y0 + 10, 5, 3, C.darkLo);
      g.rect(18, y0 + 11, 3, 1, C.darkHi);
      const rows = PROPS1[prop];
      drawProp(g, rows, 23, y0 + 13 - rows.length, false);
      g.rect(21, y0 + 9, 2, 4, C.darkLo);
    } else if (p.waving || p.jumping || p.held) {
      g.rect(17, y0 + 9, 6, 3, C.darkLo);
      g.rect(23, y0 + 5, 3, 6, C.darkLo);
      g.rect(23, y0 + 6, 3, 4, C.silver);
      g.rect(23, y0 + 6, 1, 4, C.silverHi);
      g.rect(23 + (f % 2), y0 + 2, 3, 3, C.darkLo);
    } else {
      g.rect(13, y0 + 12, 5, 3, C.darkLo);
      g.rect(14, y0 + 12, 3, 3, C.dark);
      g.rect(13 + s / 2, y0 + 15, 5, 4, C.darkLo);
      g.rect(14 + s / 2, y0 + 15, 3, 3, C.silver);
      g.rect(14 + s / 2, y0 + 15, 1, 3, C.silverHi);
      g.rect(14 + s, y0 + 18, 3, 2, C.darkLo);
    }
  }

  function outline1(buf, w, h) {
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
  // res: 4 (default) gives the 128 x 160 full-size art (src/sprite-hd.js); 2 gives the
  // 64 x 80 PS1 2.5D art (the Mac menu bar); 1 the compact 32 x 40 icon art (the tray).
  // The 64 x 80 and 32 x 40 renderers below are frozen as icon art.
  function draw(pose, res = 4) {
    if (res === 4) return HD.draw(pose);
    const p = Object.assign({ dir: 'front', frame: 0 }, pose);
    // side views are drawn facing right, then mirrored: flip screen-space directions first
    if (p.dir === 'left') { p.look = -(p.look || 0); p.sway = -(p.sway || 0); }
    if (res === 1) {
      const g = makeCanvas(W1, H1);
      if (p.dir === 'front') drawFront1(g, p, false);
      else if (p.dir === 'back') drawFront1(g, p, true);
      else drawSide1(g, p);
      outline1(g.buf, g.w, g.h);
      if (p.dir === 'left') mirror(g.buf, g.w, g.h);
      return g.buf;
    }
    const g = makeCanvas(W, H);
    if (p.dir === 'front') drawFront2(g, p, false);
    else if (p.dir === 'back') drawFront2(g, p, true);
    else drawSide2(g, p);
    outlinePS1(g.buf, g.w, g.h);
    if (p.dir === 'left') mirror(g.buf, g.w, g.h);
    return g.buf;
  }

  // Sizes are the full-size art's; draw(pose, res) gives (W / RES * res) x (H / RES * res).
  return {
    W: HD.W, H: HD.H, RES: 4, FOOT_Y: HD.FOOT_Y, CHAR_H: HD.CHAR_H, STEPS, SEAT: HD.SEAT,
    MOODS, PROPS: Object.keys(PROPS1), ANCHORS: HD.ANCHORS, draw,
  };
});
