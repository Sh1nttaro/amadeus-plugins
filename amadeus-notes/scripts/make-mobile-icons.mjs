// Renders the PWA icons for the mobile shell (mobile/icon-192.png, icon-512.png)
// without any image dependency: a rounded blue-violet square with a white check mark,
// rasterised with 4x4 supersampling and written as a plain RGBA PNG (zlib).
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "mobile");
const SIZES = [192, 512];
const BG_FROM = [0x41, 0x76, 0xe6];
const BG_TO = [0x6d, 0x5d, 0xf6];
const SS = 4;

// ---------------------------------------------------------------- PNG writer
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- glyph geometry
// All coordinates are normalised to the icon square (0..1).
function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const len = vx * vx + vy * vy;
  const t = len > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len)) : 0;
  const dx = px - (ax + vx * t);
  const dy = py - (ay + vy * t);
  return Math.sqrt(dx * dx + dy * dy);
}

function insideRoundedRect(x, y, r) {
  if (x < 0 || y < 0 || x > 1 || y > 1) return false;
  const cx = Math.max(r, Math.min(1 - r, x));
  const cy = Math.max(r, Math.min(1 - r, y));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

const CHECK_A = [0.27, 0.52, 0.43, 0.68];
const CHECK_B = [0.43, 0.68, 0.74, 0.35];
const CHECK_HALF = 0.055;
const BAR = [0.27, 0.83, 0.73, 0.83];
const BAR_HALF = 0.032;

function isGlyph(x, y) {
  if (distToSegment(x, y, ...CHECK_A) <= CHECK_HALF) return true;
  if (distToSegment(x, y, ...CHECK_B) <= CHECK_HALF) return true;
  return distToSegment(x, y, ...BAR) <= BAR_HALF;
}

function render(size) {
  const out = Buffer.alloc(size * size * 4);
  const corner = 0.215;
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let bg = 0;
      let fg = 0;
      for (let sy = 0; sy < SS; sy += 1) {
        for (let sx = 0; sx < SS; sx += 1) {
          const x = (px + (sx + 0.5) / SS) / size;
          const y = (py + (sy + 0.5) / SS) / size;
          if (!insideRoundedRect(x, y, corner)) continue;
          if (isGlyph(x, y)) fg += 1;
          else bg += 1;
        }
      }
      const total = SS * SS;
      const alpha = (bg + fg) / total;
      const i = (py * size + px) * 4;
      if (alpha <= 0) continue;
      const mix = Math.min(1, Math.max(0, (px + py) / (2 * size)));
      const base = [0, 1, 2].map((c) => Math.round(BG_FROM[c] + (BG_TO[c] - BG_FROM[c]) * mix));
      const white = fg / (bg + fg || 1);
      for (let c = 0; c < 3; c += 1) out[i + c] = Math.round(base[c] + (255 - base[c]) * white);
      out[i + 3] = Math.round(alpha * 255);
    }
  }
  return out;
}

mkdirSync(outDir, { recursive: true });
for (const size of SIZES) {
  const file = path.join(outDir, `icon-${size}.png`);
  writeFileSync(file, encodePng(size, render(size)));
  console.log("wrote", file);
}
