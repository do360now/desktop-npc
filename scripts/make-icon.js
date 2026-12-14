// Renders the sprite to PNG: build/icon.png (installer/app icon); with --sheet,
// a contact sheet of every pose for eyeballing the art; with --strip, the README picture.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const Sprite = require('../src/sprite.js');

function crc32(buf) {
  let c, crc = ~0;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return ~crc >>> 0;
}

function png(width, height, rgba) {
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
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

// nearest-neighbour blit of a sprite into a larger RGBA image
function blit(dst, dstW, sprite, ox, oy, scale) {
  for (let y = 0; y < Sprite.H; y++) for (let x = 0; x < Sprite.W; x++) {
    const s = (y * Sprite.W + x) * 4;
    if (!sprite[s + 3]) continue;
    for (let j = 0; j < scale; j++) for (let i = 0; i < scale; i++) {
      const d = ((oy + y * scale + j) * dstW + ox + x * scale + i) * 4;
      dst[d] = sprite[s]; dst[d + 1] = sprite[s + 1]; dst[d + 2] = sprite[s + 2]; dst[d + 3] = 255;
    }
  }
}

const outDir = path.join(__dirname, '..', 'build');
fs.mkdirSync(outDir, { recursive: true });

const size = 512, scale = 3; // macOS wants at least 512 px; 128x160 art at 3x is 384x480
const icon = new Uint8ClampedArray(size * size * 4);
blit(icon, size, Sprite.draw({ dir: 'front' }), (size - Sprite.W * scale) / 2, (size - Sprite.H * scale) / 2 - 12, scale);
fs.writeFileSync(path.join(outDir, 'icon.png'), png(size, size, icon));

// --strip <png>: a transparent row of poses, used as the picture in the README
if (process.argv.includes('--strip')) {
  const poses = [
    { dir: 'front' }, { dir: 'front', waving: true, frame: 1 }, { dir: 'right', walking: true, frame: 0 },
    { dir: 'right', walking: true, frame: 2 }, { dir: 'back', walking: true, frame: 0 }, { dir: 'left', walking: true, frame: 0 },
    { dir: 'front', jumping: true },
  ];
  const s = 2, cw = Sprite.W * s + 10, w = poses.length * cw, h = Sprite.H * s;
  const strip = new Uint8ClampedArray(w * h * 4);
  poses.forEach((p, i) => blit(strip, w, Sprite.draw(p), i * cw + 5, 0, s));
  const out = process.argv[process.argv.indexOf('--strip') + 1];
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, png(w, h, strip));
}

if (process.argv.includes('--sheet')) {
  const poses = [];
  for (const dir of ['front', 'back', 'right', 'left']) {
    poses.push({ dir }, { dir, breathe: true, blink: true, mouth: true });
    for (let frame = 0; frame < 4; frame++) poses.push({ dir, frame, walking: true });
    poses.push({ dir, jumping: true }, { dir, waving: true, frame: 1 });
  }
  const cols = 8, s = 2, cw = Sprite.W * s + 8, ch = Sprite.H * s + 8;
  const w = cols * cw, h = Math.ceil(poses.length / cols) * ch;
  const sheet = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { sheet[i * 4] = 70; sheet[i * 4 + 1] = 110; sheet[i * 4 + 2] = 90; sheet[i * 4 + 3] = 255; }
  poses.forEach((p, i) => blit(sheet, w, Sprite.draw(p), (i % cols) * cw + 4, Math.floor(i / cols) * ch + 4, s));
  const out = process.argv[process.argv.indexOf('--sheet') + 1];
  fs.writeFileSync(out, png(w, h, sheet));
}
