// Option A Prototype: Hybrid Modular Pixel Rig (128x160)
// Front body parts extracted & palette-quantized directly from Ai-01-a.webp (19-color mecha palette),
// composited modularly per pose with a LIVE procedural CRT visor, camera-scope sensing LED, and props.
// Side/back views use synthesized matching-palette modular placeholders to illustrate 4-direction parity
// (in production Option A, matching side & back reference sheets would be extracted with the same pipeline).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OptionARig = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const W = 128, H = 160, RES = 4, FOOT_Y = 159, CHAR_H = 148, STEPS = 8, SEAT = 16;
  const MOODS = ['neutral', 'happy', 'curious', 'sleepy', 'surprised', 'concerned'];
  const PAL = [[0, 0, 0], [9, 11, 16], [22, 27, 38], [36, 44, 59], [56, 67, 86], [82, 95, 117], [112, 127, 149], [147, 162, 182], [184, 198, 214], [216, 226, 237], [242, 247, 252], [118, 24, 28], [186, 38, 42], [226, 62, 56], [248, 112, 92], [12, 64, 78], [22, 128, 150], [46, 206, 224], [128, 245, 255], [228, 254, 255]];
  const RAW_PARTS = {"head":{"x":44,"y":12,"w":42,"h":27,"d":"10ab6a3b30abbc6bdhh7b22abiih7fdhhe5fb20abf3ehfc5ebhcdeecheb18abcebceeh7efgfeedde6b13abhdd3egdhh4gfdffg8fd4b9abfdbbeechjh3dee8decjgihhggb7abgeedcedbeid13bdbgkg4bgb5abbd6bcehcbbc5pdc3bcbehbibcbeb4abdcdii3febehc4pqq4pqcbcbcgbbfcceb3abghfhie3dcbehcpp6rqppdccbcfbbdccebaabgghegce3dbbehcpq6srqqpdcbbfbcbecfbaabfhgcgged4bhhcqrssktssrqqppc3b3efecbaabfigbgeedbcbbigcqrsskkssrqrepcbbc3bcbb3abfjhcgeedbebbegcqrsstkrsrqrepc7b5abfhgcfceddebbegcqq6srqqepdbcb9abfigcffedccbbdgcppq4rqqpqeddbbcb9abedcgefd4bdgc3p4q4pddc3b11abdc8bdgcbbppqpqppcbgccbbdb11a10bcf3c8d4cbcb13abe4behee18b14abhebbdbejg9ef5efdb14abhedfiecfc17b16abeebfefhdde14dcb16a3bdeff18b12a6baabdgeb16abaa8babfefcedbaa20baab3cecffdb"},"torso":{"x":34,"y":37,"w":57,"h":62,"d":"21ageb54a14b31abgghed3b5a11b8abcfedebcdb14abdidfd3ba6bfd3bcb6a6bfdedbbcb8a7becebdcddbeedccddc11beddedcbcbdbbc3b6a3bjjibkjid23bi3jec4h4gbgg6aebkkid3jhd4f6d12cg3jhcf3kef3ebdb6ac3kec3kf3h8g11fd3kjed3kgffdde3f6aikkic4ke22dbjkkid3kjeiedbb3f6a3ihckhbe3deedd6e9dechcehdk3ifgecbbdbb3a5cghckbfhb11cb10cbcdhgdkeeiffebdgd5c5efhckfgfb6cd3cbob10cbhbgdkhfiefebbec5e5cihckjfcd9ceommb9cdbhidk3iefebbcb5c5eihcbccd9cbo3nl10cd3bk3iffdbbdb5e5cihcee10cdon4ml11cdbk3iffeedgd5c5eihced9cbo7ml11cbk3iefe4b5e5cihced9cbl6mlb11cbk3iefebbcb5c5eihced7cblcb5mlbclb9cbk3iefebbdb5e5cihced7cgnlcb3mlbcbnmb8cbk3iefe4b10cihced6cdnmmccbmlccbommlb7cbk3iefe4b5c3a3ihced5ceo4mbcblbco4ml7cbk3iefe4bfb6a3ihcegf3cbo6mbcbbl6m4cdicbk3iefe4bee6aiffhcdbbccbo8mbcmn7m5cbbkfeiefeeddcbb6aihehcfeedbg9mbbn9mbeeddbkgeief3edcbd6a3ihcedcbl10mbb10mlb3cbk3ief3edcbd6aiffhcedc26b3cbkffief6bd6ahgchced30cbkfci3e3fbcd6a3ihced4c3jccjj7c3j4cjj3cbk3ieef3ebcd6aihghced3cjjcjj9cjjcjjcc3j3cbkihieefceebcd6aieehced3c5jcjj6cjjcjj3cjj3cbkedheef3ebbd6aiihhcef3ciiciiciic4iciicii3ciicdebkigi3e3f3b6a3ihchhfcciiciicii6ciicii3ciichhck3iee5bcd6a3ihckhdcciiciicii7c3i4ciicdhdk3i6ebdd6aiffhckcggb25cggdkgei6ebde6aifchckfgeg22cbfgbgdkeci6ebcd6ahiihcjifggc16d3cddbhggidk3i3edeebcd6agiihbfg3fb21db4fb3ihdebfeebbd6abfeed33bcfeed4edccb7ab3f28bc3bcbe3feffe3b9abeedb4d22bc4dbb3feedb13a3ba39b20ab4cb15cbb3c3b3cb24abgfeeb14edc4ecbcbbcb24abgfeecd5edde4dedceeddc4bcb24abffddb15dcddfccbccdcb25a31b23a3babeeb8c8b3c5bd5b17abb3ebfeec15db3fd5bcc3fb15abf4kh16g9f4hfdedfdb14abjiiji23jkjjkkjhccedecb14abjg5ijghd13idge6ifhdcdedcb14abj6igihh12ighhg7ihdccdecb14abjjf10i8h11ihchdccdecb14abhegh8igbcd3cbb11ifggdbdeeb16abeddf7igb4fecb8ige4d5b18a4bfh5igb5ebb7iff7bcb19abfcdbdfh3igbe4dbb4ihhee3bdcdcbdeb17abfefdcbbcgiigbe4dbb3ie3dbbf3dcbbceb16abbhdkgh3bgiggbe4dbbihiec4bffihb3ce3b13abdcbbgchbcbgfegbe4dbbhihec4bj3e5bdfcb11abeedbbicgbcbgihgbf4dbbieiecbbccgedg3bccbbeb11abije4bfbdcb3fbe4dbb3fe5begcebfgebbdfb6a"},"armL":{"x":20,"y":39,"w":17,"h":68,"d":"9ab15abc7b7abc5feeb6abh7gcb5abjee4dbbcb4abfede3dbggbb4abfe4debgebc4abf3dccde4b4abfeddiicegfbb4abgedgcdbeddbd4abgddfddbeedbb4abgedbeeceedbf4abg3dcc4dbc4abgc8dbb4abged6bcbb4abf3deegbeebb4abdbc3deehebb4abf5defcebb4abde3deedbbcb5a7bde3b6abgddc6b5abchf3edebcd5abkkjjhgfebcd5ab6ijecdb5abjd3ijheddb6abdghigi3db6abf6bdeb5abcjcg3dbcbb5abehdfbkbcdbb4abbcbbdbhbcbab3abhhgf3bdbbaab3abh3bdedibebab3abeggiifeebddbb3abdededee3bdbbaa3b3dceebcddbbabfkhgdbbcd4b3abhhfij3kie4baabifd3ihfhebccdbabk5ifegd3bebabkfc5ifebbedbabkhh5ife3bcbabk7ifebdcbaabkh6ifebbcbaabjhf5ifdbbdbabcjh5ihe3cdbabk7ige3bdbabjhf5igebhfdbabkhb3ijgfebcddbabih4ieifebbccbaabbdeffghfebdbb3abkigfd3bccddb3ab4efghfceeb4abcc4bcdcddb3abihhecbd5b4abgiecdfhcbbdb4abfcecbechfcb5abfdec3bfgeb5abfddc3begfdb4abffbc4bdiccb3abged6behdb4a9bfgdb4abfgfcbcbbgfb5abhffcbbc4b6abfbedc3defb5abbgfhdigbcb7abeefced3b8abbcbcbb12abab8a"},"armR":{"x":88,"y":39,"w":19,"h":68,"d":"a7b11ab4eddc4b7a6feecffeb6agg5fedbcddb5a7dhfcbbdb5ac4dfde6b5ac6decbbgfb5aeedc4dcbd3fb4aedhiec3dbccedeb3adbdbeb3dbcb3db3adbcfebddebbdbeb4a3deb3de3bccb4a3dc4de4bcb4a9dbbc3b4a4bcdefgc3bcb4addee3dfebbgbeeb3ag5dfdc5beb3afc3de3dcbbcdb4abee3d3e3bcb5adcc7bcdfb5a5bccdecdegb5abb3d4ede3fb4abbgffgh3ibdfgb4abbjj3ihhicedfb4abbghf3ibi3edb4abbfg3igec4b5aba5bcbdbbeb5abaabedegbjbheb8abfiefbhcbbcb4ab3abhcd4bfdgb3ab3abc3bghfehdgbaab3abkedccdfcfdbfbabaabdfeiihgbbfcffbabaabfece3dbbdcbfbabaabedde3d7b4abddc3bcddbdfgcbaabfi5kjifbcbbebaabfhf3ifehfbcdbebaabffd3ihghf3bdebaabej4ihfifbbfdebaabej4iedif4bebaabdj7ifbcbbcbaabcj7ifbdcceb3abj4ihfifbddfeb3abj4ifdifbdc3b3abj7ifbdebcb3abj5ihifbdfbcb3abig3ifgifbddccb3abid3ihgifbdfecb3abjihhgffefb4cb3abdc3bdefc5b4abhjihhggfe3deb5abedc9b6a7bc6b4abfghcbhhiebcdefbaabcdgccbefgd4bfbaabhfccbbeeg5debaabffe3beegd4bebabicf4bdehd4bebabfc4bcgdhc4bebabff4bcfehc4bebabff7bd4cdbaabdebbdbfghbcbcbeb3a3bfcbfgfbdbdbb5abhfbiffddbdbeb5abgbgfg4bceb7abbe3d5b9a6b8a"},"legL":{"x":27,"y":95,"w":35,"h":64,"d":"14abbhdkgh3bg23abdcbbgchbcbg22abeedbbicgbcbg22abije4bfbdcb22abh3eghiiffc11b12abhdc3deede12b12abgdedeffhde7b17abg6dbde5bcb17abf8de4bedb17abf8de4bddb16abce9d4bdeb16abg8dcd4bceb16abhe7d3bc4b17abhef3bcddec5bcb16abhbbeghhkce7b17abgeddeddbdebec4b17abebbcdd3efbbccebb18abfkjihfbef5bdb17abikkjjiih8b17abijjgiigied4bffcb15abgfjdiigfhbccddgebfb15abgdj5igdbgcjgbebdb14abecj5igdbhcjdebbcb14abcbj5igdbcbfbdbbcb15abbif4ifdbcbebcddb17abhfgghdfe3bddbbeb16abbh3ighee4bdedb16abgb5eddcbbc5b15abdgdbcdeecdbfe4bcdb14abdefegfe3bgebd4bdb14abdeec5dffbbd4bdb14abeebchiigcddbd3bhfdb14abeedec3bdfdbd3bebdb14abfddfdeefdee5bfcdb14abfddf5ded4bccbdb14abfddf7d4bceddb14abgddf7d4bddbb15abfddf7d4bfeb16abgddg7d4beeb16abgddf4dedd4bcbb16abgdcf4dedd4bedb16abgdcf4deddbcbcheb16abgfbf3dcedd3bcheb16abgbbe3dcdfdbebbecb17abdbe3dcdcc4bccb17a8bcc4beebe3b13abighcgfd7bgfbbdffb12abfdhekkhgf3bcdbdebbccfb11abdcbbdedcdbbdbbdebbeebeb10a14bcbhfeegdfeb8abbfee5decddcdbbeccjdbceb7abgdi6kjhg6bcbbfbcddb6abeckhh4kihhgebefdd3bfbddbb6abebj3i3kidhedcfcbbaabbddbcfb5abdk4i4jihebcecb3a4bddcb4abhfjiihhg4feebcec4b3d3bcb3abigfhe6ififdde3bdd4baabdbaabk4geg3fgfcie3beec7babcbaabg6effgg3hbhhkebbd6cbab3abfddfdd8ebeegddc7b6abfdde10cbdef3b14abccd6b4cbdeeb17a3baab7cbccdb23a7ba3b16a"},"legR":{"x":62,"y":95,"w":33,"h":65,"d":"8abbffihb3ce3b19abbj3e5bdfcb18accgedg3bccbbeb18abbegcebfgebbdfb10a8bcbdfgiidgd3beb10a3baabegceede5d3beb15abedbcefghefddc4b15abedeic3dcbde3bdb15ab11de3bcb16abec8de3bcb16abf9de3bcdb15abf9de4bcb15abg9dfdbdceb16abde9dbd3b15abgddbbdfggjcd3bcb15abfdbf5dbde3bccb14abe10debbccb15abdedc5bddbbc3b15abcebd3j3if4bffb15a3bkj3kijecbbfdbcb14abdckihiifbedbeifdeb13abidckb3ihhfebgkh3b13abjefj6igebdgd3b13abhce7igdbbecbcb13abgbdh6ihdbbdbcfb13abebcg5ighdbbcdcb14abcdbfgdggfhgdd3bdb15a3bdfdhiiehce4bfb16abbfc4eddc4dceb14abfbfd4ecceg4beb13abiif4bcdbefd4beb13abfeedfedcbb3d3bgdb13abedede3igcdhd3bebdb12abecedcdc3becd3bdcdb12abdedd4gfe3d3bdedb13abfddf8d3bdedb13abfddf5dcdd3bcbb14abgdde4dcbdd3bffb14abf7dcbdd3bdfb14abgddc4dcbddc3bccb13abfddbe3dcbddc3bddb13abfddbe3dcbddcbbcheb13abeddbf4db3dbbcgeb13abdedbf4dc3dbcbcb15abegcf6dfd5b15abebcf7debbcf3b13abddcfdcc7bdebeeb12a6bfee6bf4bfb10abeifghdjkiche3bcbdfedb10abieefdbfeebd4bfbgdjbfb9abgd13bdbfcieeb9abfbhgbfeddcbdegebbcbfeeb8abcdc9gffd3bcbeedb8abfdfhf6ihehebfebbdceb8abfdhfe6ihchebecbbcdbfb7abfc11igebecc3beeb7abebh10geebeccbbdccb6abgbcjh7jhifbegbbeebbcb5abhedcff8heebccbecbabcb4ab3iedih7igheehiibdbbcb5abhffcc11ebcefddbaab6abf3db11dbdefbbcb8abf3db11cbcdd3b10abccba11babccbb12abbaa15b8a"}};
  const WHITE = [255, 255, 255];
  const SWEEP = [0, 1, 2, 3, 3, 2, 1, 0];

  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const clampLook = (v) => Math.max(-1, Math.min(1, Math.round(v || 0)));

  const LENS = {
    ok:      { deep: hex('#0a3b47'), lo: hex('#157e96'), mid: hex('#28cbe0'), glow: hex('#7af3ff'), hi: hex('#e0ffff') },
    limited: { deep: hex('#072b33'), lo: hex('#105a66'), mid: hex('#228d99'), glow: hex('#56b8c2'), hi: hex('#a8dce0') },
    offline: { deep: hex('#4f2b06'), lo: hex('#99550c'), mid: hex('#e89420'), glow: hex('#ffc866'), hi: hex('#fff0bd') },
  };

  // Decode compact RLE parts once at load time
  function decodePart(p) {
    const out = new Uint8Array(p.w * p.h);
    let idx = 0, num = 0;
    const s = p.d;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c >= 48 && c <= 57) {
        num = num * 10 + (c - 48);
      } else {
        const val = c - 97;
        const count = num || 1;
        for (let k = 0; k < count; k++) out[idx++] = val;
        num = 0;
      }
    }
    return { x: p.x, y: p.y, w: p.w, h: p.h, px: out };
  }

  const PARTS = {};
  for (const k of Object.keys(RAW_PARTS)) PARTS[k] = decodePart(RAW_PARTS[k]);

  function makeCanvas(w, h) {
    const buf = new Uint8ClampedArray(w * h * 4);
    const hp = (x, y, c) => {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const i = (y * w + x) * 4;
      buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255;
    };
    const rect = (x, y, ww, hh, c) => {
      const x0 = Math.round(x), y0 = Math.round(y), w0 = Math.round(ww), h0 = Math.round(hh);
      for (let j = 0; j < h0; j++) for (let i = 0; i < w0; i++) hp(x0 + i, y0 + j, c);
    };
    const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && buf[(y * w + x) * 4 + 3] === 255;
    const blit = (part, dx = 0, dy = 0, opts = {}) => {
      const ox = part.x + Math.round(dx);
      const oy = part.y + Math.round(dy);
      const clipBot = opts.clipBot !== undefined ? opts.clipBot : h;
      const clipTop = opts.clipTop !== undefined ? opts.clipTop : 0;
      for (let j = 0; j < part.h; j++) {
        const py = oy + j;
        if (py < clipTop || py >= clipBot || py < 0 || py >= h) continue;
        for (let i = 0; i < part.w; i++) {
          const v = part.px[j * part.w + i];
          if (v === 0) continue;
          const px = ox + i;
          if (px < 0 || px >= w) continue;
          const c = PAL[v];
          const k = (py * w + px) * 4;
          buf[k] = c[0]; buf[k + 1] = c[1]; buf[k + 2] = c[2]; buf[k + 3] = 255;
        }
      }
    };
    // Pixel-snapped rotation blit for swinging limbs/waving arm
    const blitRot = (part, pivX, pivY, deg, dx = 0, dy = 0) => {
      const rad = (deg * Math.PI) / 180;
      const cs = Math.cos(rad), sn = Math.sin(rad);
      const minX = Math.max(0, part.x + dx - part.h);
      const maxX = Math.min(w - 1, part.x + dx + part.w + part.h);
      const minY = Math.max(0, part.y + dy - part.w - part.h);
      const maxY = Math.min(h - 1, part.y + dy + part.h + part.w);
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const rx = x - (pivX + dx), ry = y - (pivY + dy);
          const sx = Math.round(rx * cs + ry * sn + pivX) - part.x;
          const sy = Math.round(-rx * sn + ry * cs + pivY) - part.y;
          if (sx < 0 || sy < 0 || sx >= part.w || sy >= part.h) continue;
          const v = part.px[sy * part.w + sx];
          if (v === 0) continue;
          const c = PAL[v];
          const k = (y * w + x) * 4;
          buf[k] = c[0]; buf[k + 1] = c[1]; buf[k + 2] = c[2]; buf[k + 3] = 255;
        }
      }
    };
    return { w, h, buf, hp, rect, solid, blit, blitRot };
  }

  function scopeState(status, back) {
    if (!status) return { light: null, halo: null, optical: true };
    if (!status.sensing) return { light: null, halo: null, optical: true };
    const breath = (1 - Math.cos((2 * Math.PI * (status.t || 0)) / STEPS)) / 2;
    return {
      light: mix(PAL[13], PAL[14], 0.25 + 0.7 * breath),
      halo: mix(PAL[11], PAL[13], 0.3 + 0.45 * breath),
      lit: true,
    };
  }

  // Live procedural CRT visor inside the extracted head's bezel (x0=59, y0=19, vw=14, vh=12)
  function drawCRT(g, p, x, y, vw, vh) {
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
    const glowAmt = typeof p.lensGlow === 'number' ? Math.min(1, Math.max(0, p.lensGlow)) : (p.mouth ? 0.85 : 0);
    const midC = glowAmt > 0 ? mix(L.mid, L.glow, glowAmt * 0.7) : L.mid;
    const glowC = glowAmt > 0 ? mix(L.glow, WHITE, glowAmt * 0.5) : L.glow;
    const coreC = glowAmt > 0 ? mix(L.hi, WHITE, 0.5 + glowAmt * 0.5) : L.hi;

    // Dark recessed CRT cavity
    g.rect(x, y, vw, vh, PAL[1]);
    g.rect(x + 1, y + 1, vw - 2, vh - 2, L.deep);

    if (p.blink) {
      const my = y + (vh >> 1);
      g.rect(x + 1, my, vw - 2, 1, L.lo);
      g.rect(x + 2, my, vw - 4, 1, glowC);
      return;
    }

    // Glance shift inside bezel
    const lx = clampLook(p.look) * 2;
    const gx = x + 1 + Math.max(-1, Math.min(1, clampLook(p.look)));
    const gw = vw - 2;
    const gh = vh - 2;

    // Concentric CRT glow rings (matches Ai-01-a.webp!)
    g.rect(x + 1, y + 1, vw - 2, vh - 2, L.lo);
    // Subtle corner rounding on CRT glass
    g.hp(x + 1, y + 1, L.deep); g.hp(x + vw - 2, y + 1, L.deep);
    g.hp(x + 1, y + vh - 2, L.deep); g.hp(x + vw - 2, y + vh - 2, L.deep);

    // Mid glowing zone
    const padX = p.mood === 'surprised' ? 1 : 2;
    const padY = p.mood === 'surprised' ? 1 : 2;
    g.rect(x + padX, y + padY, vw - padX * 2, vh - padY * 2, midC);

    // Bright inner bloom + center glyph (like the glowing icon inside Ai-01-a's CRT!)
    const cx = x + (vw >> 1) + clampLook(p.look);
    const cy = y + (vh >> 1);
    const rW = p.mood === 'surprised' ? 4 : 3;
    const rH = p.mood === 'surprised' ? 3 : 2;
    g.rect(cx - rW, cy - rH, rW * 2, rH * 2, glowC);
    g.rect(cx - 2, cy - 1, 4, 2, coreC);
    // Crisp tiny CRT center glyph detail
    g.hp(cx - 1, cy - 1, WHITE);
    g.hp(cx, cy - 1, WHITE);
    if (glowAmt > 0.3) {
      // Voice active: expand horizontal equalizer pulse
      g.rect(cx - 3, cy, 6, 1, WHITE);
    }

    // Subtle CRT scanline texture
    for (let sy = y + 2; sy < y + vh - 2; sy += 2) {
      g.hp(x + 1, sy, L.deep);
      g.hp(x + vw - 2, sy, L.deep);
    }

    // Thinking scan sweep
    if (status.thinking) {
      const span = Math.max(1, vw - 4);
      const col = Math.round((SWEEP[(status.t || 0) % STEPS] * span) / 3);
      g.rect(x + 1 + col, y + 1, 2, vh - 2, WHITE);
    }

    // Specular glass glint
    g.hp(x + 2, y + 2, L.hi);

    // Mood eyelids/expressions
    const lidDark = PAL[2], lidMid = PAL[4], lidHi = PAL[6];
    if (p.mood === 'happy') {
      // Cheerful upward cheek-arc smile cutting bottom of CRT
      const steps = 4;
      for (let k = 0; k < steps; k++) {
        const cw = vw - 2 - k * 2;
        if (cw > 0) g.rect(x + 1 + k, y + vh - 2 - k, cw, 1, lidDark);
      }
    } else if (p.mood === 'concerned') {
      // Angled worried brow
      for (let k = 0; k < 5; k++) {
        const cw = Math.max(2, Math.round(((vw - 2) * (5 - k)) / 5));
        g.rect(x + 1, y + 1 + k, cw, 1, k === 0 ? lidHi : lidMid);
        g.hp(x + cw, y + 1 + k, PAL[1]);
      }
    } else if (p.mood === 'sleepy') {
      const cover = vh - 4;
      g.rect(x + 1, y + 1, vw - 2, cover, lidMid);
      g.rect(x + 1, y + 1, vw - 2, 1, lidHi);
      g.rect(x + 1, y + cover, vw - 2, 1, PAL[1]);
    } else if (p.mood === 'curious') {
      // Slight cocked brow highlight
      g.rect(x + 1, y + 1, 5, 2, lidMid);
      g.rect(x + 1, y + 2, 5, 1, PAL[1]);
    }
  }

  // Live procedural optical camera scope on right side of head (x=76..82, y=19..25)
  function drawScopePod(g, p, sx, sy) {
    const sc = scopeState(p.status, false);
    // Dark recessed camera bezel
    g.rect(sx, sy, 5, 5, PAL[1]);
    if (sc.lit) {
      g.rect(sx, sy, 5, 5, sc.halo);
      g.rect(sx + 1, sy + 1, 3, 3, sc.light);
      g.hp(sx + 1, sy + 1, WHITE);
    } else {
      // Crisp dark optical camera lens (exact look of Ai-01-a.webp)
      g.rect(sx + 1, sy + 1, 3, 3, PAL[3]);
      g.hp(sx + 2, sy + 2, PAL[2]);
      g.hp(sx + 1, sy + 1, PAL[6]);
    }
  }

  // 128x160 Props (clock and envelope) held in claw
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
  const PROP_COL = { f: PAL[10], e: PAL[8], l: PAL[6], k: PAL[1], r: PAL[13], m: PAL[12] };

  function drawProp(g, name, X, Y) {
    const rows = PROPS[name];
    if (!rows) return;
    const at = (i, j) => j >= 0 && j < rows.length && i >= 0 && i < rows[j].length && rows[j][i] !== '.';
    for (let j = -1; j <= rows.length; j++) {
      for (let i = -1; i <= rows[0].length; i++) {
        if (at(i, j) || !(at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1))) continue;
        g.hp(X + i, Y + j, PAL[1]);
      }
    }
    rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') g.hp(X + i, Y + j, PROP_COL[ch]); }));
  }

  // Draw crisp outer ink rim around non-ink edge pixels after rotating/moving parts
  function cleanOutline(g) {
    const edge = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (g.solid(x, y)) continue;
        if (g.solid(x - 1, y) || g.solid(x + 1, y) || g.solid(x, y - 1) || g.solid(x, y + 1)) edge.push([x, y]);
      }
    }
    for (const [x, y] of edge) g.hp(x, y, PAL[1]);
  }

  // Synthesized matching-palette modular back view (reuses extracted limbs + rear battery pack)
  function drawBack(g, p, bob, yOff) {
    const f = p.frame;
    const liftL = p.jumping ? -8 : p.walking && f === 0 ? -6 : 0;
    const liftR = p.jumping ? -8 : p.walking && f === 2 ? -6 : 0;
    const sway = p.held ? (p.sway || 0) * 8 : 0;

    if (p.held) {
      g.blitRot(PARTS.legL, 48, 98, sway, 0, yOff);
      g.blitRot(PARTS.legR, 76, 98, sway, 0, yOff);
    } else {
      g.blit(PARTS.legL, 0, yOff + liftL);
      g.blit(PARTS.legR, 0, yOff + liftR);
    }

    const swing = p.walking ? (f === 0 ? 10 : f === 2 ? -10 : 0) : 0;
    if (p.jumping || p.held) {
      g.blitRot(PARTS.armL, 30, 48, 135, -3, yOff + bob - 4);
      g.blitRot(PARTS.armR, 94, 48, -135, 3, yOff + bob - 4);
    } else {
      g.blitRot(PARTS.armL, 30, 48, swing, 0, yOff + bob);
      g.blitRot(PARTS.armR, 94, 48, -swing, 0, yOff + bob);
    }

    // Reuse torso silhouette, then paint clean rear battery hatch over chest graphic
    g.blit(PARTS.torso, 0, yOff + bob);
    const ty = 43 + yOff + bob;
    g.rect(44, ty + 3, 32, 31, PAL[2]);
    g.rect(46, ty + 5, 28, 27, PAL[3]);
    g.rect(46, ty + 5, 28, 2, PAL[5]);
    g.rect(46, ty + 30, 28, 2, PAL[1]);
    // Cooling vents & bolts
    for (let vy = 0; vy < 4; vy++) {
      g.rect(50, ty + 10 + vy * 4, 20, 2, PAL[1]);
      g.rect(50, ty + 12 + vy * 4, 20, 1, PAL[5]);
    }
    for (const bx of [48, 70]) {
      g.rect(bx, ty + 7, 2, 2, PAL[8]);
      g.rect(bx, ty + 27, 2, 2, PAL[7]);
    }

    // Head silhouette from behind (panel + vents, sensing halo on left side)
    const hx = p.mood === 'curious' ? -2 : 0;
    g.blit(PARTS.head, hx, yOff + bob);
    const hy = 15 + yOff + bob;
    g.rect(52 + hx, hy + 3, 24, 18, PAL[3]);
    g.rect(53 + hx, hy + 4, 22, 16, PAL[2]);
    for (let vy = 0; vy < 3; vy++) g.rect(56 + hx, hy + 7 + vy * 4, 16, 2, PAL[1]);
    const sc = scopeState(p.status, true);
    if (sc.lit) {
      g.rect(76 + hx, hy + 5, 5, 4, sc.halo);
      g.rect(77 + hx, hy + 6, 3, 2, sc.light);
    }
  }

  // Front view: authentic extracted Ai-01-a.webp modular rig + live CRT & scope
  function drawFront(g, p) {
    const f = p.frame;
    const bob = p.jumping || p.held ? 0 : p.walking ? (f % 2 ? -2 : 0) : p.breathe ? -2 : 0;
    const yOff = (p.seated ? SEAT : 0) - (p.jolt ? 5 : 0);
    const prop = PROPS[p.prop] ? p.prop : null;

    // 1. Legs
    if (p.held) {
      const deg = (p.sway || 0) * 10;
      g.blitRot(PARTS.legL, 48, 98, deg, 0, yOff - 4);
      g.blitRot(PARTS.legR, 76, 98, deg, 0, yOff - 4);
    } else if (p.seated) {
      // Seated: foreshortened shins/boots + forward silver knees
      g.blit(PARTS.legL, -2, -2, { clipTop: 112 });
      g.blit(PARTS.legR, 2, -2, { clipTop: 112 });
      // Raised knee armor caps coming forward
      for (const kx of [39, 69]) {
        g.rect(kx, 108, 16, 15, PAL[1]);
        g.rect(kx + 1, 109, 14, 13, PAL[4]);
        g.rect(kx + 2, 110, 12, 10, PAL[8]);
        g.rect(kx + 2, 110, 12, 2, PAL[10]);
        g.hp(kx + 3, 112, PAL[1]); g.hp(kx + 12, 112, PAL[1]);
        g.hp(kx + 3, 118, PAL[1]); g.hp(kx + 12, 118, PAL[1]);
      }
    } else if (p.jumping) {
      g.blit(PARTS.legL, -2, yOff - 10);
      g.blit(PARTS.legR, 2, yOff - 10);
    } else if (p.walking) {
      const liftL = f === 0 ? -7 : f === 2 ? 0 : -2;
      const liftR = f === 2 ? -7 : f === 0 ? 0 : -2;
      g.blit(PARTS.legL, f === 0 ? -1 : 0, yOff + liftL);
      g.blit(PARTS.legR, f === 2 ? 1 : 0, yOff + liftR);
    } else {
      g.blit(PARTS.legL, 0, yOff);
      g.blit(PARTS.legR, 0, yOff);
    }

    // 2. Torso + Waist + Pelvis (moves independently on breathe!)
    g.blit(PARTS.torso, 0, yOff + bob);

    // 3. Arms (independently articulated from shoulders)
    const swing = p.walking ? (f === 0 ? 10 : f === 2 ? -10 : 0) : 0;
    if (p.jumping || p.held) {
      g.blitRot(PARTS.armL, 30, 48, 135, -4, yOff + bob - 4);
      if (prop) g.blitRot(PARTS.armR, 94, 48, -22, 0, yOff + bob);
      else g.blitRot(PARTS.armR, 94, 48, -135, 4, yOff + bob - 4);
    } else {
      // Subtle outward breath shift on arms
      const brX = p.breathe ? 1 : 0;
      if (swing) g.blitRot(PARTS.armL, 30, 48, swing, -brX, yOff + bob);
      else g.blit(PARTS.armL, -brX, yOff + bob);

      if (prop) {
        g.blitRot(PARTS.armR, 94, 48, -14, 0, yOff + bob);
      } else if (p.waving) {
        const wob = f % 2 ? -138 : -124;
        g.blitRot(PARTS.armR, 94, 48, wob, 2, yOff + bob - 2);
      } else if (swing) {
        g.blitRot(PARTS.armR, 94, 48, -swing, brX, yOff + bob);
      } else {
        g.blit(PARTS.armR, brX, yOff + bob);
      }
    }

    // 4. Head + live procedural CRT visor + live camera scope pod
    const hx = p.mood === 'curious' ? 2 : 0;
    g.blit(PARTS.head, hx, yOff + bob);
    drawCRT(g, p, 59 + hx, 19 + yOff + bob, 14, 12);
    drawScopePod(g, p, 77 + hx, 20 + yOff + bob);

    // 5. Prop held in screen-right claw (positioned cleanly in the raised/outstretched hand)
    if (prop) {
      const rows = PROPS[prop];
      drawProp(g, prop, 108 - rows[0].length, 98 + yOff + bob - rows.length);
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

  function draw(pose) {
    const p = Object.assign({ dir: 'front', frame: 0 }, pose);
    if (p.dir === 'left') { p.look = -(p.look || 0); p.sway = -(p.sway || 0); }
    const g = makeCanvas(W, H);
    const bob = p.jumping || p.held ? 0 : p.walking ? (p.frame % 2 ? -2 : 0) : p.breathe ? -2 : 0;
    const yOff = (p.seated ? SEAT : 0) - (p.jolt ? 5 : 0);
    if (p.dir === 'back') drawBack(g, p, bob, yOff);
    else drawFront(g, p); // Note: side views in Option A require side art sheet (flagged in compare UI)
    if (p.dir === 'left') mirror(g.buf, W, H);
    return g.buf;
  }

  return { W, H, RES, FOOT_Y, CHAR_H, STEPS, SEAT, MOODS, PROPS: Object.keys(PROPS), draw };
});
