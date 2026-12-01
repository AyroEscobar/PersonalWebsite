import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  BLOOM, DAWN_X, DAWN_X_LANDSCAPE, DRIFT, FALLOFF, HORIZON, HORIZON_PORTRAIT, POOLS, RAMP, RAMP_FROM, RISE, ROWS, SECTIONS, SHELL, SHELL_MAX, SUN,
  cssPicture, distance, drift, easeToward, falloff, fieldAt, heroRow, paint, rowAt, sectionState, settle,
} from './field.js'

const css = readFileSync(new URL('../site/site.css', import.meta.url), 'utf8')

test('the still picture is the hero row, landscape and portrait', () => {
  const land = cssPicture(heroRow(HORIZON, false))
  const port = cssPicture(heroRow(HORIZON_PORTRAIT, true))
  assert.ok(css.includes(`overflow:hidden;background:${land.sky}}`), 'the landscape sky in .field')
  assert.ok(css.includes(`.field::before{content:"";position:absolute;inset:0;background:\n  ${land.pools}}`), 'the landscape dawn in .field::before')
  assert.ok(css.includes(` .field{background:${port.sky}}`), 'the portrait sky')
  assert.ok(css.includes(` .field::before{background:\n  ${port.pools}}`), 'the portrait dawn')
})

test('while motion is allowed the still picture is the dawn at time 0, so the canvas fades in without a pop', () => {
  const land = cssPicture(drift(heroRow(HORIZON, false), 0))
  const port = cssPicture(drift(heroRow(HORIZON_PORTRAIT, true), 0))
  const motion = css.slice(css.indexOf('@media (prefers-reduced-motion:no-preference){'))
  assert.ok(motion.includes(` .field::before{background:\n  ${land.pools}}`), 'the landscape start picture')
  assert.ok(motion.includes(`@media (prefers-reduced-motion:no-preference) and (orientation:portrait){\n .field::before{background:\n  ${port.pools}}`), 'the portrait start picture')
})

test('the dawn: a sky over a horizon, the sun on the line at the saddle, warmth around it', () => {
  const r = heroRow(0.9, false)
  const [horizon, bloom, sun, high, shell] = r.pools
  assert.equal(r.sky, 1)
  assert.ok(r.low <= 0.1 && r.hy === 0.9, 'the sky fades to almost nothing on the line')
  for (const p of [horizon, bloom, sun, shell]) assert.ok(p.x === DAWN_X_LANDSCAPE && p.y === 0.9, 'the light sits on the line at the saddle')
  for (const p of heroRow(0.8, true).pools.filter((_, i) => i !== 3)) assert.equal(p.x, DAWN_X, 'portrait: behind the name')
  assert.ok(horizon.s < 0.1 && horizon.a === 1, 'a flat white glow lies on the line')
  assert.ok(sun.r < 0.1 && sun.s === 1 && sun.a === 1, 'a small round sun core')
  assert.ok(shell.a === SHELL_MAX && shell.r > sun.r, 'a ring of shell around it')
  assert.equal(high.a, 0, 'nothing else in the sky')
  assert.equal(heroRow(0.8, true).pools[BLOOM].y, 0.62, 'on a portrait screen the bloom sits behind the name')
})

test('on load the bloom rises into place and brightens, then only the drift moves it', () => {
  const r = heroRow()
  const start = drift(r, 0)
  assert.ok(Math.abs(start.pools[BLOOM].y - (r.pools[BLOOM].y + RISE)) < 1e-12, 'starts RISE lower')
  assert.ok(Math.abs(start.pools[BLOOM].a - RAMP_FROM) < 1e-12, 'at RAMP_FROM strength')
  assert.ok(Math.abs(start.pools[SUN].y - (r.pools[SUN].y + RISE)) < 1e-12, 'the sun rises with it')
  const later = drift(r, RAMP)
  const [ax, ay, tx, ty] = DRIFT[BLOOM]
  assert.ok(Math.abs(later.pools[BLOOM].y - (r.pools[BLOOM].y + ay * Math.sin((2 * Math.PI * RAMP) / ty))) < 1e-9, 'in place by RAMP')
  assert.ok(Math.abs(later.pools[BLOOM].x - (r.pools[BLOOM].x + ax * Math.sin((2 * Math.PI * RAMP) / tx))) < 1e-9)
  assert.equal(later.pools[BLOOM].a, 1)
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
  assert.equal(POOLS[SHELL], 'shell')
})

test('every row is reached exactly, and the close holds past the end', () => {
  for (let i = 0; i < ROWS.length; i++) assert.deepEqual(sectionState(i), ROWS[i])
  assert.deepEqual(sectionState(9), ROWS.at(-1))
})

test('rows interpolate linearly between their neighbours', () => {
  const mid = sectionState(0.5)
  assert.ok(Math.abs(mid.pools[0].x - (ROWS[0].pools[0].x + ROWS[1].pools[0].x) / 2) < 1e-12)
  assert.ok(Math.abs(mid.pools[SHELL].a - (ROWS[0].pools[SHELL].a + ROWS[1].pools[SHELL].a) / 2) < 1e-12)
  assert.ok(Math.abs(mid.sky - (ROWS[0].sky + ROWS[1].sky) / 2) < 1e-12)
  assert.ok(Math.abs(mid.hy - (ROWS[0].hy + ROWS[1].hy) / 2) < 1e-12)
})

test('every strength stays within 0 to 1 and the shell never exceeds .45, at any row and time', () => {
  for (let row = -1; row <= ROWS.length; row += 0.05) {
    for (let t = 0; t < 600; t += 7.3) {
      const f = fieldAt(row, t)
      assert.ok(f.sky >= 0 && f.sky <= 1)
      for (const p of f.pools) assert.ok(p.a >= 0 && p.a <= 1, `strength ${p.a} at row ${row}, t ${t}`)
      assert.ok(f.pools[SHELL].a <= SHELL_MAX, `shell ${f.pools[SHELL].a} at row ${row}`)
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
})

test('the painted dawn: dark sky at the top, white on the line, a range of 40 levels, never past the tokens', () => {
  const W = 128
  const H = 80
  const px = paint(heroRow(), W, H, new Uint8ClampedArray(W * H * 4))
  const at = (x, y) => [...px.slice((y * W + x) * 4, (y * W + x) * 4 + 3)]
  const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
  const line = Math.round(HORIZON * H - 0.5)
  assert.ok(lum(at(Math.round(DAWN_X_LANDSCAPE * W), line)) >= 252, 'white light at the sun on the line')
  assert.ok(lum(at(2, 0)) <= 222, 'the sky is dark at the top')
  assert.ok(lum(at(Math.round(DAWN_X_LANDSCAPE * W), line)) - lum(at(2, 0)) >= 30, 'a range the eye can see')
  for (let row = 0; row <= ROWS.length - 1; row += 0.5) {
    const all = paint(fieldAt(row, 37), W, H, new Uint8ClampedArray(W * H * 4))
    for (let i = 0; i < all.length; i += 4) {
      assert.ok(all[i] >= 210 && all[i + 1] >= 219 && all[i + 2] >= 230 && all[i + 3] === 255, `pixel ${i / 4} at row ${row}`)
    }
  }
})

test('the drift you can see: the bloom edge moves 8 to 12 levels in a typical ten seconds', () => {
  const lum = (b, i) => 0.2126 * b[i] + 0.7152 * b[i + 1] + 0.0722 * b[i + 2]
  for (const [W, H, h, portrait] of [[128, 80, HORIZON, false], [59, 128, HORIZON_PORTRAIT, true]]) {
    const state = sectionState(0, h, portrait)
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
