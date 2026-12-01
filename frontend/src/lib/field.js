/*
  The light behind the page (v6 "Still Air", after review 1 of Nov 30, 2026): dawn on the horizon. A sky
  of --sky that is strongest at the top and fades to almost nothing on the horizon line, a flat white
  glow lying on the line, a bloom of white rising from it, a small white sun core with a ring of warm
  shell around it, and a high light for the sections below the hero. Their place, size and strength
  follow the section in view and drift on slow sine waves; on load the bloom rises and brightens once.
  Pure, so the tests pin it; src/site/effects.js draws it on a 128 pixel canvas and src/site/site.css
  paints the hero row as the still picture.

  Units: x and y are fractions of the viewport, r a fraction of its longer side (the CSS vmax), s the
  ellipse's height over its width (1 is a circle; the horizon glow is flat), a the strength (alpha).
  `sky` is the sky's strength at the top edge, `low` its strength from the horizon line `hy` down. The
  hero row is built for the measured horizon line (effects.js reads .horizon .hz), and for a portrait
  screen the bloom sits behind the name instead of on the line.
*/

/** @typedef {{ x: number, y: number, r: number, s: number, a: number }} Pool */
/** @typedef {{ sky: number, low: number, hy: number, pools: Pool[] }} Field */

/** The pools, in the order every row lists them, with their colors as r,g,b. */
export const POOLS = ['horizon', 'bloom', 'sun', 'high', 'shell']
export const COLORS = ['255,255,255', '255,255,255', '255,255,255', '255,255,255', '247,244,238']
export const BLOOM = 1
export const SUN = 2
/** The shell's index (the one warm pool). */
export const SHELL = 4
/** The ground under the sky: --pearl. */
export const GROUND = '#F4F6F9'
/** The sky: --sky, at `sky` strength at the top and `low` from the horizon line down. */
export const SKY_COLOR = '210,219,230'
/** The falloff every pool shares, [offset, strength multiplier]. Five stops: a two stop gradient shows a
 *  disc edge, this one has none. */
export const FALLOFF = [[0, 1], [0.3, 0.74], [0.62, 0.28], [0.85, 0.06], [1, 0]]
/** Draw order on the canvas, back to front: the high light, the bloom, the shell ring, the glow on the
 *  line, then the sun core on top (the CSS lists them the other way round, top layer first). */
export const DRAW_ORDER = [3, 1, 4, 0, 2]
/** The shell never rises above this strength: the light is brighter than the ground, never more colorful. */
export const SHELL_MAX = 0.45
/** Where the still picture puts the horizon line, landscape and portrait (the canvas uses the measured line). */
export const HORIZON = 0.93
export const HORIZON_PORTRAIT = 0.77
/** The dawn rises through the saddle of the ridgelines, at this x: on a portrait screen behind the name,
 *  on a landscape one in the open gap between the name and the lines beside it (at .62 it rose behind
 *  them). site.css anchors the ridgelines' saddle at the same x. */
export const DAWN_X = 0.62
export const DAWN_X_LANDSCAPE = 0.55

const P = (x, y, r, s, a) => ({ x, y, r, s, a })
const F = (sky, low, hy, pools) => ({ sky, low, hy, pools })

/** The hero: dawn on the horizon line h. */
export function heroRow(h = HORIZON, portrait = false) {
  const x = portrait ? DAWN_X : DAWN_X_LANDSCAPE
  return F(1, 0.1, h, [P(x, h, 0.55, 0.07, 1), P(x, portrait ? 0.62 : h, 0.8, 0.5, 1), P(x, h, 0.09, 1, 1), P(0.7, 0.24, 0.3, 0.85, 0), P(x, h, 0.2, 1, 0.45)])
}

/** The weather per section, in page order: the hero (#top), what he builds (#work), the background
 *  (#background) and contact (#contact). Dawn on the horizon under the hero; below it the sky thins so
 *  the reading sections stay luminous, the light slides right for the work, left for the background, and
 *  is brightest and faintly warm at the close. */
export const SECTIONS = ['top', 'work', 'background', 'contact']
export function rows(h = HORIZON, portrait = false) {
  return [
    heroRow(h, portrait),
    F(0.6, 0.15, 1, [P(0.82, 0.9, 0.6, 0.2, 1), P(0.78, 0.82, 0.8, 0.6, 0.95), P(0.82, 0.9, 0.09, 1, 0), P(0.3, 0.22, 0.34, 0.8, 0.5), P(0.82, 0.9, 0.2, 1, 0)]),
    F(0.55, 0.15, 1, [P(0.18, 0.9, 0.6, 0.2, 1), P(0.22, 0.82, 0.8, 0.6, 0.95), P(0.18, 0.9, 0.09, 1, 0), P(0.74, 0.2, 0.34, 0.8, 0.5), P(0.1, 0.92, 0.36, 1, 0.15)]),
    F(0.45, 0.1, 1, [P(0.5, 0.88, 0.7, 0.25, 1), P(0.5, 0.62, 0.95, 0.7, 1), P(0.5, 0.88, 0.09, 1, 0.6), P(0.5, 0.3, 0.46, 0.85, 0.7), P(0.5, 0.86, 0.3, 1, 0.45)]),
  ]
}
export const ROWS = rows()

/** Drift per pool: x and y amplitudes, then the x and y periods in seconds. The bloom wanders furthest:
 *  its edge moves about 8 to 12 levels in ten seconds, visible if you watch. The sun and its shell ring
 *  move together. The periods share no common factor, so the pattern never visibly repeats. */
export const DRIFT = [
  [0.07, 0.012, 61, 83],
  [0.14, 0.2, 67, 89],
  [0.03, 0.01, 71, 97],
  [0.12, 0.08, 53, 71],
  [0.03, 0.01, 71, 97],
]
/** Every radius breathes by 8% over 41 seconds; the bloom's by 45%, which with its drift moves its edge
 *  8 to 12 levels in a typical ten seconds (the median, over ten minutes of 10 second windows, of the
 *  99th percentile change: 8.2 at 1440 by 900, 10.2 at 390 by 844; npm test pins the range). */
export const BREATH = 0.08
export const BLOOM_BREATH = 0.45
export const BREATH_PERIOD = 41
/** The dawn on load: the bloom, the sun and its ring rise RISE of the viewport into place and the bloom's
 *  strength goes from RAMP_FROM to full, over RAMP seconds on the settle curve. */
export const RAMP = 2.4
export const RISE = 0.03
export const RAMP_FROM = 0.6

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
// exact at both ends (t 0 is a, t 1 is b), so every row is reached exactly
const lerp = (a, b, t) => a * (1 - t) + b * t
const mixPool = (p, q, t) => P(lerp(p.x, q.x, t), lerp(p.y, q.y, t), lerp(p.r, q.r, t), lerp(p.s, q.s, t), lerp(p.a, q.a, t))
const mix = (f, g, t) => F(lerp(f.sky, g.sky, t), lerp(f.low, g.low, t), lerp(f.hy, g.hy, t), f.pools.map((p, i) => mixPool(p, g.pools[i], t)))

/** --ease-settle, cubic-bezier(.22, 1, .36, 1), at progress x. */
export function settle(x) {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const bx = (t) => 3 * (1 - t) * (1 - t) * t * 0.22 + 3 * (1 - t) * t * t * 0.36 + t * t * t
  const by = (t) => 3 * (1 - t) * (1 - t) * t + 3 * (1 - t) * t * t + t * t * t
  let lo = 0
  let hi = 1
  for (let k = 0; k < 40; k++) {
    const m = (lo + hi) / 2
    if (bx(m) < x) lo = m
    else hi = m
  }
  return by((lo + hi) / 2)
}

/** Where the viewport is, as a fractional row: 0 at the hero, ROWS.length - 1 at the close. `center` is
 *  the viewport center's distance from the top of the page, `anchors` the section anchors, in page order. */
export function rowAt(center, anchors) {
  if (center <= anchors[0]) return 0
  for (let i = 1; i < anchors.length; i++) {
    if (center <= anchors[i]) {
      const span = anchors[i] - anchors[i - 1]
      return i - 1 + (span > 0 ? (center - anchors[i - 1]) / span : 1)
    }
  }
  return anchors.length - 1
}

/** The section state for a fractional row, interpolated linearly between the two rows around it. */
export function sectionState(row, h = HORIZON, portrait = false) {
  const all = rows(h, portrait)
  const f = clamp(row, 0, all.length - 1)
  const i = Math.min(Math.floor(f), all.length - 2)
  return mix(all[i], all[i + 1], f - i)
}

/** One step of the 8% per draw easing toward the target, so a fast scroll never snaps the light. */
export function easeToward(current, target, k = 0.08) {
  return mix(current, target, k)
}

/** How far a state is from its target: the largest difference in any number. The light is settled (and
 *  is drawn rarely) once this is tiny. */
export function distance(a, b) {
  let d = Math.max(Math.abs(a.sky - b.sky), Math.abs(a.low - b.low), Math.abs(a.hy - b.hy))
  a.pools.forEach((p, i) => {
    const q = b.pools[i]
    d = Math.max(d, Math.abs(p.x - q.x), Math.abs(p.y - q.y), Math.abs(p.r - q.r), Math.abs(p.s - q.s), Math.abs(p.a - q.a))
  })
  return d
}

/** The dawn and the drift on top of a state at time t (seconds since the light started). At time 0 the
 *  bloom sits RISE lower at RAMP_FROM strength: the start picture, which site.css paints while motion is
 *  allowed. From RAMP on, only the drift moves it. */
export function drift(state, t) {
  const wave = Math.sin((2 * Math.PI * t) / BREATH_PERIOD)
  const e = settle(t / RAMP)
  return F(
    state.sky,
    state.low,
    state.hy,
    state.pools.map((p, i) => {
      const [ax, ay, tx, ty] = DRIFT[i]
      const rise = i === BLOOM || i === SUN || i === SHELL ? RISE * (1 - e) : 0
      const a = i === BLOOM ? p.a * (RAMP_FROM + (1 - RAMP_FROM) * e) : p.a
      const breath = 1 + (i === BLOOM ? BLOOM_BREATH : BREATH) * wave
      return P(p.x + ax * Math.sin((2 * Math.PI * t) / tx), p.y + rise + ay * Math.sin((2 * Math.PI * t) / ty), p.r * breath, p.s, clamp(a, 0, i === SHELL ? SHELL_MAX : 1))
    }),
  )
}

/** The whole light for a fractional row at time t. */
export function fieldAt(row, t, h = HORIZON, portrait = false) {
  return drift(sectionState(row, h, portrait), t)
}

const RGB = COLORS.map((c) => c.split(',').map(Number))
const SKY_RGB = SKY_COLOR.split(',').map(Number)
const GROUND_RGB = [1, 3, 5].map((i) => parseInt(GROUND.slice(i, i + 2), 16))

/** The falloff at t (0 at a pool's center, 1 at its edge): piecewise linear through the five stops, as a
 *  gradient interpolates between its color stops. */
export function falloff(t) {
  if (t >= 1) return 0
  for (let k = 1; k < FALLOFF.length; k++) {
    const [o1, m1] = FALLOFF[k]
    if (t <= o1) {
      const [o0, m0] = FALLOFF[k - 1]
      return m0 + ((m1 - m0) * (t - o0)) / (o1 - o0)
    }
  }
  return 0
}

/** Paints a field into an RGBA buffer of W by H pixels: the picture the CSS draws (pearl, the sky, then
 *  the pools back to front), computed in floating point at each pixel's center and rounded once. A 2D
 *  canvas gradient would be dithered pixel by pixel, and stretched across the screen that dither turns
 *  into faint streaks; these pixels hold the true value, so the stretch is a clean ramp and the grain does
 *  the rest. */
export function paint(f, W, H, out) {
  const L = Math.max(W, H)
  const pools = DRAW_ORDER.filter((i) => f.pools[i].a >= 0.002).map((i) => {
    const p = f.pools[i]
    return { cx: p.x * W, cy: p.y * H, k: 1 / (p.r * L), ks: 1 / (p.r * L * p.s), a: p.a, c: RGB[i] }
  })
  let o = 0
  for (let y = 0; y < H; y++) {
    const py = y + 0.5
    const sa = f.sky + (f.low - f.sky) * clamp(py / (f.hy * H))
    const r0 = GROUND_RGB[0] + (SKY_RGB[0] - GROUND_RGB[0]) * sa
    const g0 = GROUND_RGB[1] + (SKY_RGB[1] - GROUND_RGB[1]) * sa
    const b0 = GROUND_RGB[2] + (SKY_RGB[2] - GROUND_RGB[2]) * sa
    for (let x = 0; x < W; x++) {
      const px = x + 0.5
      let r = r0
      let g = g0
      let b = b0
      for (const p of pools) {
        const dx = (px - p.cx) * p.k
        const dy = (py - p.cy) * p.ks
        const t = Math.sqrt(dx * dx + dy * dy)
        if (t >= 1) continue
        const a = p.a * falloff(t)
        r += (p.c[0] - r) * a
        g += (p.c[1] - g) * a
        b += (p.c[2] - b) * a
      }
      out[o++] = r
      out[o++] = g
      out[o++] = b
      out[o++] = 255
    }
  }
  return out
}

const num = (n) => String(+n.toFixed(4)).replace(/^0\./, '.')
const pct = (n) => `${+(n * 100).toFixed(2)}%`
const vmax = (n) => `${+(n * 100).toFixed(2)}vmax`

/** The CSS background for a field, as site.css writes it: `.field` gets the sky over pearl, and
 *  `.field::before` the pools, top layer first. Tests assert site.css carries exactly these strings for
 *  the hero row (landscape and portrait, the end picture and the start picture), so the still picture
 *  and the canvas's first frame are one picture. */
export function cssPicture(f) {
  const sky = `linear-gradient(180deg,rgba(${SKY_COLOR},${num(f.sky)}) 0,rgba(${SKY_COLOR},${num(f.low)}) ${pct(f.hy)}),var(--pearl)`
  const pools = [...DRAW_ORDER]
    .reverse()
    .filter((i) => f.pools[i].a >= 0.002)
    .map((i) => {
      const p = f.pools[i]
      const stops = FALLOFF.map(([o, m]) => `rgba(${COLORS[i]},${num(p.a * m)}) ${o === 0 ? '0' : pct(o)}`).join(',')
      return `radial-gradient(${vmax(p.r)} ${vmax(p.r * p.s)} at ${pct(p.x)} ${pct(p.y)},${stops})`
    })
    .join(',\n  ')
  return { sky, pools }
}
