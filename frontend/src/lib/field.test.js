import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  BLOOM, DAWN_X, DAWN_X_PHONE, DRIFT, FALLOFF, HALO, HALO_MAX, HORIZON, HORIZON_PHONE, POOLS, RAMP, RAMP_FROM, RISE, ROWS, SECTIONS, STREAK_A, STREAK_B, SUN, SUN_FALLOFF,
  cssPicture, distance, drift, easeToward, falloff, fieldAt, heroRow, paint, rowAt, sectionState, settle, skyAt,
} from './field.js'

const css = readFileSync(new URL('../site/site.css', import.meta.url), 'utf8')

test('the still picture is the hero row, on a laptop and on a phone', () => {
  const land = cssPicture(heroRow(HORIZON, false))
  const phone = cssPicture(heroRow(HORIZON_PHONE, true))
  assert.ok(css.includes(`overflow:hidden;background:${land.sky}}`), 'the laptop sky in .field')
  assert.ok(css.includes(`.field::before{content:"";position:absolute;inset:0;background:\n  ${land.pools}}`), 'the laptop dawn in .field::before')
  assert.ok(css.includes(` .field{background:${phone.sky}}`), 'the phone sky')
  assert.ok(css.includes(` .field::before{background:\n  ${phone.pools}}`), 'the phone dawn')
})

test('while motion is allowed the still picture is the dawn at time 0, so the canvas fades in without a pop', () => {
  const land = cssPicture(drift(heroRow(HORIZON, false), 0))
  const phone = cssPicture(drift(heroRow(HORIZON_PHONE, true), 0))
  const motion = css.slice(css.indexOf('@media (prefers-reduced-motion:no-preference){'))
  assert.ok(motion.includes(` .field::before{background:\n  ${land.pools}}`), 'the laptop start picture')
  assert.ok(motion.includes(`@media (prefers-reduced-motion:no-preference) and (max-width:759.98px){\n .field::before{background:\n  ${phone.pools}}`), 'the phone start picture')
})

test('the dawn: a sky still half there at the line, the sun half risen in the saddle, a warm halo, two streaks', () => {
  const r = heroRow(0.9, false)
  assert.equal(r.sky, 1)
  assert.ok(r.low >= 0.5 && r.mid > r.low && r.hy === 0.9, 'the sky is still at least half there on the line, so the light can show')
  const sun = r.pools[SUN]
  assert.ok(sun.x === DAWN_X && sun.y < 0.9 && sun.y > 0.88 && sun.r <= 0.03 && sun.a === 1, 'a small sun just above the line at the saddle')
  assert.ok(r.pools[HALO].x === DAWN_X && r.pools[HALO].a === HALO_MAX && r.pools[HALO].r > sun.r, 'a warm halo around it')
  assert.ok(r.pools[0].y < 0.9 && r.pools[0].s <= 0.05, 'the glow lies on and above the line')
  for (const i of [STREAK_A, STREAK_B]) assert.ok(r.pools[i].y < 0.5 && r.pools[i].s <= 0.05 && r.pools[i].a > 0, 'lit cloud streaks in the upper half')
  const ph = heroRow(HORIZON_PHONE, true)
  assert.ok(ph.pools[SUN].x === DAWN_X_PHONE && HORIZON_PHONE === 0.5, 'on a phone the line is at half the screen and the sun centered')
  assert.deepEqual(SUN_FALLOFF[1], [0.55, 1], 'the sun is a soft disc, flat to .55 of its radius')
})

test('the sky runs through three stops and is flat below the line', () => {
  const r = heroRow(0.9)
  assert.equal(skyAt(r, 0), r.sky)
  assert.ok(Math.abs(skyAt(r, 0.6 * 0.9) - r.mid) < 1e-12)
  assert.ok(Math.abs(skyAt(r, 0.9) - r.low) < 1e-12)
  assert.equal(skyAt(r, 0.97), r.low)
})

test('on load the pool of light rises into place and brightens, then only the drift moves it', () => {
  const r = heroRow()
  const start = drift(r, 0)
  assert.ok(Math.abs(start.pools[BLOOM].y - (r.pools[BLOOM].y + RISE)) < 1e-12, 'starts RISE lower')
  assert.ok(Math.abs(start.pools[BLOOM].a - RAMP_FROM * r.pools[BLOOM].a) < 1e-12, 'at RAMP_FROM of its strength')
  assert.ok(Math.abs(start.pools[SUN].y - (r.pools[SUN].y + RISE)) < 1e-12, 'the sun rises with it')
  const later = drift(r, RAMP)
  const [ax, ay, tx, ty] = DRIFT[BLOOM]
  assert.ok(Math.abs(later.pools[BLOOM].y - (r.pools[BLOOM].y + ay * Math.sin((2 * Math.PI * RAMP) / ty))) < 1e-9, 'in place by RAMP')
  assert.ok(Math.abs(later.pools[BLOOM].x - (r.pools[BLOOM].x + ax * Math.sin((2 * Math.PI * RAMP) / tx))) < 1e-9)
  assert.ok(Math.abs(later.pools[BLOOM].a - r.pools[BLOOM].a) < 1e-12)
})

test('the settle curve is the token curve: monotonic, no overshoot, half way early', () => {
  assert.equal(settle(0), 0)
  assert.equal(settle(1), 1)
  let prev = 0
  for (let x = 0.01; x < 1; x += 0.01) {
    const v = settle(x)
    assert.ok(v >= prev - 1e-9 && v <= 1, `monotonic and never past 1 at ${x}`)
    prev = v
  }
  assert.ok(settle(0.13) > 0.45 && settle(0.13) < 0.6, 'about half way at 13% of the time')
})

test('one row per section, every row lists every pool', () => {
  assert.equal(ROWS.length, SECTIONS.length)
  for (const row of ROWS) assert.equal(row.pools.length, POOLS.length)
  assert.equal(DRIFT.length, POOLS.length)
  assert.equal(POOLS[HALO], 'halo')
})

test('every row is reached exactly, and the close holds past the end', () => {
  for (let i = 0; i < ROWS.length; i++) assert.deepEqual(sectionState(i), ROWS[i])
  assert.deepEqual(sectionState(9), ROWS.at(-1))
})

test('rows interpolate linearly between their neighbours', () => {
  const mid = sectionState(0.5)
  assert.ok(Math.abs(mid.pools[0].x - (ROWS[0].pools[0].x + ROWS[1].pools[0].x) / 2) < 1e-12)
  assert.ok(Math.abs(mid.pools[HALO].a - (ROWS[0].pools[HALO].a + ROWS[1].pools[HALO].a) / 2) < 1e-12)
  assert.ok(Math.abs(mid.sky - (ROWS[0].sky + ROWS[1].sky) / 2) < 1e-12)
  assert.ok(Math.abs(mid.hy - (ROWS[0].hy + ROWS[1].hy) / 2) < 1e-12)
})

test('every strength stays within 0 to 1 and the halo never exceeds .55, at any row and time', () => {
  for (let row = -1; row <= ROWS.length; row += 0.05) {
    for (let t = 0; t < 600; t += 7.3) {
      const f = fieldAt(row, t)
      assert.ok(f.sky >= 0 && f.sky <= 1)
      for (const p of f.pools) assert.ok(p.a >= 0 && p.a <= 1, `strength ${p.a} at row ${row}, t ${t}`)
      assert.ok(f.pools[HALO].a <= HALO_MAX, `halo ${f.pools[HALO].a} at row ${row}`)
      for (const p of f.pools) assert.ok(p.r > 0 && p.s > 0 && p.s <= 1, 'radius and squash stay positive')
    }
  }
})

test('after the dawn, the drift never moves a pool further than its amplitude', () => {
  for (let t = RAMP; t < 2000; t += 3.7) {
    const f = drift(ROWS[2], t)
    f.pools.forEach((p, i) => {
      assert.ok(Math.abs(p.x - ROWS[2].pools[i].x) <= DRIFT[i][0] + 1e-12)
      assert.ok(Math.abs(p.y - ROWS[2].pools[i].y) <= DRIFT[i][1] + 1e-6)
    })
  }
})

test('the viewport center maps onto the section anchors', () => {
  const anchors = [400, 1400, 2400, 3200]
  assert.equal(rowAt(0, anchors), 0)
  assert.equal(rowAt(400, anchors), 0)
  assert.equal(rowAt(900, anchors), 0.5)
  assert.equal(rowAt(2400, anchors), 2)
  assert.equal(rowAt(9000, anchors), 3)
})

test('easing moves 8% of the way per draw, never overshoots, and settles', () => {
  const last = ROWS.length - 1
  let cur = easeToward(ROWS[0], ROWS[last])
  assert.ok(Math.abs(cur.pools[0].y - (ROWS[0].pools[0].y + 0.08 * (ROWS[last].pools[0].y - ROWS[0].pools[0].y))) < 1e-12)
  let draws = 1
  while (distance(cur, ROWS[last]) > 0.0005) {
    cur = easeToward(cur, ROWS[last])
    draws++
  }
  // A jump from the hero to the close is caught up in about six seconds at 15 draws a second.
  assert.ok(draws < 100, `${draws} draws`)
  cur.pools.forEach((p, i) => assert.ok(Math.abs(p.a - ROWS[last].pools[i].a) < 0.001))
})

test('the falloff passes through every stop and is 0 past the edge', () => {
  for (const [o, m] of FALLOFF) assert.ok(Math.abs(falloff(o) - m) < 1e-12, `stop ${o}`)
  assert.equal(falloff(1.5), 0)
  for (let t = 0; t < 1; t += 0.01) assert.ok(falloff(t) >= falloff(t + 0.01) - 1e-12, 'never brightens outward')
  for (const [o, m] of SUN_FALLOFF) assert.ok(Math.abs(falloff(o, SUN_FALLOFF) - m) < 1e-12, `sun stop ${o}`)
})

test('the painted dawn hits its marks: the disc white, the air around it darker, the ends of the horizon darker still', () => {
  const lum = (b, i) => 0.2126 * b[i] + 0.7152 * b[i + 1] + 0.0722 * b[i + 2]
  for (const [W, H, h, phone] of [[1440, 900, 0.924, false], [390, 844, 0.5, true]]) {
    const f = heroRow(h, phone)
    const px = paint(f, W, H, new Uint8ClampedArray(W * H * 4))
    const at = (x, y) => lum(px, (Math.round(y) * W + Math.round(x)) * 4)
    const cx = f.pools[SUN].x * W
    const cy = f.pools[SUN].y * H
    assert.ok(at(cx, cy) >= 254.5, `${W}: the sun disc is white (${at(cx, cy).toFixed(1)})`)
    let ring = 0
    for (let a = 20; a <= 160; a += 5) ring = Math.max(ring, at(cx + 60 * Math.cos((a * Math.PI) / 180), cy - 60 * Math.sin((a * Math.PI) / 180)))
    assert.ok(ring <= 236, `${W}: the sky 60px from the sun is 236 at most (${ring.toFixed(1)})`)
    for (const x of [4, W - 5]) assert.ok(at(x, h * H - 3) <= 228, `${W}: the ends of the horizon are 228 at most (${at(x, h * H - 3).toFixed(1)})`)
    assert.ok(at(4, 2) <= 220, `${W}: the sky is darkest at the top`)
  }
  for (let row = 0; row <= ROWS.length - 1; row += 0.5) {
    const all = paint(fieldAt(row, 37), 128, 80, new Uint8ClampedArray(128 * 80 * 4))
    for (let i = 0; i < all.length; i += 4) assert.ok(all[i] >= 210 && all[i + 1] >= 219 && all[i + 2] >= 212 && all[i + 3] === 255, `pixel ${i / 4} at row ${row}`)
  }
})

test('the drift you can see: the bloom edge moves 8 to 12 levels in a typical ten seconds', () => {
  const lum = (b, i) => 0.2126 * b[i] + 0.7152 * b[i + 1] + 0.0722 * b[i + 2]
  for (const [W, H, h, phone] of [[128, 80, HORIZON, false], [59, 128, HORIZON_PHONE, true]]) {
    const state = sectionState(0, h, phone)
    const p99s = []
    for (let t = 3; t < 600; t += 10) {
      const a = paint(drift(state, t), W, H, new Uint8ClampedArray(W * H * 4))
      const b = paint(drift(state, t + 10), W, H, new Uint8ClampedArray(W * H * 4))
      const d = []
      for (let i = 0; i < a.length; i += 4) d.push(Math.abs(lum(a, i) - lum(b, i)))
      d.sort((x, y) => x - y)
      p99s.push(d[Math.floor(d.length * 0.99)])
    }
    p99s.sort((x, y) => x - y)
    const median = p99s[Math.floor(p99s.length / 2)]
    assert.ok(median >= 8 && median <= 12, `${W} by ${H}: median ${median.toFixed(1)} levels in ten seconds`)
    assert.ok(p99s.at(-1) <= 22, `${W} by ${H}: never more than 22 levels in ten seconds (${p99s.at(-1).toFixed(1)})`)
  }
})
