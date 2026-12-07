// Generates the toolbar icons (public/icon/{16,32,48,128}.png) with no dependencies.
// Design: blue rounded square with white "text lines", like a page of an article.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const outDir = fileURLToPath(new URL('../public/icon/', import.meta.url));
mkdirSync(outDir, { recursive: true });

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

function drawIcon(size) {
  const px = new Uint8Array(size * size * 4);
  const r = size * 0.22; // corner radius
  const lines = [
    { y: 0.3, w: 0.56 },
    { y: 0.46, w: 0.56 },
    { y: 0.62, w: 0.56 },
    { y: 0.78, w: 0.36 },
  ];
  const lineH = Math.max(1, size * 0.08);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      // Rounded-rectangle mask
      const dx = Math.max(r - cx, 0, cx - (size - r));
      const dy = Math.max(r - cy, 0, cy - (size - r));
      if (dx * dx + dy * dy > r * r) continue;
      let color = [37, 99, 235]; // blue-600
      for (const l of lines) {
        const top = l.y * size - lineH / 2;
        if (cy >= top && cy < top + lineH && cx >= size * 0.22 && cx < size * (0.22 + l.w)) {
          color = [255, 255, 255];
        }
      }
      const i = (y * size + x) * 4;
      px.set([...color, 255], i);
    }
  }
  // Each scanline is prefixed with filter byte 0
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    Buffer.from(px.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [16, 32, 48, 128]) {
  writeFileSync(`${outDir}${size}.png`, drawIcon(size));
  console.log(`wrote public/icon/${size}.png`);
}
