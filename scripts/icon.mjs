// Draws the app icon as PNGs: a letter B made only of its two gaps, the lower one lit. No image files are kept in the repo.
import { deflateSync } from "node:zlib";

const NIGHT = [20, 22, 21], BONE = [243, 241, 234], AMBER = [224, 176, 98];
// A gap: straight on the left, round on the right (x, y = top left; w, h = size).
const gap = (x0, y0, w, h) => { const r = h / 2, cx = x0 + w - r, cy = y0 + r;
  return (x, y) => x >= x0 && y >= y0 && y <= y0 + h && (x <= cx || Math.hypot(x - cx, y - cy) <= r); };
const upper = gap(144, 96, 190, 140), lower = gap(144, 272, 232, 150);
const colour = (x, y) => upper(x, y) ? BONE : lower(x, y) ? AMBER : NIGHT;

const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = 0xffffffff; for (const v of b) c = table[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, body) => {
  const out = Buffer.alloc(body.length + 12);
  out.writeUInt32BE(body.length, 0); out.write(type, 4, "latin1"); body.copy(out, 8);
  out.writeUInt32BE(crc(out.subarray(4, body.length + 8)), body.length + 8);
  return out;
};

// size in pixels; scale sizes the letter inside the square (Android crops maskable icons to a circle).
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
