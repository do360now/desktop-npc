#!/usr/bin/env python3
"""
Builds Option A (Hybrid Modular Pixel Rig, 128x160) from Ai-01-a.webp.
Extracts the front body into 6 clean modular parts (head, torso, armL, armR, legL, legR),
cuts out the CRT visor and camera-scope sockets for live procedural rendering,
and writes option-a-rig.js (zero-dependency UMD module matching NpcSprite API).
"""
import json
import os
from collections import deque
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
SRC_IMG = os.path.join(ROOT, 'Ai-01-a.webp')
OUT_DIR = os.path.dirname(__file__)

W, H = 128, 160

# Curated 19-color mecha palette sampled directly from Ai-01-a.webp (0 = transparent)
PALETTE = [
    (0, 0, 0, 0),         # 0: transparent
    (9, 11, 16, 255),     # 1: ink black / deep outline & panel seams
    (22, 27, 38, 255),    # 2: gunmetal abyss
    (36, 44, 59, 255),    # 3: gunmetal dark
    (56, 67, 86, 255),    # 4: gunmetal mid
    (82, 95, 117, 255),   # 5: gunmetal light
    (112, 127, 149, 255), # 6: steel mid-light
    (147, 162, 182, 255), # 7: silver shadow
    (184, 198, 214, 255), # 8: silver mid
    (216, 226, 237, 255), # 9: silver bright
    (242, 247, 252, 255), # 10: silver specular
    (118, 24, 28, 255),   # 11: red shadow
    (186, 38, 42, 255),   # 12: red mid
    (226, 62, 56, 255),   # 13: red bright
    (248, 112, 92, 255),  # 14: red specular
    (12, 64, 78, 255),    # 15: cyan deep
    (22, 128, 150, 255),  # 16: cyan mid-dark
    (46, 206, 224, 255),  # 17: cyan bright
    (128, 245, 255, 255), # 18: cyan glow
    (228, 254, 255, 255), # 19: cyan white core
]

def nearest_palette(r, g, b, allow_cyan=True, allow_red=True):
    best_i = 1
    best_d = 1e18
    for i in range(1, len(PALETTE)):
        if not allow_cyan and 15 <= i <= 19:
            continue
        if not allow_red and 11 <= i <= 14:
            continue
        pr, pg, pb, _ = PALETTE[i]
        dr, dg, db = r - pr, g - pg, b - pb
        sat_src = max(r, g, b) - min(r, g, b)
        sat_pal = max(pr, pg, pb) - min(pr, pg, pb)
        d = 2.2 * dr * dr + 3.0 * dg * dg + 2.0 * db * db + 1.5 * (sat_src - sat_pal) ** 2
        if d < best_d:
            best_d = d
            best_i = i
    return best_i

def extract_mask_and_crop():
    im = Image.open(SRC_IMG).convert('RGB')
    w, h = im.size
    px = im.load()

    bg = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        q.append((x, 0))
        q.append((x, h - 1))
    for y in range(h):
        q.append((0, y))
        q.append((w - 1, y))

    while q:
        x, y = q.popleft()
        if x < 0 or y < 0 or x >= w or y >= h or bg[y][x]:
            continue
        r, g, b = px[x, y]
        is_sky = abs(r - 10) <= 10 and abs(g - 13) <= 10 and abs(b - 21) <= 12
        is_floor_shadow = y > 1680 and r < 18 and g < 20 and b < 28 and (b - r) >= 2
        if is_sky or is_floor_shadow:
            bg[y][x] = True
            q.append((x + 1, y)); q.append((x - 1, y))
            q.append((x, y + 1)); q.append((x, y - 1))

    gap_seeds = [
        (310, 950), (310, 1050), (880, 950), (880, 1050),
        (580, 1400), (580, 1600), (580, 1750),
    ]
    for sx, sy in gap_seeds:
        if 0 <= sx < w and 0 <= sy < h and not bg[sy][sx]:
            r, g, b = px[sx, sy]
            if abs(r - 10) <= 12 and abs(g - 13) <= 12 and abs(b - 21) <= 14:
                q.append((sx, sy))
    while q:
        x, y = q.popleft()
        if x < 0 or y < 0 or x >= w or y >= h or bg[y][x]:
            continue
        r, g, b = px[x, y]
        if abs(r - 10) <= 10 and abs(g - 13) <= 10 and abs(b - 21) <= 12:
            bg[y][x] = True
            q.append((x + 1, y)); q.append((x - 1, y))
            q.append((x, y + 1)); q.append((x, y - 1))

    minx, miny, maxx, maxy = w, h, 0, 0
    for y in range(h):
        for x in range(w):
            if not bg[y][x]:
                r, g, b = px[x, y]
                if r + g + b > 45:
                    if x < minx: minx = x
                    if x > maxx: maxx = x
                    if y < miny: miny = y
                    if y > maxy: maxy = y

    pad = 8
    minx = max(0, minx - pad); miny = max(0, miny - pad)
    maxx = min(w - 1, maxx + pad); maxy = min(h - 1, maxy + pad)

    cw, ch = maxx - minx + 1, maxy - miny + 1
    rgba = Image.new('RGBA', (cw, ch), (0, 0, 0, 0))
    out_px = rgba.load()
    for y in range(ch):
        for x in range(cw):
            if not bg[miny + y][minx + x]:
                r, g, b = px[minx + x, miny + y]
                out_px[x, y] = (r, g, b, 255)
    return rgba

def quantize_to_canvas(rgba, target_h=148):
    cw, ch = rgba.size
    scale = target_h / ch
    tw = int(round(cw * scale))
    th = target_h

    grid = [[0] * W for _ in range(H)]
    ox = (W - tw) // 2
    oy = H - 1 - th

    src_rgba = rgba.load()
    for ty in range(th):
        sy0 = ty / scale; sy1 = (ty + 1) / scale
        cy0 = max(0, int(sy0 + 0.22 * (sy1 - sy0)))
        cy1 = min(ch, max(cy0 + 1, int(sy1 - 0.22 * (sy1 - sy0))))
        for tx in range(tw):
            sx0 = tx / scale; sx1 = (tx + 1) / scale
            cx0 = max(0, int(sx0 + 0.22 * (sx1 - sx0)))
            cx1 = min(cw, max(cx0 + 1, int(sx1 - 0.22 * (sx1 - sx0))))

            rs, gs, bs, cnt, tot, dark_cnt = 0, 0, 0, 0, 0, 0
            for sy in range(cy0, cy1):
                for sx in range(cx0, cx1):
                    r, g, b, a = src_rgba[sx, sy]
                    tot += 1
                    if a >= 128:
                        cnt += 1
                        rs += r; gs += g; bs += b
                        if r < 24 and g < 28 and b < 36:
                            dark_cnt += 1
            if cnt * 2 >= tot:
                gx, gy = ox + tx, oy + ty
                if 0 <= gx < W and 0 <= gy < H:
                    # Only allow cyan in the head visor zone and red in the chest logo zone!
                    allow_cyan = (18 <= gy <= 34 and 56 <= gx <= 76)
                    allow_red = (44 <= gy <= 66 and 42 <= gx <= 76)
                    if dark_cnt * 2 >= cnt and (rs / cnt + gs / cnt + bs / cnt) < 75:
                        grid[gy][gx] = 1
                    else:
                        grid[gy][gx] = nearest_palette(rs / cnt, gs / cnt, bs / cnt, allow_cyan=allow_cyan, allow_red=allow_red)

    # Remove single stray pixels
    for y in range(1, H - 1):
        for x in range(1, W - 1):
            if grid[y][x] != 0:
                n = sum(1 for dx, dy in [(-1,0),(1,0),(0,-1),(0,1)] if grid[y+dy][x+dx] != 0)
                if n == 0:
                    grid[y][x] = 0

    # Shift down so bottom-most solid pixel sits on y = H - 1 (FOOT_Y = 159)
    max_y = max(y for y in range(H) for x in range(W) if grid[y][x] != 0)
    shift_y = (H - 1) - max_y
    if shift_y != 0:
        new_grid = [[0] * W for _ in range(H)]
        for y in range(H):
            ny = y + shift_y
            if 0 <= ny < H:
                new_grid[ny] = grid[y][:]
        grid = new_grid

    # Crisp up the Ai-01 chest lettering slightly on the dark inner plate so letters are razor sharp
    # Clear existing slightly fuzzy text band (x=46..72, y=64..70) to gunmetal abyss (2) and stamp crisp 5px-tall font
    for y in range(64, 71):
        for x in range(47, 72):
            if grid[y][x] in (2, 3, 4, 5, 6, 7, 8, 9, 10):
                grid[y][x] = 2
    FONT = [
        ".###..##.......###....##.",
        "##.##.........##.##..###.",
        "#####.##......##.##...##.",
        "##.##.##.####.##.##...##.",
        "##.##.##......##.##...##.",
        "##.##.##.......###....##.",
    ]
    for j, row in enumerate(FONT):
        for i, ch in enumerate(row):
            if ch == '#':
                grid[64 + j][47 + i] = 9 if j < 3 else 8

    # Clean dark outer outline around whole silhouette
    outline_pts = []
    for y in range(H):
        for x in range(W):
            if grid[y][x] != 0:
                continue
            for dx, dy in [(-1,0),(1,0),(0,-1),(0,1)]:
                nx, ny = x + dx, y + dy
                if 0 <= nx < W and 0 <= ny < H and grid[ny][nx] > 1:
                    outline_pts.append((x, y))
                    break
    for x, y in outline_pts:
        grid[y][x] = 1

    return grid

def segment_parts(grid):
    """
    Segment the 128x160 front sprite into 6 clean modular parts so each limb
    and head can animate independently in JS:
      - head:  y <= 39 (excluding shoulder collar lugs at x < 42 or x > 84)
      - armL:  y = 40..108, left of the chest rail seam
      - armR:  y = 40..108, right of the chest rail seam
      - torso: chest + waist + pelvis (y = 38..100, center body)
      - legL:  y >= 95, x < 62
      - legR:  y >= 95, x >= 62
    """
    parts = {name: [[0] * W for _ in range(H)] for name in ['head', 'torso', 'armL', 'armR', 'legL', 'legR']}

    for y in range(H):
        for x in range(W):
            v = grid[y][x]
            if v == 0:
                continue
            # Head (including chin, ear pod, right camera pod)
            if y <= 38 and 41 <= x <= 86:
                parts['head'][y][x] = v
            # Left arm: left of torso silver rail (rail starts at x=37 for y=42..76, gap below y=76)
            elif 38 <= y <= 108 and ((y < 78 and x <= 36) or (y >= 78 and x <= 37)):
                parts['armL'][y][x] = v
            # Right arm: right of torso side face (torso ends around x=86..88)
            elif 38 <= y <= 108 and ((y < 78 and x >= 88) or (y >= 78 and x >= 87)):
                parts['armR'][y][x] = v
            # Legs below pelvis belt
            elif y >= 99:
                if x < 62:
                    parts['legL'][y][x] = v
                else:
                    parts['legR'][y][x] = v
            # Hip joint transition (y=95..98): put outer hip pixels on legs AND pelvis center on torso
            elif y >= 95 and (x <= 51 or x >= 70):
                # Keep pelvis skirt on torso, hip rods on legs too for clean overlap during walk!
                parts['torso'][y][x] = v
                if x < 62:
                    parts['legL'][y][x] = v
                else:
                    parts['legR'][y][x] = v
            else:
                parts['torso'][y][x] = v

    # Ensure neck connector stays on torso (y=37..42, x=56..68) so head bob never leaves a gap
    for y in range(37, 42):
        for x in range(55, 69):
            if grid[y][x] != 0:
                parts['torso'][y][x] = grid[y][x]

    # Ensure shoulder axles connect behind arms on torso so arm swing never exposes a gap
    for y in range(47, 57):
        for x in range(34, 39):
            parts['torso'][y][x] = 2 if y in (47, 56) else (4 if y % 2 == 0 else 2)
        for x in range(86, 91):
            parts['torso'][y][x] = 2 if y in (47, 56) else (4 if y % 2 == 0 else 2)

    return parts

def pack_part(part_grid):
    """Tightly crop a part and RLE-encode its palette indices (0..19) as a compact string."""
    minx, miny, maxx, maxy = W, H, -1, -1
    for y in range(H):
        for x in range(W):
            if part_grid[y][x] != 0:
                if x < minx: minx = x
                if x > maxx: maxx = x
                if y < miny: miny = y
                if y > maxy: maxy = y
    if maxx < minx:
        return {'x': 0, 'y': 0, 'w': 0, 'h': 0, 'd': ''}
    pw = maxx - minx + 1
    ph = maxy - miny + 1
    # Use chars 'a'..'t' (0..19) with run-length count prefix when run >= 3
    chars = 'abcdefghijklmnopqrst'
    flat = [part_grid[miny + y][minx + x] for y in range(ph) for x in range(pw)]
    out = []
    i = 0
    n = len(flat)
    while i < n:
        v = flat[i]
        j = i + 1
        while j < n and flat[j] == v:
            j += 1
        run = j - i
        ch = chars[v]
        if run >= 3:
            out.append(f'{run}{ch}')
        else:
            out.append(ch * run)
        i = j
    return {'x': minx, 'y': miny, 'w': pw, 'h': ph, 'd': ''.join(out)}

def emit_js(packed_parts):
    pal_js = json.dumps([[r, g, b] for r, g, b, _ in PALETTE])
    parts_js = json.dumps(packed_parts, separators=(',', ':'))

    js = f"""// Option A Prototype: Hybrid Modular Pixel Rig (128x160)
// Front body parts extracted & palette-quantized directly from Ai-01-a.webp (19-color mecha palette),
// composited modularly per pose with a LIVE procedural CRT visor, camera-scope sensing LED, and props.
// Side/back views use synthesized matching-palette modular placeholders to illustrate 4-direction parity
// (in production Option A, matching side & back reference sheets would be extracted with the same pipeline).
(function (root, factory) {{
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OptionARig = factory();
}})(typeof self !== 'undefined' ? self : this, function () {{
  const W = {W}, H = {H}, RES = 4, FOOT_Y = {H - 1}, CHAR_H = 148, STEPS = 8, SEAT = 16;
  const MOODS = ['neutral', 'happy', 'curious', 'sleepy', 'surprised', 'concerned'];
  const PAL = {pal_js};
  const RAW_PARTS = {parts_js};
  const WHITE = [255, 255, 255];
  const SWEEP = [0, 1, 2, 3, 3, 2, 1, 0];

  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const clampLook = (v) => Math.max(-1, Math.min(1, Math.round(v || 0)));

  const LENS = {{
    ok:      {{ deep: hex('#0a3b47'), lo: hex('#157e96'), mid: hex('#28cbe0'), glow: hex('#7af3ff'), hi: hex('#e0ffff') }},
    limited: {{ deep: hex('#072b33'), lo: hex('#105a66'), mid: hex('#228d99'), glow: hex('#56b8c2'), hi: hex('#a8dce0') }},
    offline: {{ deep: hex('#4f2b06'), lo: hex('#99550c'), mid: hex('#e89420'), glow: hex('#ffc866'), hi: hex('#fff0bd') }},
  }};

  // Decode compact RLE parts once at load time
  function decodePart(p) {{
    const out = new Uint8Array(p.w * p.h);
    let idx = 0, num = 0;
    const s = p.d;
    for (let i = 0; i < s.length; i++) {{
      const c = s.charCodeAt(i);
      if (c >= 48 && c <= 57) {{
        num = num * 10 + (c - 48);
      }} else {{
        const val = c - 97;
        const count = num || 1;
        for (let k = 0; k < count; k++) out[idx++] = val;
        num = 0;
      }}
    }}
    return {{ x: p.x, y: p.y, w: p.w, h: p.h, px: out }};
  }}

  const PARTS = {{}};
  for (const k of Object.keys(RAW_PARTS)) PARTS[k] = decodePart(RAW_PARTS[k]);

  function makeCanvas(w, h) {{
    const buf = new Uint8ClampedArray(w * h * 4);
    const hp = (x, y, c) => {{
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const i = (y * w + x) * 4;
      buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255;
    }};
    const rect = (x, y, ww, hh, c) => {{
      const x0 = Math.round(x), y0 = Math.round(y), w0 = Math.round(ww), h0 = Math.round(hh);
      for (let j = 0; j < h0; j++) for (let i = 0; i < w0; i++) hp(x0 + i, y0 + j, c);
    }};
    const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && buf[(y * w + x) * 4 + 3] === 255;
    const blit = (part, dx = 0, dy = 0, opts = {{}}) => {{
      const ox = part.x + Math.round(dx);
      const oy = part.y + Math.round(dy);
      const clipBot = opts.clipBot !== undefined ? opts.clipBot : h;
      const clipTop = opts.clipTop !== undefined ? opts.clipTop : 0;
      for (let j = 0; j < part.h; j++) {{
        const py = oy + j;
        if (py < clipTop || py >= clipBot || py < 0 || py >= h) continue;
        for (let i = 0; i < part.w; i++) {{
          const v = part.px[j * part.w + i];
          if (v === 0) continue;
          const px = ox + i;
          if (px < 0 || px >= w) continue;
          const c = PAL[v];
          const k = (py * w + px) * 4;
          buf[k] = c[0]; buf[k + 1] = c[1]; buf[k + 2] = c[2]; buf[k + 3] = 255;
        }}
      }}
    }};
    // Pixel-snapped rotation blit for swinging limbs/waving arm
    const blitRot = (part, pivX, pivY, deg, dx = 0, dy = 0) => {{
      const rad = (deg * Math.PI) / 180;
      const cs = Math.cos(rad), sn = Math.sin(rad);
      const minX = Math.max(0, part.x + dx - part.h);
      const maxX = Math.min(w - 1, part.x + dx + part.w + part.h);
      const minY = Math.max(0, part.y + dy - part.w - part.h);
      const maxY = Math.min(h - 1, part.y + dy + part.h + part.w);
      for (let y = minY; y <= maxY; y++) {{
        for (let x = minX; x <= maxX; x++) {{
          const rx = x - (pivX + dx), ry = y - (pivY + dy);
          const sx = Math.round(rx * cs + ry * sn + pivX) - part.x;
          const sy = Math.round(-rx * sn + ry * cs + pivY) - part.y;
          if (sx < 0 || sy < 0 || sx >= part.w || sy >= part.h) continue;
          const v = part.px[sy * part.w + sx];
          if (v === 0) continue;
          const c = PAL[v];
          const k = (y * w + x) * 4;
          buf[k] = c[0]; buf[k + 1] = c[1]; buf[k + 2] = c[2]; buf[k + 3] = 255;
        }}
      }}
    }};
    return {{ w, h, buf, hp, rect, solid, blit, blitRot }};
  }}

  function scopeState(status, back) {{
    if (!status) return {{ light: null, halo: null, optical: true }};
    if (!status.sensing) return {{ light: null, halo: null, optical: true }};
    const breath = (1 - Math.cos((2 * Math.PI * (status.t || 0)) / STEPS)) / 2;
    return {{
      light: mix(PAL[13], PAL[14], 0.25 + 0.7 * breath),
      halo: mix(PAL[11], PAL[13], 0.3 + 0.45 * breath),
      lit: true,
    }};
  }}

  // Live procedural CRT visor inside the extracted head's bezel (x0=59, y0=19, vw=14, vh=12)
  function drawCRT(g, p, x, y, vw, vh) {{
    const status = p.status || {{}};
    let L = LENS[status.health] || LENS.ok;
    if (p.dim) {{
      L = {{
        deep: L.deep,
        lo: mix(L.lo, L.deep, 0.5),
        mid: mix(L.mid, L.lo, 0.55),
        glow: mix(L.glow, L.mid, 0.5),
        hi: mix(L.hi, L.mid, 0.55),
      }};
    }}
    const glowAmt = typeof p.lensGlow === 'number' ? Math.min(1, Math.max(0, p.lensGlow)) : (p.mouth ? 0.85 : 0);
    const midC = glowAmt > 0 ? mix(L.mid, L.glow, glowAmt * 0.7) : L.mid;
    const glowC = glowAmt > 0 ? mix(L.glow, WHITE, glowAmt * 0.5) : L.glow;
    const coreC = glowAmt > 0 ? mix(L.hi, WHITE, 0.5 + glowAmt * 0.5) : L.hi;

    // Dark recessed CRT cavity
    g.rect(x, y, vw, vh, PAL[1]);
    g.rect(x + 1, y + 1, vw - 2, vh - 2, L.deep);

    if (p.blink) {{
      const my = y + (vh >> 1);
      g.rect(x + 1, my, vw - 2, 1, L.lo);
      g.rect(x + 2, my, vw - 4, 1, glowC);
      return;
    }}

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
    if (glowAmt > 0.3) {{
      // Voice active: expand horizontal equalizer pulse
      g.rect(cx - 3, cy, 6, 1, WHITE);
    }}

    // Subtle CRT scanline texture
    for (let sy = y + 2; sy < y + vh - 2; sy += 2) {{
      g.hp(x + 1, sy, L.deep);
      g.hp(x + vw - 2, sy, L.deep);
    }}

    // Thinking scan sweep
    if (status.thinking) {{
      const span = Math.max(1, vw - 4);
      const col = Math.round((SWEEP[(status.t || 0) % STEPS] * span) / 3);
      g.rect(x + 1 + col, y + 1, 2, vh - 2, WHITE);
    }}

    // Specular glass glint
    g.hp(x + 2, y + 2, L.hi);

    // Mood eyelids/expressions
    const lidDark = PAL[2], lidMid = PAL[4], lidHi = PAL[6];
    if (p.mood === 'happy') {{
      // Cheerful upward cheek-arc smile cutting bottom of CRT
      const steps = 4;
      for (let k = 0; k < steps; k++) {{
        const cw = vw - 2 - k * 2;
        if (cw > 0) g.rect(x + 1 + k, y + vh - 2 - k, cw, 1, lidDark);
      }}
    }} else if (p.mood === 'concerned') {{
      // Angled worried brow
      for (let k = 0; k < 5; k++) {{
        const cw = Math.max(2, Math.round(((vw - 2) * (5 - k)) / 5));
        g.rect(x + 1, y + 1 + k, cw, 1, k === 0 ? lidHi : lidMid);
        g.hp(x + cw, y + 1 + k, PAL[1]);
      }}
    }} else if (p.mood === 'sleepy') {{
      const cover = vh - 4;
      g.rect(x + 1, y + 1, vw - 2, cover, lidMid);
      g.rect(x + 1, y + 1, vw - 2, 1, lidHi);
      g.rect(x + 1, y + cover, vw - 2, 1, PAL[1]);
    }} else if (p.mood === 'curious') {{
      // Slight cocked brow highlight
      g.rect(x + 1, y + 1, 5, 2, lidMid);
      g.rect(x + 1, y + 2, 5, 1, PAL[1]);
    }}
  }}

  // Live procedural optical camera scope on right side of head (x=76..82, y=19..25)
  function drawScopePod(g, p, sx, sy) {{
    const sc = scopeState(p.status, false);
    // Dark recessed camera bezel
    g.rect(sx, sy, 5, 5, PAL[1]);
    if (sc.lit) {{
      g.rect(sx, sy, 5, 5, sc.halo);
      g.rect(sx + 1, sy + 1, 3, 3, sc.light);
      g.hp(sx + 1, sy + 1, WHITE);
    }} else {{
      // Crisp dark optical camera lens (exact look of Ai-01-a.webp)
      g.rect(sx + 1, sy + 1, 3, 3, PAL[3]);
      g.hp(sx + 2, sy + 2, PAL[2]);
      g.hp(sx + 1, sy + 1, PAL[6]);
    }}
  }}

  // 128x160 Props (clock and envelope) held in claw
  const PROPS = {{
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
  }};
  const PROP_COL = {{ f: PAL[10], e: PAL[8], l: PAL[6], k: PAL[1], r: PAL[13], m: PAL[12] }};

  function drawProp(g, name, X, Y) {{
    const rows = PROPS[name];
    if (!rows) return;
    const at = (i, j) => j >= 0 && j < rows.length && i >= 0 && i < rows[j].length && rows[j][i] !== '.';
    for (let j = -1; j <= rows.length; j++) {{
      for (let i = -1; i <= rows[0].length; i++) {{
        if (at(i, j) || !(at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1))) continue;
        g.hp(X + i, Y + j, PAL[1]);
      }}
    }}
    rows.forEach((row, j) => [...row].forEach((ch, i) => {{ if (ch !== '.') g.hp(X + i, Y + j, PROP_COL[ch]); }}));
  }}

  // Draw crisp outer ink rim around non-ink edge pixels after rotating/moving parts
  function cleanOutline(g) {{
    const edge = [];
    for (let y = 0; y < H; y++) {{
      for (let x = 0; x < W; x++) {{
        if (g.solid(x, y)) continue;
        if (g.solid(x - 1, y) || g.solid(x + 1, y) || g.solid(x, y - 1) || g.solid(x, y + 1)) edge.push([x, y]);
      }}
    }}
    for (const [x, y] of edge) g.hp(x, y, PAL[1]);
  }}

  // Synthesized matching-palette modular back view (reuses extracted limbs + rear battery pack)
  function drawBack(g, p, bob, yOff) {{
    const f = p.frame;
    const liftL = p.jumping ? -8 : p.walking && f === 0 ? -6 : 0;
    const liftR = p.jumping ? -8 : p.walking && f === 2 ? -6 : 0;
    const sway = p.held ? (p.sway || 0) * 8 : 0;

    if (p.held) {{
      g.blitRot(PARTS.legL, 48, 98, sway, 0, yOff);
      g.blitRot(PARTS.legR, 76, 98, sway, 0, yOff);
    }} else {{
      g.blit(PARTS.legL, 0, yOff + liftL);
      g.blit(PARTS.legR, 0, yOff + liftR);
    }}

    const swing = p.walking ? (f === 0 ? 10 : f === 2 ? -10 : 0) : 0;
    if (p.jumping || p.held) {{
      g.blitRot(PARTS.armL, 30, 48, 135, -3, yOff + bob - 4);
      g.blitRot(PARTS.armR, 94, 48, -135, 3, yOff + bob - 4);
    }} else {{
      g.blitRot(PARTS.armL, 30, 48, swing, 0, yOff + bob);
      g.blitRot(PARTS.armR, 94, 48, -swing, 0, yOff + bob);
    }}

    // Reuse torso silhouette, then paint clean rear battery hatch over chest graphic
    g.blit(PARTS.torso, 0, yOff + bob);
    const ty = 43 + yOff + bob;
    g.rect(44, ty + 3, 32, 31, PAL[2]);
    g.rect(46, ty + 5, 28, 27, PAL[3]);
    g.rect(46, ty + 5, 28, 2, PAL[5]);
    g.rect(46, ty + 30, 28, 2, PAL[1]);
    // Cooling vents & bolts
    for (let vy = 0; vy < 4; vy++) {{
      g.rect(50, ty + 10 + vy * 4, 20, 2, PAL[1]);
      g.rect(50, ty + 12 + vy * 4, 20, 1, PAL[5]);
    }}
    for (const bx of [48, 70]) {{
      g.rect(bx, ty + 7, 2, 2, PAL[8]);
      g.rect(bx, ty + 27, 2, 2, PAL[7]);
    }}

    // Head silhouette from behind (panel + vents, sensing halo on left side)
    const hx = p.mood === 'curious' ? -2 : 0;
    g.blit(PARTS.head, hx, yOff + bob);
    const hy = 15 + yOff + bob;
    g.rect(52 + hx, hy + 3, 24, 18, PAL[3]);
    g.rect(53 + hx, hy + 4, 22, 16, PAL[2]);
    for (let vy = 0; vy < 3; vy++) g.rect(56 + hx, hy + 7 + vy * 4, 16, 2, PAL[1]);
    const sc = scopeState(p.status, true);
    if (sc.lit) {{
      g.rect(76 + hx, hy + 5, 5, 4, sc.halo);
      g.rect(77 + hx, hy + 6, 3, 2, sc.light);
    }}
  }}

  // Front view: authentic extracted Ai-01-a.webp modular rig + live CRT & scope
  function drawFront(g, p) {{
    const f = p.frame;
    const bob = p.jumping || p.held ? 0 : p.walking ? (f % 2 ? -2 : 0) : p.breathe ? -2 : 0;
    const yOff = (p.seated ? SEAT : 0) - (p.jolt ? 5 : 0);
    const prop = PROPS[p.prop] ? p.prop : null;

    // 1. Legs
    if (p.held) {{
      const deg = (p.sway || 0) * 10;
      g.blitRot(PARTS.legL, 48, 98, deg, 0, yOff - 4);
      g.blitRot(PARTS.legR, 76, 98, deg, 0, yOff - 4);
    }} else if (p.seated) {{
      // Seated: foreshortened shins/boots + forward silver knees
      g.blit(PARTS.legL, -2, -2, {{ clipTop: 112 }});
      g.blit(PARTS.legR, 2, -2, {{ clipTop: 112 }});
      // Raised knee armor caps coming forward
      for (const kx of [39, 69]) {{
        g.rect(kx, 108, 16, 15, PAL[1]);
        g.rect(kx + 1, 109, 14, 13, PAL[4]);
        g.rect(kx + 2, 110, 12, 10, PAL[8]);
        g.rect(kx + 2, 110, 12, 2, PAL[10]);
        g.hp(kx + 3, 112, PAL[1]); g.hp(kx + 12, 112, PAL[1]);
        g.hp(kx + 3, 118, PAL[1]); g.hp(kx + 12, 118, PAL[1]);
      }}
    }} else if (p.jumping) {{
      g.blit(PARTS.legL, -2, yOff - 10);
      g.blit(PARTS.legR, 2, yOff - 10);
    }} else if (p.walking) {{
      const liftL = f === 0 ? -7 : f === 2 ? 0 : -2;
      const liftR = f === 2 ? -7 : f === 0 ? 0 : -2;
      g.blit(PARTS.legL, f === 0 ? -1 : 0, yOff + liftL);
      g.blit(PARTS.legR, f === 2 ? 1 : 0, yOff + liftR);
    }} else {{
      g.blit(PARTS.legL, 0, yOff);
      g.blit(PARTS.legR, 0, yOff);
    }}

    // 2. Torso + Waist + Pelvis (moves independently on breathe!)
    g.blit(PARTS.torso, 0, yOff + bob);

    // 3. Arms (independently articulated from shoulders)
    const swing = p.walking ? (f === 0 ? 10 : f === 2 ? -10 : 0) : 0;
    if (p.jumping || p.held) {{
      g.blitRot(PARTS.armL, 30, 48, 135, -4, yOff + bob - 4);
      if (prop) g.blitRot(PARTS.armR, 94, 48, -22, 0, yOff + bob);
      else g.blitRot(PARTS.armR, 94, 48, -135, 4, yOff + bob - 4);
    }} else {{
      // Subtle outward breath shift on arms
      const brX = p.breathe ? 1 : 0;
      if (swing) g.blitRot(PARTS.armL, 30, 48, swing, -brX, yOff + bob);
      else g.blit(PARTS.armL, -brX, yOff + bob);

      if (prop) {{
        g.blitRot(PARTS.armR, 94, 48, -14, 0, yOff + bob);
      }} else if (p.waving) {{
        const wob = f % 2 ? -138 : -124;
        g.blitRot(PARTS.armR, 94, 48, wob, 2, yOff + bob - 2);
      }} else if (swing) {{
        g.blitRot(PARTS.armR, 94, 48, -swing, brX, yOff + bob);
      }} else {{
        g.blit(PARTS.armR, brX, yOff + bob);
      }}
    }}

    // 4. Head + live procedural CRT visor + live camera scope pod
    const hx = p.mood === 'curious' ? 2 : 0;
    g.blit(PARTS.head, hx, yOff + bob);
    drawCRT(g, p, 59 + hx, 19 + yOff + bob, 14, 12);
    drawScopePod(g, p, 77 + hx, 20 + yOff + bob);

    // 5. Prop held in screen-right claw (positioned cleanly in the raised/outstretched hand)
    if (prop) {{
      const rows = PROPS[prop];
      drawProp(g, prop, 108 - rows[0].length, 98 + yOff + bob - rows.length);
    }}
  }}

  function mirror(buf, w, h) {{
    for (let y = 0; y < h; y++) {{
      for (let x = 0; x < w / 2; x++) {{
        const a = (y * w + x) * 4, b = (y * w + (w - 1 - x)) * 4;
        for (let k = 0; k < 4; k++) {{ const t = buf[a + k]; buf[a + k] = buf[b + k]; buf[b + k] = t; }}
      }}
    }}
  }}

  function draw(pose) {{
    const p = Object.assign({{ dir: 'front', frame: 0 }}, pose);
    if (p.dir === 'left') {{ p.look = -(p.look || 0); p.sway = -(p.sway || 0); }}
    const g = makeCanvas(W, H);
    const bob = p.jumping || p.held ? 0 : p.walking ? (p.frame % 2 ? -2 : 0) : p.breathe ? -2 : 0;
    const yOff = (p.seated ? SEAT : 0) - (p.jolt ? 5 : 0);
    if (p.dir === 'back') drawBack(g, p, bob, yOff);
    else drawFront(g, p); // Note: side views in Option A require side art sheet (flagged in compare UI)
    if (p.dir === 'left') mirror(g.buf, W, H);
    return g.buf;
  }}

  return {{ W, H, RES, FOOT_Y, CHAR_H, STEPS, SEAT, MOODS, PROPS: Object.keys(PROPS), draw }};
}});
"""
    out_path = os.path.join(OUT_DIR, 'option-a-rig.js')
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write(js)
    print(f'Wrote {out_path} ({len(js):,} bytes, packed parts JSON: {len(parts_js):,} bytes)')

if __name__ == '__main__':
    rgba = extract_mask_and_crop()
    grid = quantize_to_canvas(rgba, target_h=148)
    parts = segment_parts(grid)
    packed = {k: pack_part(v) for k, v in parts.items()}
    for k, v in packed.items():
        print(f'  part {k:6s}: ({v["x"]:3d},{v["y"]:3d}) {v["w"]:2d}x{v["h"]:2d}  rle={len(v["d"]):4d} chars')
    emit_js(packed)
