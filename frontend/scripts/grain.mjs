// Writes public/img/grain.png, the grain tile over the light (v6 Still Air). Run by hand (npm run grain),
// never by the build; commit the file it writes. Zero dependencies, seeded, so the same file comes out
// every time.
//
//   npm run grain
//
// A 256 x 256 seamless monochrome noise tile, shown at 128 CSS pixels (sharp on retina screens) and 3.5%
// strength. Every pixel is independent, so the tile has no seam. It is a 1 bit palette PNG with two grays
// (#808080 and #FFFFFF): at 3.5% over the pearl ground that dithers the soft gradients by about two levels
// either way, enough to stop banding and too little to read as texture. Two levels keep it near 8 kB; 16
// levels of the same noise would be 33 kB, over the 12 kB budget.
import { writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'

const OUT = fileURLToPath(new URL('../public/img/grain.png', import.meta.url))
const SIZE = 256
const SEED = 0x5e5f0a
const LEVELS = [0x80, 0xff]

/** mulberry32: a small seeded PRNG, so the tile is reproducible. */
function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body) >>> 0)
  return Buffer.concat([len, body, crc])
}

const rand = rng(SEED)
const stride = SIZE / 8; // 1 bit per pixel
const raw = Buffer.alloc((stride + 1) * SIZE)
for (let y = 0; y < SIZE; y++) {
  raw[y * (stride + 1)] = 0; // filter: none
  for (let x = 0; x < SIZE; x++) {
    if (rand() < 0.5) raw[y * (stride + 1) + 1 + (x >> 3)] |= 0x80 >> (x & 7)
  }
}

const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(SIZE, 0)
ihdr.writeUInt32BE(SIZE, 4)
ihdr[8] = 1; // bit depth
ihdr[9] = 3; // palette
const plte = Buffer.from(LEVELS.flatMap((v) => [v, v, v]))
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('PLTE', plte),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
])
writeFileSync(OUT, png)
console.log(`[grain] public/img/grain.png ${SIZE}x${SIZE}, ${png.length} B`)
