// Paints the grids of the grey yard and the empty Hearth: the files their full pictures stream.
// One tile of 4 × 4 m in 512 × 512 texels. Red: the lines (a fine one each 25 cm, a clear one each metre, a bold one at
// the tile's edge); green: a soft grain, so a large face does not read as plastic; blue: a dot at each metre's corner.
// node tools/isle-grid.mjs  -> public/isle-yard.png, public/isle-hearth.png
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const SIZE = 512, METRE = SIZE / 4;

const table = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1;
  return c >>> 0;
});
const crc = bytes => {
  let c = 0xffffffff;
  for (const b of bytes) c = table[(c ^ b) & 255] ^ c >>> 8;
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length), name = Buffer.from(type, 'ascii');
  out.writeUInt32BE(data.length, 0);
  name.copy(out, 4);
  data.copy(out, 8);
  out.writeUInt32BE(crc(Buffer.concat([name, data])), 8 + data.length);
  return out;
}
function png(pixels) {
  const rows = Buffer.alloc((SIZE * 3 + 1) * SIZE);
  for (let y = 0; y < SIZE; y++) {
    rows[y * (SIZE * 3 + 1)] = 0;
    pixels.copy(rows, y * (SIZE * 3 + 1) + 1, y * SIZE * 3, (y + 1) * SIZE * 3);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(SIZE, 0); head.writeUInt32BE(SIZE, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// A soft line: 1 in its middle, 0 past `half` texels, wrapping round the tile.
const line = (p, step, half) => {
  const d = Math.abs(((p + step / 2) % step) - step / 2);
  return Math.max(0, Math.min(1, half + .5 - d));
};
function hash(x, y, seed) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed | 0;
  n = Math.imul(n ^ n >>> 13, 1274126177);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
}
function grain(x, y, seed) {
  let s = 0, w = .5;
  for (let k = 0; k < 4; k++) {
    const cell = 64 >> k, ix = Math.floor(x / cell), iy = Math.floor(y / cell), fx = x / cell - ix, fy = y / cell - iy;
    const v = (a, b) => hash((ix + a) % (SIZE / cell), (iy + b) % (SIZE / cell), seed + k);
    const u = fx * fx * (3 - 2 * fx), t = fy * fy * (3 - 2 * fy);
    s += w * ((v(0, 0) * (1 - u) + v(1, 0) * u) * (1 - t) + (v(0, 1) * (1 - u) + v(1, 1) * u) * t);
    w /= 2;
  }
  return s / .9375;
}

function paint(seed, fine) {
  const pixels = Buffer.alloc(SIZE * SIZE * 3);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const lines = Math.max(line(x, SIZE, 2.2), line(y, SIZE, 2.2), line(x, METRE, 1.1) * .75, line(y, METRE, 1.1) * .75,
      fine * Math.max(line(x, METRE / 4, .45), line(y, METRE / 4, .45)) * .35);
    const dot = Math.max(0, 1 - Math.hypot(((x + METRE / 2) % METRE) - METRE / 2, ((y + METRE / 2) % METRE) - METRE / 2) / 4.5);
    const i = (y * SIZE + x) * 3;
    pixels[i] = Math.round(lines * 255);
    pixels[i + 1] = Math.round(grain(x, y, seed) * 255);
    pixels[i + 2] = Math.round(dot * 255);
  }
  return png(pixels);
}

writeFileSync(new URL('../public/isle-yard.png', import.meta.url), paint(11, 1));
writeFileSync(new URL('../public/isle-hearth.png', import.meta.url), paint(29, 0));
