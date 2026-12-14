// Renders crisp side-by-side PNG comparison sheets for Current 64x80 vs Option A vs Option B.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const dir = __dirname;
const Cur = require(path.join(dir, '..', '..', '..', 'src', 'sprite.js'));
const OptA = require(path.join(dir, 'option-a-rig.js'));
const OptB = require(path.join(dir, 'option-b-proc.js'));

function crc32(buf) {
  let c, crc = ~0;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return ~crc >>> 0;
}

function writePng(filePath, width, height, rgba) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1);
  }
  const out = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(filePath, out);
}

// Tiny crisp 5x7 uppercase/lowercase bitmap font for sheet headers
const GLYPHS = {
  A: ['01110','10001','10001','11111','10001','10001','10001'],
  B: ['11110','10001','10001','11110','10001','10001','11110'],
  C: ['01111','10000','10000','10000','10000','10000','01111'],
  D: ['11110','10001','10001','10001','10001','10001','11110'],
  E: ['11111','10000','10000','11110','10000','10000','11111'],
  F: ['11111','10000','10000','11110','10000','10000','10000'],
  G: ['01111','10000','10000','10111','10001','10001','01111'],
  H: ['10001','10001','10001','11111','10001','10001','10001'],
  I: ['11111','00100','00100','00100','00100','00100','11111'],
  J: ['00111','00010','00010','00010','10010','10010','01100'],
  K: ['10001','10010','10100','11000','10100','10010','10001'],
  L: ['10000','10000','10000','10000','10000','10000','11111'],
  M: ['10001','11011','10101','10101','10001','10001','10001'],
  N: ['10001','11001','10101','10011','10001','10001','10001'],
  O: ['01110','10001','10001','10001','10001','10001','01110'],
  P: ['11110','10001','10001','11110','10000','10000','10000'],
  Q: ['01110','10001','10001','10001','10101','10010','01101'],
  R: ['11110','10001','10001','11110','10100','10010','10001'],
  S: ['01111','10000','10000','01110','00001','00001','11110'],
  T: ['11111','00100','00100','00100','00100','00100','00100'],
  U: ['10001','10001','10001','10001','10001','10001','01110'],
  V: ['10001','10001','10001','10001','10001','01010','00100'],
  W: ['10001','10001','10001','10101','10101','11011','10001'],
  X: ['10001','10001','01010','00100','01010','10001','10001'],
  Y: ['10001','10001','01010','00100','00100','00100','00100'],
  Z: ['11111','00001','00010','00100','01000','10000','11111'],
  '0': ['01110','10011','10101','10101','11001','10001','01110'],
  '1': ['00100','01100','00100','00100','00100','00100','01110'],
  '2': ['01110','10001','00001','00110','01000','10000','11111'],
  '3': ['11110','00001','00001','01110','00001','00001','11110'],
  '4': ['00010','00110','01010','10010','11111','00010','00010'],
  '5': ['11111','10000','11110','00001','00001','10001','01110'],
  '6': ['01110','10000','11110','10001','10001','10001','01110'],
  '7': ['11111','00001','00010','00100','01000','01000','01000'],
  '8': ['01110','10001','10001','01110','10001','10001','01110'],
  '9': ['01110','10001','10001','01111','00001','00001','01110'],
  '-': ['00000','00000','00000','11111','00000','00000','00000'],
  ':': ['00000','00100','00100','00000','00100','00100','00000'],
  '(': ['00010','00100','01000','01000','01000','00100','00010'],
  ')': ['01000','00100','00010','00010','00010','00100','01000'],
  '/': ['00001','00010','00010','00100','01000','01000','10000'],
  '+': ['00000','00100','00100','11111','00100','00100','00000'],
  '.': ['00000','00000','00000','00000','00000','00100','00100'],
  ' ': ['00000','00000','00000','00000','00000','00000','00000'],
};

function makeImg(w, h, bg) {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    buf[i * 4] = bg[0]; buf[i * 4 + 1] = bg[1]; buf[i * 4 + 2] = bg[2]; buf[i * 4 + 3] = 255;
  }
  const fillRect = (x, y, ww, hh, c) => {
    for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) {
      const px = x + i, py = y + j;
      if (px < 0 || py < 0 || px >= w || py >= h) continue;
      const idx = (py * w + px) * 4;
      buf[idx] = c[0]; buf[idx + 1] = c[1]; buf[idx + 2] = c[2]; buf[idx + 3] = 255;
    }
  };
  const blitSprite = (sprite, sw, sh, ox, oy, scale) => {
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const s = (y * sw + x) * 4;
      if (!sprite[s + 3]) continue;
      for (let j = 0; j < scale; j++) for (let i = 0; i < scale; i++) {
        const px = ox + x * scale + i, py = oy + y * scale + j;
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        const d = (py * w + px) * 4;
        buf[d] = sprite[s]; buf[d + 1] = sprite[s + 1]; buf[d + 2] = sprite[s + 2]; buf[d + 3] = 255;
      }
    }
  };
  const drawText = (txt, x, y, scale, c) => {
    let cx = x;
    for (const ch of txt.toUpperCase()) {
      const g = GLYPHS[ch] || GLYPHS[' '];
      for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) {
        if (g[j][i] === '1') fillRect(cx + i * scale, y + j * scale, scale, scale, c);
      }
      cx += 6 * scale;
    }
  };
  return { w, h, buf, fillRect, blitSprite, drawText };
}

// 1. Hero comparison sheet: Current 64x80 vs Option A vs Option B at 3x closeup + 1x native 1080p on dark & light
function buildHero() {
  const colW = 410, pad = 24;
  const W = colW * 3 + pad * 2;
  const H = 760;
  const img = makeImg(W, H, [15, 19, 28]);

  const cols = [
    { title: 'CURRENT (64X80)', mod: Cur, zScale: 6, nScale: 2 },
    { title: 'OPTION A: RIG (128X160)', mod: OptA, zScale: 3, nScale: 1 },
    { title: 'OPTION B: PROC (128X160)', mod: OptB, zScale: 3, nScale: 1 },
  ];

  img.drawText('AI-01 VISUAL UPGRADE: CURRENT VS OPTION A VS OPTION B', pad, 18, 2, [225, 238, 250]);

  cols.forEach((col, i) => {
    const x0 = pad + i * colW;
    // Card dark backdrop (zoomed 3x / 6x = 384x480)
    img.fillRect(x0, 48, colW - 16, 510, [22, 27, 38]);
    img.drawText(col.title, x0 + 12, 58, 2, [130, 220, 240]);
    const buf = col.mod.draw({ dir: 'front', status: {} });
    img.blitSprite(buf, col.mod.W, col.mod.H, x0 + 5, 76, col.zScale);

    // Bottom row: 1x native 1080p size (128x160) on BOTH dark and light desktops!
    const y1 = 574;
    img.fillRect(x0, y1, (colW - 24) >> 1, 170, [22, 27, 38]);
    img.fillRect(x0 + ((colW - 24) >> 1) + 8, y1, (colW - 24) >> 1, 170, [224, 230, 237]);
    img.drawText('1080P DARK', x0 + 10, y1 + 6, 1, [160, 178, 198]);
    img.drawText('1080P LIGHT', x0 + ((colW - 24) >> 1) + 18, y1 + 6, 1, [40, 50, 65]);
    img.blitSprite(buf, col.mod.W, col.mod.H, x0 + 32, y1 + 10, col.nScale);
    img.blitSprite(buf, col.mod.W, col.mod.H, x0 + ((colW - 24) >> 1) + 40, y1 + 10, col.nScale);
  });

  writePng(path.join(dir, 'compare-hero.png'), W, H, img.buf);
  console.log('Wrote compare-hero.png');
}

// 2. States & poses sheet: Option A (top row) vs Option B (bottom row) across 9 dynamic states
function buildStates() {
  const states = [
    ['HAPPY', { mood: 'happy', status: {} }],
    ['SLEEPY', { mood: 'sleepy', status: {} }],
    ['CONCERNED', { mood: 'concerned', status: {} }],
    ['SENSING', { status: { sensing: true, t: 4 } }],
    ['THINKING', { status: { thinking: true, t: 2 } }],
    ['OFFLINE', { status: { health: 'offline' } }],
    ['WAVE', { waving: true, frame: 1, status: {} }],
    ['WALK 0', { walking: true, frame: 0, status: {} }],
    ['CLOCK', { prop: 'clock', status: {} }],
    ['SEATED', { seated: true, dim: true, status: {} }],
    ['BACK', { dir: 'back', status: { sensing: true, t: 4 } }],
    ['SIDE RIGHT', { dir: 'right', walking: true, frame: 0, status: {} }],
  ];

  const cols = 6, rowsPerOpt = 2, scale = 2;
  const cellW = 128 * scale + 16; // 272
  const cellH = 160 * scale + 34; // 354
  const pad = 20;
  const W = cols * cellW + pad * 2;
  const H = 56 + rowsPerOpt * cellH + 40 + rowsPerOpt * cellH + pad;
  const img = makeImg(W, H, [15, 19, 28]);

  const drawBlock = (label, mod, yTop, accent) => {
    img.drawText(label, pad, yTop, 2, accent);
    states.forEach(([name, pose], idx) => {
      const c = idx % cols, r = Math.floor(idx / cols);
      const x0 = pad + c * cellW, y0 = yTop + 26 + r * cellH;
      img.fillRect(x0, y0, cellW - 8, cellH - 8, [24, 30, 42]);
      const buf = mod.draw(pose);
      img.blitSprite(buf, mod.W, mod.H, x0 + 4, y0 + 22, scale);
      img.drawText(name, x0 + 8, y0 + 6, 2, [200, 214, 230]);
    });
  };

  drawBlock('OPTION A: HYBRID MODULAR PIXEL RIG (NOTE: SIDE USES FRONT PLACEHOLDER UNTIL SIDE ART AUTHORED)', OptA, 16, [120, 235, 250]);
  drawBlock('OPTION B: 128X160 PURE-PROCEDURAL RENDERER (ALL 4 DIRECTIONS + ALL POSES LIVE)', OptB, 56 + rowsPerOpt * cellH + 12, [255, 196, 110]);

  writePng(path.join(dir, 'compare-states.png'), W, H, img.buf);
  console.log('Wrote compare-states.png');
}

buildHero();
buildStates();
