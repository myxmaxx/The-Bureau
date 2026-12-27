// Draws the app icon, a kraft registry tag with the file letter B, as PNGs. No image files are kept in the repo.
import { deflateSync } from "node:zlib";

const NIGHT = [20, 22, 21], KRAFT = [184, 149, 106];
const inTag = (x, y) => x >= 120 && x <= 392 && y >= 84 && y <= 428 && x - 120 + (y - 84) >= 56 && 392 - x + (y - 84) >= 56;
const bar = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
const bowl = (cx, cy, r) => (x, y) => x >= cx && Math.abs(Math.hypot(x - cx, y - cy) - r) <= 15;
const inked = [
  (x, y) => Math.hypot(x - 256, y - 132) <= 17,                                         // the punched hole
  bar(148, 389.5, 364, 394.5),                                                          // the rule
  bar(191, 172, 221, 364), bar(178, 172, 262, 202), bar(191, 248, 272, 278), bar(178, 334, 272, 364),
  bowl(262, 225, 38), bowl(272, 306, 43),
];
const colour = (x, y) => inTag(x, y) && !inked.some(f => f(x, y)) ? KRAFT : NIGHT;

const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = 0xffffffff; for (const v of b) c = table[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, body) => {
  const out = Buffer.alloc(body.length + 12);
  out.writeUInt32BE(body.length, 0); out.write(type, 4, "latin1"); body.copy(out, 8);
  out.writeUInt32BE(crc(out.subarray(4, body.length + 8)), body.length + 8);
  return out;
};

// size in pixels; scale shrinks the tag inside the square (Android crops maskable icons to a circle).
export function icon(size, scale = 1) {
  const S = 4, raw = Buffer.alloc(size * (size * 3 + 1));
  for (let py = 0, o = 0; py < size; py++) {
    raw[o++] = 0;
    for (let px = 0; px < size; px++) {
      const sum = [0, 0, 0];
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
        const at = (p, k) => (((p + (k + 0.5) / S) / size) * 512 - 256) / scale + 256;
        const c = colour(at(px, i), at(py, j));
        for (let n = 0; n < 3; n++) sum[n] += c[n];
      }
      for (const v of sum) raw[o++] = Math.round(v / (S * S));
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
