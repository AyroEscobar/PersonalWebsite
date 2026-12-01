/*
  The light behind the page (v6 "Still Air", carried over from the system built for esvotech.com on
  Mon Nov 30, 2026): a sky that is mist at the top and pearl lower down, white light lying on the
  horizon, a softer dome of white rising from it, a high light, mist gathering in the two upper corners
  and a breath of warm shell. Their place, size and strength follow the section in view and drift on
  slow sine waves. Pure, so the tests pin it; src/site/effects.js draws it on a 128 pixel canvas and
  src/site/site.css paints the hero row as the still picture.

  Units: x and y are fractions of the viewport, r a fraction of its longer side (the CSS vmax), s the
  ellipse's height over its width (1 is a circle; the horizon glow is flat), a the strength (alpha).
  `sky` is how strong the mist is at the top edge of the sky gradient, `low` at the bottom edge. The hero
  row at time 0 is exactly the CSS picture in site.css (.field and .field::before; a test compares them),
  so the canvas fades in over it without a pop.
*/

/** @typedef {{ x: number, y: number, r: number, s: number, a: number }} Pool */
/** @typedef {{ sky: number, low: number, pools: Pool[] }} Field */

/** The pools, in the order every row lists them, with their colors as r,g,b. */
export const POOLS = ['horizon', 'dome', 'high', 'mist A', 'mist B', 'shell']
export const COLORS = ['255,255,255', '255,255,255', '255,255,255', '228,233,240', '228,233,240', '247,244,238']
/** The shell's index (the one warm pool). */
export const SHELL = 5
/** The ground under the sky: --pearl. */
export const GROUND = '#F4F6F9'
/** The sky gradient: --mist at `sky` strength at the top, `low` at the bottom edge. */
export const SKY_COLOR = '228,233,240'
/** The falloff every pool shares, [offset, strength multiplier]. Five stops: a two stop gradient shows a
 *  disc edge, this one has none. */
export const FALLOFF = [[0, 1], [0.3, 0.74], [0.62, 0.28], [0.85, 0.06], [1, 0]]
/** Draw order on the canvas, back to front: mist B, mist A, shell, the high light, the dome, then the
 *  horizon on top (the CSS lists the horizon first, which is the top layer). */
export const DRAW_ORDER = [4, 3, 5, 2, 1, 0]
/** The shell never rises above this strength: the light is brighter than the ground, never more colorful. */
export const SHELL_MAX = 0.45

const P = (x, y, r, s, a) => ({ x, y, r, s, a })
const F = (sky, low, pools) => ({ sky, low, pools })

/** The weather per section, in page order: the hero (#top), what he builds (#work), the background
 *  (#background) and contact (#contact). The light lies on the horizon under the hero, slides right for
 *  the work, left for the background, and is brightest and faintly warm at the close. */
export const SECTIONS = ['top', 'work', 'background', 'contact']
export const ROWS = [
  F(0.9, 0.65, [P(0.5, 0.93, 0.5, 0.1, 1), P(0.5, 0.95, 0.62, 0.5, 1), P(0.7, 0.24, 0.3, 0.85, 0.8), P(0, 0, 0.62, 0.8, 0.95), P(1, 0, 0.56, 0.8, 0.85), P(0.76, 0.1, 0.36, 1, 0)]),
  F(0.85, 0.5, [P(0.82, 0.86, 0.6, 0.2, 1), P(0.78, 0.8, 0.8, 0.6, 0.95), P(0.3, 0.2, 0.34, 0.8, 0.5), P(0, 0.1, 0.62, 0.85, 0.95), P(1, 0, 0.48, 0.85, 0.7), P(0.76, 0.1, 0.36, 1, 0)]),
  F(0.8, 0.45, [P(0.18, 0.86, 0.6, 0.2, 1), P(0.22, 0.8, 0.8, 0.6, 0.95), P(0.74, 0.2, 0.34, 0.8, 0.5), P(1, 0.12, 0.62, 0.85, 0.9), P(0, 0, 0.48, 0.85, 0.7), P(0.1, 0.92, 0.36, 1, 0.15)]),
  F(0.6, 0.3, [P(0.5, 0.88, 0.7, 0.25, 1), P(0.5, 0.6, 0.95, 0.7, 1), P(0.5, 0.3, 0.46, 0.85, 0.7), P(0, 0, 0.5, 0.85, 0.75), P(1, 0, 0.5, 0.85, 0.75), P(0.5, 0.04, 0.46, 1, 0.45)]),
]

/** Drift per pool: x and y amplitudes, then the x and y periods in seconds. Slow enough that nothing
 *  moves while a line is read, quick enough that the light has visibly shifted after ten seconds of
 *  watching. The horizon slides along the horizon more than it rises. The periods share no common
 *  factor, so the pattern never visibly repeats. */
export const DRIFT = [
  [0.07, 0.01, 61, 83],
  [0.06, 0.02, 67, 89],
  [0.12, 0.08, 53, 71],
  [0.09, 0.06, 59, 79],
  [0.09, 0.06, 73, 97],
  [0.09, 0.09, 79, 101],
]
/** The radius breathes by 8% over 41 seconds. */
export const BREATH = 0.08
export const BREATH_PERIOD = 41

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
// exact at both ends (t 0 is a, t 1 is b), so every row is reached exactly
const lerp = (a, b, t) => a * (1 - t) + b * t
const mixPool = (p, q, t) => P(lerp(p.x, q.x, t), lerp(p.y, q.y, t), lerp(p.r, q.r, t), lerp(p.s, q.s, t), lerp(p.a, q.a, t))
const mix = (f, g, t) => F(lerp(f.sky, g.sky, t), lerp(f.low, g.low, t), f.pools.map((p, i) => mixPool(p, g.pools[i], t)))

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
export function sectionState(row) {
  const f = clamp(row, 0, ROWS.length - 1)
  const i = Math.min(Math.floor(f), ROWS.length - 2)
  return mix(ROWS[i], ROWS[i + 1], f - i)
}

/** One step of the 8% per draw easing toward the target, so a fast scroll never snaps the light. */
export function easeToward(current, target, k = 0.08) {
  return mix(current, target, k)
}

/** How far a state is from its target: the largest difference in any number. The light is settled (and
 *  is drawn rarely) once this is tiny. */
export function distance(a, b) {
  let d = Math.max(Math.abs(a.sky - b.sky), Math.abs(a.low - b.low))
  a.pools.forEach((p, i) => {
    const q = b.pools[i]
    d = Math.max(d, Math.abs(p.x - q.x), Math.abs(p.y - q.y), Math.abs(p.r - q.r), Math.abs(p.s - q.s), Math.abs(p.a - q.a))
  })
  return d
}

/** The drift on top of a state at time t (seconds since the light started). Time 0 adds nothing, so the
 *  first frame is the CSS picture. */
export function drift(state, t) {
  const breath = 1 + BREATH * Math.sin((2 * Math.PI * t) / BREATH_PERIOD)
  return F(
    state.sky,
    state.low,
    state.pools.map((p, i) => {
      const [ax, ay, tx, ty] = DRIFT[i]
      return P(p.x + ax * Math.sin((2 * Math.PI * t) / tx), p.y + ay * Math.sin((2 * Math.PI * t) / ty), p.r * breath, p.s, clamp(p.a, 0, i === SHELL ? SHELL_MAX : 1))
    }),
  )
}

/** The whole light for a fractional row at time t. */
export function fieldAt(row, t) {
  return drift(sectionState(row), t)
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
    const sa = f.sky + (f.low - f.sky) * (py / H)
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
 *  `.field::before` the pools, top layer first. A test asserts site.css carries exactly these two
 *  strings for the hero row, so the still picture and the canvas's first frame are one picture. */
export function cssPicture(f) {
  const sky = `linear-gradient(180deg,rgba(${SKY_COLOR},${num(f.sky)}) 0,rgba(${SKY_COLOR},${num(f.low)}) 100%),var(--pearl)`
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
