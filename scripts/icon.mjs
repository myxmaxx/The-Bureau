// Draws the app icon as PNGs: a letter B in thirteen punched holes, white on black. No image files are kept in the repo.
// Fed through a five-hole teleprinter a column at a time, it reads: letters follow, Y, Y, R. R and Y were the line-test signal.
import { deflateSync } from "node:zlib";

const BLACK = [0, 0, 0], WHITE = [255, 255, 255];
const B = ["###.", "#..#", "###.", "#..#", "###."], STEP = 80, HOLE = 34.5;
const colour = (x, y) => {
  const i = Math.round((x - 256) / STEP + 1.5), j = Math.round((y - 256) / STEP + 2);
  return B[j]?.[i] === "#" && Math.hypot(x - 256 - (i - 1.5) * STEP, y - 256 - (j - 2) * STEP) <= HOLE ? WHITE : BLACK;
};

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
