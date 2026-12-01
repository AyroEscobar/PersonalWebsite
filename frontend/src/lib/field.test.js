import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DRIFT, FALLOFF, POOLS, ROWS, SECTIONS, SHELL, SHELL_MAX, cssPicture, distance, drift, easeToward, falloff, fieldAt, paint, rowAt, sectionState } from './field.js'

test('time 0 at the hero is exactly the first row (the CSS picture)', () => {
  assert.deepEqual(fieldAt(0, 0), ROWS[0])
  assert.deepEqual(fieldAt(-3, 0), ROWS[0])
})

test('site.css paints exactly the hero row as the still picture', () => {
  const css = readFileSync(new URL('../site/site.css', import.meta.url), 'utf8')
  const { sky, pools } = cssPicture(ROWS[0])
  assert.ok(css.includes(`background:${sky}}`), 'the sky in .field')
  assert.ok(css.includes(`.field::before{content:"";position:absolute;inset:0;background:\n  ${pools}}`), 'the pools in .field::before')
})

test('the light is the right way up under the hero: mist in the sky, white on the horizon', () => {
  const [horizon, dome, high, mistA, mistB] = ROWS[0].pools
  assert.ok(ROWS[0].sky > ROWS[0].low, 'the sky is mistier at the top than at the bottom')
  assert.ok(horizon.y > 0.85 && horizon.a === 1 && horizon.s < 0.5, 'a flat white glow lies on the horizon')
  assert.ok(dome.y > 0.85 && dome.a >= 0.9, 'the dome of light rises from the horizon')
  assert.ok(high.y < 0.4 && high.a < horizon.a, 'the high light is softer than the horizon')
  assert.ok(mistA.y <= 0.1 && mistB.y <= 0.1, 'mist gathers at the top')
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

test('the drift never moves a pool further than its amplitude', () => {
  for (let t = 0; t < 2000; t += 3.7) {
    const f = drift(ROWS[2], t)
    f.pools.forEach((p, i) => {
      assert.ok(Math.abs(p.x - ROWS[2].pools[i].x) <= DRIFT[i][0] + 1e-12)
      assert.ok(Math.abs(p.y - ROWS[2].pools[i].y) <= DRIFT[i][1] + 1e-12)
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

test('the painted hero is light the right way up, and never darker or more colorful than the tokens', () => {
  const W = 128
  const H = 80
  const px = paint(fieldAt(0, 0), W, H, new Uint8ClampedArray(W * H * 4))
  const at = (x, y) => [...px.slice((y * W + x) * 4, (y * W + x) * 4 + 3)]
  const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
  assert.ok(lum(at(64, 75)) > lum(at(2, 2)) + 8, 'the horizon is brighter than the misty corner')
  assert.ok(lum(at(64, 75)) >= 250, 'white light lies on the horizon')
  for (let row = 0; row <= ROWS.length - 1; row += 0.5) {
    const all = paint(fieldAt(row, 37), W, H, new Uint8ClampedArray(W * H * 4))
    for (let i = 0; i < all.length; i += 4) {
      assert.ok(all[i] >= 228 && all[i + 1] >= 233 && all[i + 2] >= 238 && all[i + 3] === 255, `pixel ${i / 4} at row ${row}`)
    }
  }
})
