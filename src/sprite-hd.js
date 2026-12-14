// Ai-01 at full size: 128x160 machined-mecha pixel art, drawn procedurally into a raw RGBA
// buffer (look upgrade, room ai-01-look-2026-12-14). Based on Gemini 4 Neon's Option B
// prototype (docs/preview/look-compare/option-b-proc.js), with Option A's details: the
// palette sampled from Ai-01-a.webp, one upper-left light, a rim light so the silhouette
// holds on a dark desktop, and muted knees and boots. Every pixel is fully on or off.
// src/sprite.js calls this for res 4 (the default); res 2 and 1 keep the older art for icons.
// Loads with a <script> tag (before sprite.js) and with require().
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcSpriteHD = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const W = 128, H = 160, FOOT_Y = H - 1, STEPS = 8, SEAT = 16;
  const TOP = 11; // standing still: the head's top outline row; CHAR_H runs from the row under it to FOOT_Y
  const CHAR_H = FOOT_Y - TOP; // 148
  const MOODS = ['neutral', 'happy', 'curious', 'sleepy', 'surprised', 'concerned'];
  const SWEEP = [0, 1, 2, 3, 3, 2, 1, 0];
  const WHITE = [255, 255, 255];

  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const clampLook = (v) => Math.max(-1, Math.min(1, Math.round(v || 0)));

  // Sampled from Ai-01-a.webp (Neon, #7714): cool navy-slate gunmetal, titanium silver.
  const C = {
    ink: hex('#090b10'),       // silhouette and plate seams
    abyss: hex('#161b26'),     // recessed joints, chest interior, CRT cavity
    darkLo: hex('#242c3b'),    // shadow-side gunmetal
    dark: hex('#384356'),      // main gunmetal
    darkHi: hex('#525f75'),    // lit gunmetal bevel; the rim light
    darkTop: hex('#707f95'),   // lit top edge
    silverDeep: hex('#5e6d80'),
    silverLo: hex('#93a2b6'),
    silver: hex('#b8c6d6'),
    silverHi: hex('#d8e2ed'),
    silverTop: hex('#f2f7fc'), // specular corners only
    redLo: hex('#76181c'),
    red: hex('#ba262a'),
    redHi: hex('#e23e38'),
    redSpec: hex('#f8705c'),
    scopeRed: hex('#e23a40'),  // the scope with no status (icons, README): today's plain red
  };

  const PAL = {
    dark:      { top: C.darkTop, hi: C.darkHi, mid: C.dark, lo: C.darkLo, deep: C.abyss },
    darkFar:   { top: C.dark, hi: C.dark, mid: C.darkLo, lo: C.abyss, deep: C.ink },
    silver:    { top: C.silverTop, hi: C.silverHi, mid: C.silver, lo: C.silverLo, deep: C.silverDeep },
    silverFar: { top: C.silver, hi: C.silver, mid: C.silverLo, lo: C.silverDeep, deep: C.darkLo },
    // knees and boot toes: one stop down so they don't read as white sneakers (Neon #7714)
    steel:     { top: C.silverHi, hi: C.silver, mid: C.silverLo, lo: C.silverDeep, deep: C.darkLo },
    steelFar:  { top: C.silverLo, hi: C.silverLo, mid: C.silverDeep, lo: C.darkHi, deep: C.darkLo },
  };
  // One upper-left light: plates on the far (screen-right) side of the body sit one stop darker.
  const SHADE = new Map([
    [PAL.dark, { top: C.darkHi, hi: mix(C.dark, C.darkHi, 0.5), mid: mix(C.dark, C.darkLo, 0.55), lo: C.abyss, deep: C.ink }],
    [PAL.silver, { top: C.silverHi, hi: C.silver, mid: mix(C.silver, C.silverLo, 0.55), lo: C.silverDeep, deep: C.darkLo }],
    [PAL.steel, { top: C.silver, hi: mix(C.silver, C.silverLo, 0.5), mid: mix(C.silverLo, C.silverDeep, 0.45), lo: C.darkHi, deep: C.darkLo }],
  ]);

  const LENS = {
    ok:      { deep: hex('#0a3b47'), lo: hex('#157e96'), mid: hex('#28cbe0'), glow: hex('#7af3ff'), hi: hex('#e0ffff') },
    limited: { deep: hex('#072b33'), lo: hex('#105a66'), mid: hex('#228d99'), glow: hex('#56b8c2'), hi: hex('#a8dce0') },
    offline: { deep: hex('#4f2b06'), lo: hex('#99550c'), mid: hex('#e89420'), glow: hex('#ffc866'), hi: hex('#fff0bd') },
  };

  // no status (icons, README): plain red, as before. A status without sensing: a dark lens.
  function scopeState(status) {
    if (!status) return { lit: false, plain: true };
    if (!status.sensing) return { lit: false };
    const breath = (1 - Math.cos((2 * Math.PI * (status.t || 0)) / STEPS)) / 2;
    return {
      lit: true,
      light: mix(C.redHi, C.redSpec, 0.25 + 0.7 * breath),
      halo: mix(C.redLo, C.redHi, 0.35 + 0.45 * breath),
    };
  }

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
    const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && buf[(y * w + x) * 4 + 3] === 255;

    // Machined mecha armor block: crisp dark ink frame + beveled metallic shading + optional rivets/chamfers
    const shadeFrom = { x: Infinity }; // set per view: plates centred right of x take the shaded ramp
    const plate = (x, y, ww, hh, pal, opts = {}) => {
      const x0 = Math.round(x), y0 = Math.round(y), w0 = Math.round(ww), h0 = Math.round(hh);
      if (!opts.lit && x0 + w0 / 2 > shadeFrom.x && SHADE.has(pal)) pal = SHADE.get(pal);
      if (w0 <= 2 || h0 <= 2) { rect(x0, y0, w0, h0, pal.mid); return; }
      const ink = opts.ink !== false;
      if (ink) rect(x0, y0, w0, h0, C.ink);
      const ix = ink ? x0 + 1 : x0;
      const iy = ink ? y0 + 1 : y0;
      const iw = ink ? w0 - 2 : w0;
      const ih = ink ? h0 - 2 : h0;
      if (iw <= 0 || ih <= 0) return;

      rect(ix, iy, iw, ih, pal.mid);
      // Left lit bevel
      if (iw >= 3) rect(ix, iy, 1, ih, pal.hi);
      if (iw >= 7) rect(ix + 1, iy + 1, 1, ih - 2, mix(pal.mid, pal.hi, 0.45));
      // Right & bottom shadow bevel
      if (iw >= 3) rect(ix + iw - 1, iy, 1, ih, pal.lo);
      if (iw >= 6) rect(ix + iw - 2, iy + 1, 1, ih - 2, mix(pal.mid, pal.lo, 0.55));
      if (ih >= 3) rect(ix, iy + ih - 1, iw, 1, pal.lo);
      if (ih >= 5) rect(ix + 1, iy + ih - 2, iw - 2, 1, mix(pal.mid, pal.lo, 0.4));
      // Top lit plane
      const topH = opts.topH !== undefined ? opts.topH : (ih >= 8 ? 2 : 1);
      if (topH > 0) {
        rect(ix, iy, iw, 1, pal.top);
        if (topH >= 2 && ih >= 5) rect(ix, iy + 1, iw, 1, pal.hi);
        if (iw >= 3) hp(ix + iw - 1, iy, pal.hi);
      }
      // Corner specular dot
      if (iw >= 4 && ih >= 4) hp(ix, iy, pal.top);
      // Optional panel seam
      if (opts.seamY) {
        rect(ix, iy + opts.seamY, iw, 1, C.ink);
        if (iy + opts.seamY + 1 < iy + ih) rect(ix, iy + opts.seamY + 1, iw, 1, pal.hi);
      }
      // Optional 4 corner rivets
      if (opts.rivets && iw >= 6 && ih >= 6) {
        for (const rx of [ix + 1, ix + iw - 2]) {
          for (const ry of [iy + 1, iy + ih - 2]) {
            hp(rx, ry, C.ink);
          }
        }
      }
      // Chamfer outer ink corners
      if (opts.chamferTop && w0 >= 6 && h0 >= 6) {
        clear(x0, y0); clear(x0 + w0 - 1, y0);
        hp(x0 + 1, y0, C.ink); hp(x0 + w0 - 2, y0, C.ink);
        hp(x0, y0 + 1, C.ink); hp(x0 + w0 - 1, y0 + 1, C.ink);
      }
      if (opts.chamferBot && w0 >= 6 && h0 >= 6) {
        clear(x0, y0 + h0 - 1); clear(x0 + w0 - 1, y0 + h0 - 1);
        hp(x0 + 1, y0 + h0 - 1, C.ink); hp(x0 + w0 - 2, y0 + h0 - 1, C.ink);
      }
    };

    // Rivet dot (2x2 dark-ringed metallic pin)
    const rivet = (x, y, light = false) => {
      hp(x, y, C.ink); hp(x + 1, y, C.ink);
      hp(x, y + 1, C.ink); hp(x + 1, y + 1, light ? C.silverHi : C.darkHi);
    };

    // Slotted circular bolt (shoulder/knee mechanical detail)
    const bolt = (cx, cy) => {
      rect(cx - 2, cy - 2, 5, 5, C.ink);
      rect(cx - 1, cy - 1, 3, 3, C.silverLo);
      hp(cx - 1, cy - 1, C.silverHi);
      // diagonal slot
      hp(cx - 1, cy - 1, C.ink); hp(cx, cy, C.ink); hp(cx + 1, cy + 1, C.ink);
      hp(cx + 1, cy - 1, C.silverTop);
    };

    // Exposed hydraulic piston/cable joint block
    const piston = (x, y, ww, hh, vertical = true) => {
      rect(x, y, ww, hh, C.ink);
      if (vertical) {
        for (let i = 1; i < ww - 1; i++) {
          const c = i % 3 === 1 ? C.silver : i % 3 === 2 ? C.darkHi : C.abyss;
          rect(x + i, y + 1, 1, Math.max(1, hh - 2), c);
        }
        // horizontal joint band across middle
        if (hh >= 6) {
          const my = y + (hh >> 1);
          rect(x + 1, my, ww - 2, 1, C.ink);
          rect(x + 1, my - 1, ww - 2, 1, C.darkLo);
        }
      } else {
        for (let j = 1; j < hh - 1; j++) {
          const c = j % 2 === 1 ? C.darkHi : C.abyss;
          rect(x + 1, y + j, Math.max(1, ww - 2), 1, c);
        }
      }
    };

    return { w, h, buf, hp, clear, rect, solid, plate, rivet, bolt, piston, shadeFrom };
  }

  // ---- Live CRT Visor (concentric cyan glow + pixel glyph + moods + health + thinking + audio glow) ----
  function drawCRT(g, p, x, y, vw, vh, hiRight = false) {
    const status = p.status || {};
    let L = LENS[status.health] || LENS.ok;
    if (p.dim) {
      L = {
        deep: L.deep,
        lo: mix(L.lo, L.deep, 0.5),
        mid: mix(L.mid, L.lo, 0.55),
        glow: mix(L.glow, L.mid, 0.5),
        hi: mix(L.hi, L.mid, 0.55),
      };
    }
    const glowAmt = typeof p.lensGlow === 'number' ? Math.min(1, Math.max(0, p.lensGlow)) : (p.mouth ? 1 : 0); // talking flashes at full glow, as before
    const midC = glowAmt > 0 ? mix(L.mid, L.glow, glowAmt * 0.7) : L.mid;
    const glowC = glowAmt > 0 ? mix(L.glow, WHITE, glowAmt * 0.5) : L.glow;
    const coreC = glowAmt > 0 ? mix(L.hi, WHITE, 0.5 + glowAmt * 0.5) : L.hi;

    g.rect(x, y, vw, vh, C.ink);
    g.rect(x + 1, y + 1, vw - 2, vh - 2, L.deep);

    if (p.blink) {
      const my = y + (vh >> 1);
      g.rect(x + 1, my, vw - 2, 1, L.lo);
      if (vw >= 6) g.rect(x + 2, my, vw - 4, 1, glowC);
      return;
    }

    // Outer cyan CRT glass fill with rounded inner bevel
    g.rect(x + 1, y + 1, vw - 2, vh - 2, L.lo);
    g.hp(x + 1, y + 1, L.deep); g.hp(x + vw - 2, y + 1, L.deep);
    g.hp(x + 1, y + vh - 2, L.deep); g.hp(x + vw - 2, y + vh - 2, L.deep);

    const padX = vw >= 10 ? (p.mood === 'surprised' ? 1 : 2) : 1;
    const padY = p.mood === 'surprised' ? 1 : 2;
    if (vw - padX * 2 > 0 && vh - padY * 2 > 0) {
      g.rect(x + padX, y + padY, vw - padX * 2, vh - padY * 2, midC);
    }

    // Glowing inner CRT core & center glyph
    const lookShift = vw >= 10 ? clampLook(p.look) * 2 : 0;
    const cx = x + (vw >> 1) + lookShift;
    const cy = y + (vh >> 1);
    if (vw >= 10) {
      const rw = p.mood === 'surprised' ? 5 : 4;
      const rh = p.mood === 'surprised' ? 4 : 3;
      g.rect(cx - rw, cy - rh, rw * 2, rh * 2, glowC);
      g.rect(cx - 2, cy - 2, 4, 4, coreC);
      // Tiny glowing glyph inside center core (matches Ai-01-a.webp!)
      g.rect(cx - 1, cy - 1, 2, 2, WHITE);
      g.hp(cx - 2, cy - 1, glowC); g.hp(cx + 1, cy - 1, glowC);
      if (glowAmt > 0.3) g.rect(cx - 4, cy, 8, 1, WHITE);
    } else {
      // Narrow side-view CRT core
      g.rect(x + 1, cy - 2, Math.max(2, vw - 2), 4, glowC);
      g.rect(x + (hiRight ? vw - 3 : 1), cy - 1, 2, 2, coreC);
    }

    // Subtle scanline notches along edges
    for (let sy = y + 2; sy < y + vh - 2; sy += 2) {
      g.hp(x + 1, sy, L.deep);
      g.hp(x + vw - 2, sy, L.deep);
    }

    // Thinking scan sweep
    if (status.thinking) {
      const span = Math.max(1, vw - 4);
      const col = Math.round((SWEEP[(status.t || 0) % STEPS] * span) / 3);
      g.rect(x + 1 + col, y + 1, Math.min(2, vw - 2), vh - 2, WHITE);
    }

    // Specular corner glint
    const gx = hiRight ? x + vw - 3 : x + 2;
    g.hp(gx, y + 2, WHITE);
    g.hp(gx, y + 3, L.hi);

    // Mood expressions
    if (p.mood === 'happy') {
      const steps = Math.min(4, Math.floor(vh / 2));
      for (let k = 0; k < steps; k++) {
        const cw = vw - 2 - k * 2;
        if (cw > 0) g.rect(x + 1 + k, y + vh - 2 - k, cw, 1, C.abyss);
      }
    } else if (p.mood === 'concerned') {
      const rows = Math.max(3, Math.floor(vh * 0.45));
      for (let k = 0; k < rows; k++) {
        const cw = Math.max(2, Math.round(((vw - 2) * (rows - k)) / rows));
        g.rect(x + 1, y + 1 + k, cw, 1, k === 0 ? C.darkTop : C.darkHi);
        g.hp(x + cw, y + 1 + k, C.ink);
      }
    } else if (p.mood === 'sleepy') {
      const cover = Math.max(4, vh - 5);
      g.rect(x + 1, y + 1, vw - 2, cover, C.darkHi);
      g.rect(x + 1, y + 1, vw - 2, 1, C.darkTop);
      g.rect(x + 1, y + cover, vw - 2, 1, C.ink);
    } else if (p.mood === 'curious') {
      g.rect(x + 1, y + 1, Math.min(6, vw - 3), 2, C.darkHi);
      g.rect(x + 1, y + 3, Math.min(6, vw - 3), 1, C.ink);
    }
  }

  // ---- 3-Triangle Beveled Red Chest Emblem + Crisp "Ai-01" Nameplate ----
  function drawRedTriangle(g, cx, topY, halfW, h) {
    // Draw dark outline triangle first
    for (let j = -1; j <= h; j++) {
      const span = j < 0 ? 0 : Math.min(halfW + 1, Math.round(((j + 1) * (halfW + 1)) / h));
      g.rect(cx - span, topY + j, span * 2 + 1, 1, C.ink);
    }
    // Fill beveled red triangle with horizontal metallic ridge shading (matches Ai-01-a.webp!)
    for (let j = 0; j < h; j++) {
      const span = Math.max(0, Math.round((j * halfW) / Math.max(1, h - 1)));
      for (let i = -span; i <= span; i++) {
        let col = C.red;
        if (j === 0 || (i === -span && j < h - 1)) col = C.redHi;
        else if (j === h - 1) col = C.redLo;
        else if (j % 2 === 1 && i < span - 1) col = mix(C.red, C.redHi, 0.55);
        else if (i >= span - 1) col = C.redLo;
        g.hp(cx + i, topY + j, col);
      }
    }
  }

  function drawChestEmblem(g, cx, y) {
    // Top triangle + two flanking base triangles forming the HelloAI / Ai-01 pyramid
    drawRedTriangle(g, cx, y, 6, 8);
    drawRedTriangle(g, cx - 7, y + 8, 6, 8);
    drawRedTriangle(g, cx + 7, y + 8, 6, 8);
  }

  const NAMEPLATE = [
    '.###..##.......###....##.',
    '##.##.........##.##..###.',
    '#####.##......##.##...##.',
    '##.##.##.####.##.##...##.',
    '##.##.##......##.##...##.',
    '##.##.##.......###....##.',
  ];
  function drawNameplate(g, cx, y) {
    const ox = cx - Math.floor(NAMEPLATE[0].length / 2);
    for (let j = 0; j < NAMEPLATE.length; j++) {
      for (let i = 0; i < NAMEPLATE[j].length; i++) {
        if (NAMEPLATE[j][i] === '#') {
          g.hp(ox + i, y + j, j < 2 ? C.silverTop : j < 4 ? C.silverHi : C.silver);
        }
      }
    }
  }

  // ---- 128x160 Props ----
  const PROPS = {
    clock: [
      '..rrrr......rrrr..',
      '.rrrrrr....rrrrrr.',
      '.rrrreeeeeeeerrrr.',
      '..eeffffkfffffee..',
      '.effffffkfffffffe.',
      '.effffffkfffffffe.',
      'efffffffkffffffffe',
      'efffffffkkkkkffffe',
      'effffffffffffffffe',
      '.effffffffffffffl.',
      '.efffffffffffffll.',
      '..eeffffffffffll..',
      '...eeelllllllle...',
      '..ll..........ll..',
    ],
    envelope: [
      'lffffffffffffffffl',
      'fllffffffffffffllf',
      'fffllffffffffllfff',
      'fffffllffffllfffff',
      'fffffffllllfffffff',
      'fffffffmmmmfffffff',
      'ffffffmrrrrfffffff',
      'ffffffrrrrrrffffff',
      'fffffffrrrrfffffff',
      'eeeeeeeeeeeeeeeeel',
    ],
  };
  const PROP_COL = { f: C.silverTop, e: C.silver, l: C.silverLo, k: C.ink, r: C.redHi, m: C.red };
  function drawProp(g, name, X, Y) {
    const rows = PROPS[name];
    if (!rows) return;
    const at = (i, j) => j >= 0 && j < rows.length && i >= 0 && i < rows[j].length && rows[j][i] !== '.';
    for (let j = -1; j <= rows.length; j++) {
      for (let i = -1; i <= rows[0].length; i++) {
        if (at(i, j) || !(at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1))) continue;
        g.hp(X + i, Y + j, C.ink);
      }
    }
    rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') g.hp(X + i, Y + j, PROP_COL[ch]); }));
  }

  // =========================================================================
  // FRONT / BACK RENDERER (128x160)
  // =========================================================================

  function drawHeadFront(g, p, y0, back) {
    const hx = p.mood === 'curious' ? (back ? -2 : 2) : 0;
    const cx = 64 + hx;

    // Hydraulic neck struts
    g.piston(58, y0 + 26, 12, 6, true);

    // Side mechanical ear pod (screen-left on front, screen-right on back)
    const earX = back ? cx + 14 : cx - 21;
    g.plate(earX, y0 + 9, 8, 12, PAL.dark, { topH: 1, chamferTop: true });
    g.plate(earX + (back ? 2 : 1), y0 + 11, 5, 8, PAL.silver, { topH: 1 });
    g.hp(earX + (back ? 4 : 2), y0 + 13, C.ink);
    g.hp(earX + (back ? 4 : 2), y0 + 16, C.ink);

    // Optical camera-scope pod (screen-right on front, screen-left on back)
    const scX = back ? cx - 23 : cx + 14;
    g.plate(scX, y0 + 6, 10, 9, PAL.dark, { topH: 1, chamferTop: true });
    g.plate(scX + 1, y0 + 7, 8, 7, PAL.silver, { topH: 1 });
    g.rect(scX + 2, y0 + 8, 6, 5, C.ink);
    const sc = scopeState(p.status);
    if (sc.lit) {
      g.rect(scX + 2, y0 + 8, 6, 5, sc.halo);
      g.rect(scX + 3, y0 + 9, 4, 3, sc.light);
      g.hp(scX + 3, y0 + 9, WHITE);
    } else if (sc.plain && !back) {
      g.rect(scX + 3, y0 + 9, 4, 3, C.scopeRed);
      g.hp(scX + 3, y0 + 9, C.redSpec);
    } else if (!back) {
      // Dark optical camera lens at rest (matches Ai-01-a.webp!)
      g.rect(scX + 3, y0 + 9, 4, 3, C.darkLo);
      g.rect(scX + 4, y0 + 10, 2, 1, C.abyss);
      g.hp(scX + 3, y0 + 9, C.darkTop);
    } else {
      g.rect(scX + 3, y0 + 9, 4, 3, C.darkLo);
    }

    // Layered head top dome with center seam
    g.plate(cx - 13, y0, 26, 7, PAL.dark, { topH: 2, chamferTop: true });
    g.rect(cx - 1, y0 + 1, 2, 5, C.silverLo);
    g.hp(cx - 1, y0 + 1, C.silverTop);

    // Main head block
    g.plate(cx - 15, y0 + 4, 30, 20, PAL.dark, { topH: 2, chamferTop: true });
    // Layered chin / jaw plate
    g.plate(cx - 12, y0 + 22, 24, 5, PAL.dark, { topH: 1, chamferBot: true });
    g.rect(cx - 10, y0 + 24, 20, 1, C.darkHi);

    if (!back) {
      // Thick beveled silver-trimmed CRT visor bezel
      g.plate(cx - 11, y0 + 5, 22, 17, PAL.silver, { topH: 1, chamferTop: true });
      g.plate(cx - 10, y0 + 6, 20, 15, PAL.dark, { topH: 1 });
      drawCRT(g, p, cx - 8, y0 + 7, 16, 13, false);
    } else {
      // Back of head: recessed rear panel + cooling vents + bolts
      g.plate(cx - 10, y0 + 7, 20, 13, PAL.dark, { topH: 0, rivets: true });
      for (let vy = 0; vy < 3; vy++) {
        g.rect(cx - 7, y0 + 10 + vy * 3, 14, 1, C.ink);
        g.rect(cx - 7, y0 + 11 + vy * 3, 14, 1, C.darkHi);
      }
    }
  }

  function drawBootFront(g, cx, footBot, isLeft, back) {
    // Chunky multi-plate armored boot (24px wide, 15px tall — broad mechanical stance)
    const bx = cx - 12;
    const by = footBot - 14;
    // Outer ankle guard & heel chassis
    g.plate(bx, by + 2, 24, 13, PAL.dark, { topH: 1, chamferTop: true });
    // Layered mechanical sole with toe treads
    g.rect(bx + 1, footBot - 2, 22, 2, C.darkLo);
    g.rect(bx + 2, footBot - 3, 20, 1, C.silverLo);
    g.rect(bx + 1, footBot, 22, 1, C.ink);
    if (!back) {
      // Side rotary ankle guard on outer edge
      const ax = isLeft ? bx + 17 : bx + 2;
      g.plate(ax, by, 5, 9, PAL.dark, { topH: 1 });
      g.rivet(ax + 1, by + 3, true);
      // Sloped titanium-silver toe armor plate
      const tx = isLeft ? bx + 1 : bx + 7;
      g.plate(tx, by + 2, 16, 10, PAL.steel, { topH: 2, chamferTop: true });
      g.rect(tx + 2, by + 3, 12, 1, isLeft ? C.silver : C.silverLo); g.hp(tx + 2, by + 3, C.silverTop); // one glint, not a white band
      g.rect(tx + 2, by + 7, 12, 1, C.ink); // horizontal toe plate seam
      g.hp(tx + 2, by + 9, C.ink); g.hp(tx + 13, by + 9, C.ink); // toe rivets
    } else {
      g.plate(bx + 3, by + 3, 18, 8, PAL.dark, { topH: 1, rivets: true });
    }
  }

  function drawLegFront(g, hipCx, footCx, hipY, lift, seated, back) {
    const footBot = FOOT_Y - lift;
    const kneeY = seated ? hipY + 5 : Math.min(footBot - 30, hipY + 19);
    const isLeft = hipCx < 64;

    if (seated) {
      // Foreshortened shin + boot + prominent raised forward knee armor
      const shinTop = kneeY + 10;
      const shinH = Math.max(8, footBot - 11 - shinTop);
      g.plate(footCx - 7, shinTop, 14, shinH, PAL.dark, { topH: 1, rivets: true });
      drawBootFront(g, footCx, footBot, isLeft, back);
      // Forward thigh/knee block
      g.plate(hipCx - 9, hipY, 18, 15, PAL.dark, { topH: 2, chamferTop: true });
      if (!back) g.plate(hipCx - 7, hipY + 2, 14, 11, PAL.steel, { topH: 2, rivets: true });
      return;
    }

    // Exposed hydraulic hip joint
    g.piston(hipCx - 5, hipY - 3, 10, 6, true);

    // Armored thigh (hipY + 2 .. kneeY + 2)
    const thighH = Math.max(10, kneeY - hipY + 2);
    g.plate(hipCx - 7, hipY + 2, 14, thighH, PAL.dark, { topH: 1, seamY: Math.floor(thighH * 0.55), rivets: true });

    // Armored shin with vertical central bevel & rear hydraulic rod
    const shinCx = Math.round((hipCx + footCx) / 2);
    const shinTop = kneeY + 8;
    const shinH = Math.max(10, footBot - 11 - shinTop);
    // Side hydraulic piston peeking on outer shin edge
    const pistX = isLeft ? shinCx + 5 : shinCx - 9;
    g.piston(pistX, shinTop + 2, 4, shinH - 2, true);
    g.plate(shinCx - 7, shinTop, 14, shinH, PAL.dark, { topH: 1, rivets: true });
    // Vertical recessed center shin seam
    if (shinH >= 12) {
      g.rect(shinCx - 1, shinTop + 3, 2, shinH - 6, C.abyss);
      g.rect(shinCx - 2, shinTop + 3, 1, shinH - 6, C.darkHi);
    }

    // Knee joint: cylindrical rotary knee guard on outer side + riveted silver knee pad!
    g.piston(shinCx - 6, kneeY - 1, 12, 10, true);
    const rotX = isLeft ? shinCx + 5 : shinCx - 10;
    g.plate(rotX, kneeY, 6, 9, PAL.dark, { topH: 1, chamferTop: true });
    g.bolt(rotX + 3, kneeY + 4);
    if (!back) {
      g.plate(shinCx - 6, kneeY - 2, 12, 12, PAL.steel, { topH: 2, chamferTop: true, rivets: true });
    } else {
      g.plate(shinCx - 6, kneeY, 12, 9, PAL.dark, { topH: 0, seamY: 4 });
    }

    drawBootFront(g, footCx, footBot, isLeft, back);
  }

  function drawHandFront(g, x, y, side, openUp = false) {
    // Articulated curved mechanical hand with palm, curled outer fingers & opposable thumb
    if (openUp) {
      g.plate(x, y + 6, 12, 8, PAL.dark, { topH: 1 });
      // Splayed fingers up
      g.plate(x, y, 4, 7, PAL.dark, { topH: 1 });
      g.plate(x + 4, y - 1, 4, 8, PAL.dark, { topH: 1 });
      g.plate(x + 8, y + 1, 4, 6, PAL.silver, { topH: 1 });
      return;
    }
    // Palm block
    g.plate(x, y, 12, 8, PAL.dark, { topH: 1, rivets: true });
    if (side < 0) {
      // Curved outer fingers (left) + dark-armored opposable thumb (inner right)
      g.plate(x, y + 7, 5, 7, PAL.dark, { topH: 1 });
      g.plate(x + 2, y + 11, 7, 4, PAL.dark, { topH: 1 });
      g.rect(x + 3, y + 12, 5, 1, C.silverLo); // finger knuckle highlight
      g.plate(x + 8, y + 7, 4, 5, PAL.dark, { topH: 1 }); // inner thumb
      g.hp(x + 9, y + 8, C.silver);
    } else {
      g.plate(x + 7, y + 7, 5, 7, PAL.dark, { topH: 1 });
      g.plate(x + 3, y + 11, 7, 4, PAL.dark, { topH: 1 });
      g.rect(x + 4, y + 12, 5, 1, C.silverLo);
      g.plate(x, y + 7, 4, 5, PAL.dark, { topH: 1 });
      g.hp(x + 2, y + 8, C.silver);
    }
  }

  function drawArmDown(g, side, y0, swing, breathX) {
    const shX = (side < 0 ? 22 : 91) + side * breathX;
    const ax = side < 0 ? 35 : 86;

    // Exposed hydraulic shoulder axle
    g.piston(ax, y0 + 34, 7, 10, false);

    // Broad armored shoulder block (15x16) with slotted circular bolt & corner rivets
    g.plate(shX, y0 + 30, 15, 16, PAL.dark, { topH: 2, chamferTop: true, rivets: true });
    g.bolt(shX + (side < 0 ? 6 : 8), y0 + 38);

    // Upper arm silver collar + exposed hydraulic bicep/elbow
    const uaX = shX + (side < 0 ? 1 : 2);
    g.plate(uaX, y0 + 45, 12, 6, PAL.silver, { topH: 1, rivets: true });
    const elH = Math.max(7, 9 + swing);
    g.piston(uaX + 1, y0 + 50, 10, elH, true);

    // Riveted titanium-silver forearm armor (13x18)
    const faX = shX + (side < 0 ? -1 : 3);
    const faY = y0 + 50 + elH - 1;
    g.plate(faX, faY, 13, 18, PAL.silver, { topH: 2, seamY: 13 });
    // 3 vertical side rivets along outer forearm edge
    const rx = side < 0 ? faX + 2 : faX + 9;
    g.rivet(rx, faY + 3, false);
    g.rivet(rx, faY + 7, false);
    g.rivet(rx, faY + 11, false);

    // Articulated curved hand
    drawHandFront(g, faX + (side < 0 ? 0 : 1), faY + 17, side, false);
  }

  function drawArmUp(g, side, y0, wob) {
    const shX = side < 0 ? 22 : 91;
    const ax = side < 0 ? 35 : 86;
    g.piston(ax, y0 + 34, 7, 10, false);
    g.plate(shX, y0 + 30, 15, 15, PAL.dark, { topH: 2, chamferTop: true, rivets: true });
    g.bolt(shX + (side < 0 ? 6 : 8), y0 + 37);

    // Raised upper arm angled out & up
    const uaX = side < 0 ? 15 : 101;
    g.plate(uaX, y0 + 22, 12, 11, PAL.dark, { topH: 1 });
    g.plate(uaX, y0 + 24, 12, 5, PAL.silver, { topH: 1 });
    g.piston(uaX + 1, y0 + 17, 10, 6, true);

    // Raised silver forearm with crisp wobble
    const wx = side < 0 ? -wob * 2 : wob * 2;
    const faX = (side < 0 ? 12 : 103) + wx;
    g.plate(faX, y0 + 3, 13, 16, PAL.silver, { topH: 1, rivets: true });
    drawHandFront(g, faX + (side < 0 ? 0 : 1), y0 - 10, side, true);
  }

  function drawHoldArmFront(g, y0) {
    g.piston(86, y0 + 34, 7, 10, false);
    g.plate(91, y0 + 30, 15, 16, PAL.dark, { topH: 2, chamferTop: true, rivets: true });
    g.bolt(99, y0 + 38);
    g.plate(93, y0 + 45, 12, 6, PAL.silver, { topH: 1 });
    g.piston(94, y0 + 50, 10, 8, true);
  }

  function drawFront(g, p, back) {
    const f = p.frame;
    const bob = p.jumping || p.held ? 0 : p.walking ? (f % 2 ? -2 : 0) : p.breathe ? -2 : 0;
    const y0 = TOP + bob + (p.seated ? SEAT : 0) - (p.jolt ? 5 : 0);
    const hipY = y0 + 83;
    const breathX = p.breathe && !p.walking ? 1 : 0;

    // ---- Legs ----
    if (p.held) {
      const dx = (p.sway || 0) * 5;
      drawLegFront(g, 48 + dx, 44 + dx, hipY, 4, false, back);
      drawLegFront(g, 80 + dx, 84 + dx, hipY, 4, false, back);
    } else if (p.seated) {
      drawLegFront(g, 46, 42, hipY, 0, true, back);
      drawLegFront(g, 82, 86, hipY, 0, true, back);
    } else if (p.jumping) {
      drawLegFront(g, 46, 40, hipY, 12, false, back);
      drawLegFront(g, 82, 88, hipY, 12, false, back);
    } else if (p.walking) {
      const liftL = f === 0 ? 8 : 0;
      const liftR = f === 2 ? 8 : 0;
      drawLegFront(g, 46, 42, hipY, liftL, false, back);
      drawLegFront(g, 82, 86, hipY, liftR, false, back);
    } else {
      drawLegFront(g, 46, 42, hipY, 0, false, back);
      drawLegFront(g, 82, 86, hipY, 0, false, back);
    }

    // ---- Arms ----
    const prop = PROPS[p.prop] ? p.prop : null;
    const swing = p.walking ? (f === 0 ? 4 : f === 2 ? -4 : 0) : 0;
    if (p.jumping || p.held) {
      drawArmUp(g, -1, y0, 0);
      if (prop) drawHoldArmFront(g, y0); else drawArmUp(g, 1, y0, 0);
    } else {
      drawArmDown(g, -1, y0, swing, breathX);
      if (prop) drawHoldArmFront(g, y0);
      else if (p.waving) drawArmUp(g, 1, y0, f % 2);
      else drawArmDown(g, 1, y0, -swing, breathX);
    }

    // ---- Sculpted Silver Pelvis ----
    const pelY = y0 + 73;
    g.rect(42, pelY + 2, 44, 11, C.abyss);
    g.plate(42, pelY, 44, 8, PAL.silver, { topH: 2, chamferTop: true });
    g.plate(48, pelY + 6, 32, 7, PAL.silver, { topH: 0 });
    // Center dark codpiece guard
    g.plate(59, pelY + 5, 10, 9, PAL.dark, { topH: 1 });
    // Pelvis rivets
    g.rivet(48, pelY + 3, false); g.rivet(52, pelY + 3, false);
    g.rivet(74, pelY + 3, false); g.rivet(78, pelY + 3, false);
    g.rivet(53, pelY + 10, false); g.rivet(73, pelY + 10, false);

    // ---- Ribbed Dark Mechanical Waist ----
    const waistY = y0 + 65;
    g.plate(46, waistY, 36, 9, PAL.dark, { topH: 1, seamY: 4 });
    g.rect(48, waistY + 2, 32, 1, C.darkHi);
    g.rect(48, waistY + 6, 32, 1, C.darkHi);

    // ---- Torso / Chest (50x37, x=39..88, y=y0+30..y0+66) ----
    const ty = y0 + 30;
    // Top shoulder collar mounting lugs
    g.plate(43, ty - 3, 7, 5, PAL.dark, { topH: 1 });
    g.hp(46, ty - 1, C.silver);
    g.plate(78, ty - 3, 7, 5, PAL.dark, { topH: 1 });
    g.hp(81, ty - 1, C.silver);

    // Main chest chassis
    g.plate(39, ty, 50, 36, PAL.dark, { topH: 2, chamferTop: true });

    // Heavy bolted vertical titanium-silver rails (left x=39..46, right x=82..89)
    g.plate(39, ty + 1, 8, 34, PAL.silver, { topH: 2, chamferTop: true, chamferBot: true });
    g.plate(81, ty + 1, 8, 34, PAL.silver, { topH: 2, chamferTop: true, chamferBot: true });
    for (let ry = 0; ry < 5; ry++) {
      g.rivet(42, ty + 6 + ry * 5, false);
      g.rivet(84, ty + 6 + ry * 5, false);
    }

    if (!back) {
      // Recessed dark navy chest display plate with 4 corner bracket screws
      g.rect(47, ty + 3, 34, 30, C.ink);
      g.rect(48, ty + 4, 32, 28, C.abyss);
      g.rect(48, ty + 4, 32, 1, C.darkHi);
      g.rect(48, ty + 31, 32, 1, C.darkLo);
      // Corner silver bolt brackets
      // corner screws: 3x3 and tucked into the corners, clear of the nameplate's last letter
      for (const bx of [48, 77]) {
        for (const by of [ty + 4, ty + 29]) {
          g.rect(bx, by, 3, 3, C.silverLo);
          g.hp(bx, by, C.silverHi);
          g.hp(bx + 1, by + 1, C.ink);
        }
      }
      // Iconic 3-triangle red emblem + "Ai-01" nameplate!
      drawChestEmblem(g, 64, ty + 6);
      drawNameplate(g, 64, ty + 24);
    } else {
      // Recessed rear battery pack with cooling vents & bolts
      g.plate(49, ty + 5, 30, 26, PAL.dark, { topH: 1, rivets: true });
      for (let vy = 0; vy < 4; vy++) {
        g.rect(53, ty + 10 + vy * 4, 22, 2, C.ink);
        g.rect(53, ty + 12 + vy * 4, 22, 1, C.darkHi);
      }
    }

    // ---- Head & Neck ----
    drawHeadFront(g, p, y0, back);

    // ---- Prop held in screen-right claw (held clearly beside torso so chest text stays visible) ----
    if (prop && !back) {
      const rows = PROPS[prop];
      const px0 = 106 - rows[0].length;
      const py0 = y0 + 68 - rows.length;
      drawProp(g, prop, px0, py0);
      // Silver wrist cuff & dark claw gripping prop's right edge
      g.plate(103, y0 + 57, 9, 10, PAL.silver, { topH: 1 });
      g.plate(103, y0 + 53, 9, 6, PAL.dark, { topH: 1 });
    }
  }

  // =========================================================================
  // SIDE VIEW RENDERER (facing right, mirrored for left)
  // =========================================================================

  function drawLegSide(g, hipX, footX, hipY, lift, far, bendKnee = 0) {
    const pal = far ? PAL.darkFar : PAL.dark;
    const sPal = far ? PAL.steelFar : PAL.steel;
    const footBot = FOOT_Y - lift;
    const kneeY = Math.min(footBot - 30, hipY + 19);
    const kneeX = Math.round((hipX + footX) / 2) + (footX > hipX ? 2 : 0) + bendKnee;

    // Upper thigh sloped from hipX -> kneeX
    const thighH = Math.max(8, kneeY - hipY + 4);
    for (let j = 0; j < thighH; j++) {
      const t = thighH > 1 ? j / (thighH - 1) : 0;
      const x = Math.round(hipX + (kneeX - hipX) * t);
      g.rect(x, hipY + j, 15, 1, pal.mid);
      g.hp(x, hipY + j, C.ink); g.hp(x + 14, hipY + j, C.ink);
      g.hp(x + 1, hipY + j, pal.lo); g.hp(x + 13, hipY + j, pal.hi);
    }

    // Lower shin sloped from kneeX -> footX
    const shinTop = kneeY + 7;
    const shinH = Math.max(8, footBot - 11 - shinTop);
    for (let j = 0; j < shinH; j++) {
      const t = shinH > 1 ? j / (shinH - 1) : 0;
      const x = Math.round(kneeX + (footX - kneeX) * t);
      g.rect(x, shinTop + j, 15, 1, pal.mid);
      g.hp(x, shinTop + j, C.ink); g.hp(x + 14, shinTop + j, C.ink);
      g.hp(x + 1, shinTop + j, pal.lo); g.hp(x + 13, shinTop + j, pal.hi);
    }

    // Rear shin hydraulic rod
    if (!far) g.piston(Math.round((kneeX + footX) / 2) - 2, shinTop + 3, 4, shinH - 4, true);

    // Rotary knee joint + front silver knee armor cap
    g.piston(kneeX + 1, kneeY, 13, 8, true);
    g.plate(kneeX + 8, kneeY - 2, 9, 12, sPal, { topH: 1, rivets: !far });
    if (!far) g.bolt(kneeX + 5, kneeY + 4);

    // Chunky armored side boot (24px long facing right)
    const by = footBot - 12;
    g.plate(footX - 3, by, 24, 13, pal, { topH: 1, chamferTop: true });
    g.rect(footX - 2, footBot - 2, 22, 2, far ? C.ink : C.darkLo);
    if (!far) g.rect(footX - 1, footBot - 3, 20, 1, C.silverLo);
    g.plate(footX + 10, by + 1, 11, 9, sPal, { topH: 2, chamferTop: true });
    if (!far) g.bolt(footX + 3, by + 5);
  }

  function drawSitLegSide(g, x, hipY, far) {
    const pal = far ? PAL.darkFar : PAL.dark;
    const sPal = far ? PAL.steelFar : PAL.steel;
    const footBot = FOOT_Y;
    g.plate(x, hipY - 2, 28, 13, pal, { topH: 1 });
    const shinX = x + 18;
    g.plate(shinX, hipY + 9, 14, footBot - 11 - (hipY + 9), pal, { topH: 0 });
    g.plate(shinX + 7, hipY, 9, 12, sPal, { topH: 1, rivets: !far });
    const by = footBot - 12;
    g.plate(shinX - 2, by, 25, 13, pal, { topH: 1, chamferTop: true });
    g.plate(shinX + 12, by + 1, 11, 9, sPal, { topH: 2, chamferTop: true });
  }

  function drawSide(g, p) {
    const f = p.frame;
    const bob = p.jumping || p.held ? 0 : p.walking ? (f % 2 ? -2 : 0) : p.breathe ? -2 : 0;
    const y0 = TOP + bob + (p.seated ? SEAT : 0) - (p.jolt ? 5 : 0);
    const hipY = y0 + 83;

    // Far arm swinging behind torso
    const armSwing = p.walking ? (f === 0 ? -9 : f === 2 ? 9 : 0) : 0;
    if (p.walking && armSwing !== 0 && !p.waving && !p.jumping && !p.held && !PROPS[p.prop]) {
      const fx = 58 - armSwing;
      g.plate(fx, y0 + 58, 12, 16, PAL.darkFar, { topH: 0 });
      g.plate(fx, y0 + 68, 12, 12, PAL.silverFar, { topH: 0 });
    }

    // Legs (far, then near)
    if (p.seated) {
      drawSitLegSide(g, 48, hipY, true);
      drawSitLegSide(g, 54, hipY, false);
    } else if (p.held) {
      const d = (p.sway || 0) * 5;
      drawLegSide(g, 54, 52 + d, hipY, 4, true);
      drawLegSide(g, 58, 56 + d, hipY, 4, false);
    } else if (p.jumping) {
      drawLegSide(g, 54, 42, hipY, 14, true);
      drawLegSide(g, 58, 68, hipY, 8, false, 3);
    } else if (p.walking) {
      if (f === 0) { drawLegSide(g, 56, 42, hipY, 0, true); drawLegSide(g, 56, 70, hipY, 0, false); }
      else if (f === 1) { drawLegSide(g, 56, 54, hipY, 8, true, 6); drawLegSide(g, 56, 56, hipY, 0, false); }
      else if (f === 2) { drawLegSide(g, 56, 70, hipY, 0, true); drawLegSide(g, 56, 42, hipY, 0, false); }
      else { drawLegSide(g, 56, 56, hipY, 0, true); drawLegSide(g, 56, 54, hipY, 8, false, 6); }
    } else {
      drawLegSide(g, 52, 52, hipY, 0, true);
      drawLegSide(g, 58, 58, hipY, 0, false);
    }

    // Pelvis & Ribbed Waist
    const pelY = y0 + 73;
    g.plate(50, pelY, 28, 13, PAL.dark, { topH: 1 });
    g.plate(62, pelY, 16, 9, PAL.silver, { topH: 1, rivets: true });
    g.plate(52, y0 + 65, 22, 9, PAL.dark, { topH: 1, seamY: 4 });

    // Side Torso with dominant bolted silver side armor plate (deeper chest profile)
    const ty = y0 + 30;
    g.plate(42, ty, 42, 36, PAL.dark, { topH: 2, chamferTop: true });
    // Front chest bezel & red emblem lip peeking on right edge
    g.plate(81, ty + 2, 4, 32, PAL.silver, { topH: 1 });
    g.rect(84, ty + 8, 2, 12, C.redHi);
    g.plate(48, ty + 4, 28, 28, PAL.silver, { topH: 2, seamY: 14, rivets: true });

    // Neck & Side Head (facing right)
    g.piston(57, y0 + 26, 12, 6, true);
    g.plate(49, y0, 28, 7, PAL.dark, { topH: 2, chamferTop: true });
    g.plate(46, y0 + 4, 34, 20, PAL.dark, { topH: 2, chamferTop: true });
    g.plate(50, y0 + 22, 28, 5, PAL.dark, { topH: 1, chamferBot: true });

    // Side-mounted optical camera barrel & sensing LED
    g.plate(54, y0 + 8, 16, 8, PAL.dark, { topH: 1 });
    g.plate(64, y0 + 9, 6, 6, PAL.silver, { topH: 1 });
    const sc = scopeState(p.status);
    if (sc.lit) {
      g.rect(67, y0 + 10, 4, 4, sc.halo);
      g.rect(68, y0 + 11, 2, 2, sc.light);
    } else if (sc.plain) {
      g.rect(67, y0 + 10, 3, 4, C.scopeRed);
    } else {
      g.rect(67, y0 + 10, 3, 4, C.abyss);
    }

    // Protruding front CRT visor bezel on right side of head
    g.plate(76, y0 + 5, 11, 17, PAL.silver, { topH: 1 });
    drawCRT(g, p, 78, y0 + 7, 8, 13, clampLook(p.look) > 0);

    // Near Arm (articulated over side torso)
    const prop = PROPS[p.prop] ? p.prop : null;
    g.plate(55, ty + 2, 15, 15, PAL.dark, { topH: 2, chamferTop: true, rivets: true });
    g.bolt(62, ty + 9);

    if (prop) {
      g.plate(68, ty + 10, 15, 9, PAL.dark, { topH: 1 });
      g.plate(76, ty + 10, 9, 9, PAL.silver, { topH: 1 });
      const rows = PROPS[prop];
      drawProp(g, prop, 89, y0 + 54 - rows.length);
      g.plate(83, ty + 9, 8, 10, PAL.dark, { topH: 1 });
    } else if (p.waving || p.jumping || p.held) {
      g.plate(68, ty + 6, 17, 9, PAL.dark, { topH: 1 });
      g.plate(74, ty + 6, 6, 9, PAL.silver, { topH: 1 });
      const wx = (f % 2) * 4;
      g.plate(84 + wx, y0 + 18, 12, 19, PAL.silver, { topH: 1, rivets: true });
      drawHandFront(g, 84 + wx, y0 + 6, 1, true);
    } else {
      const s = armSwing;
      const uaX = 56 + Math.round(s * 0.4);
      g.plate(uaX, ty + 16, 13, 6, PAL.silver, { topH: 1 });
      g.piston(uaX + 1, ty + 21, 11, 8, true);
      const faX = 56 + s;
      const faY = ty + 28;
      g.plate(faX, faY, 13, 17, PAL.silver, { topH: 1, rivets: true });
      drawHandFront(g, faX + 1, faY + 16, 1, false);
    }
  }

  function mirror(buf, w, h) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w / 2; x++) {
        const a = (y * w + x) * 4, b = (y * w + (w - 1 - x)) * 4;
        for (let k = 0; k < 4; k++) { const t = buf[a + k]; buf[a + k] = buf[b + k]; buf[b + k] = t; }
      }
    }
  }

  // Rim light: the first pixel inside the outline is lifted where it is dark, brighter on
  // the lit top and left edges, so the silhouette holds on a dark desktop (#7708).
  const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
  const RIM_LIT = C.darkTop, RIM_SHD = C.darkHi;
  function rimLight(buf, w, h) {
    const a = (x, y) => x >= 0 && y >= 0 && x < w && y < h && buf[(y * w + x) * 4 + 3] === 255;
    const edge = (x, y) => a(x, y) && (!a(x - 1, y) || !a(x + 1, y) || !a(x, y - 1) || !a(x, y + 1));
    const out = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!a(x, y) || edge(x, y)) continue;
      const i = (y * w + x) * 4;
      const l = lum(buf[i], buf[i + 1], buf[i + 2]);
      const lit = (edge(x - 1, y) && !a(x - 2, y)) || (edge(x, y - 1) && !a(x, y - 2));
      const shd = (edge(x + 1, y) && !a(x + 2, y));
      const c = lit ? RIM_LIT : shd ? RIM_SHD : null;
      if (c && l < lum(...c) - 8) out.push(i, c);
    }
    for (let k = 0; k < out.length; k += 2) { const i = out[k], c = out[k + 1]; buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; }
  }

  // pose: as in src/sprite.js draw().
  function draw(pose) {
    const p = Object.assign({ dir: 'front', frame: 0 }, pose);
    if (p.dir === 'left') { p.look = -(p.look || 0); p.sway = -(p.sway || 0); }
    const g = makeCanvas(W, H);
    g.shadeFrom.x = 72;
    if (p.dir === 'front') drawFront(g, p, false);
    else if (p.dir === 'back') drawFront(g, p, true);
    else drawSide(g, p);
    rimLight(g.buf, W, H);
    if (p.dir === 'left') mirror(g.buf, W, H);
    return g.buf;
  }

  // Probe points for tests, standing still, front view.
  const ANCHORS = {
    HEAD_X: 64, // a column through the head top
    LENS: [58, 24], // a lit lens pixel (outside the core, the glint and the scan notches)
    LENS_BOX: { x: 56, y: 18, w: 16, h: 13 }, // the CRT
    SCOPE: [82, 21], // the scope light
  };

  return { W, H, FOOT_Y, CHAR_H, STEPS, SEAT, MOODS, PROPS: Object.keys(PROPS), ANCHORS, draw };
});
