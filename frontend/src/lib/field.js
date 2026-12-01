/*
  The light behind the page (v6 "Still Air", after reviews 1 and 2 of Nov 30, 2026): dawn on the horizon.
  A sky of --sky, strongest at the top, still half there at the horizon line, so the light can show
  against it; a small soft sun disc half risen in the saddle of the ridgelines, a warm --dawn halo around
  it, a tight pool of light at the saddle and a short glow on the line; two lit cloud streaks high in the
  sky. Their place, size and strength follow the section in view and drift on slow sine waves; on load
  the pool of light rises and brightens once. Pure, so the tests pin it; src/site/effects.js draws it on
  a 128 pixel canvas and src/site/site.css paints the hero row as the still picture.

  Units: x and y are fractions of the viewport, r a fraction of its longer side (the CSS vmax), s the
  ellipse's height over its width (1 is a circle; the glow and the streaks are flat), a the strength.
  The sky runs from `sky` at the top edge through `mid` at 60% of the way down to the horizon line `hy`,
  to `low` at the line and below it. The hero row is built for the measured horizon line (effects.js
  reads .hero .hz); on a phone (under 760px) the line is at half the screen and the sun is centered.
*/

/** @typedef {{ x: number, y: number, r: number, s: number, a: number }} Pool */
/** @typedef {{ sky: number, mid: number, low: number, hy: number, disc: number[][], sb: number, pools: Pool[] }} Field */

/** The pools, in the order every row lists them, with their colors as r,g,b. */
export const POOLS = ['horizon', 'bloom', 'sun', 'streak', 'halo']
export const COLORS = ['255,255,255', '255,255,255', '255,255,255', '255,255,255', '246,231,212']
export const HORIZON_GLOW = 0
export const BLOOM = 1
export const SUN = 2
export const STREAK = 3
/** The halo's index (the one warm pool, --dawn). */
export const HALO = 4
/** The ground under the sky: --pearl. */
export const GROUND = '#F4F6F9'
/** The sky: --sky. */
export const SKY_COLOR = '210,219,230'
/** The falloff the pools share, [offset, strength multiplier]. Five stops: a two stop gradient shows a
 *  disc edge, this one has none. */
export const FALLOFF = [[0, 1], [0.3, 0.74], [0.62, 0.28], [0.85, 0.06], [1, 0]]
/** The sun's own falloff, a soft disc: on a wider screen flat to half its radius with a short edge, on a
 *  phone flat to .55 with a longer one. A field carries its own (`disc`). */
export const SUN_FALLOFF = [[0, 1], [0.5, 1], [0.62, 0.35], [1, 0]]
export const SUN_FALLOFF_PHONE = [[0, 1], [0.55, 1], [0.75, 0.45], [1, 0]]
export const falloffs = (i, f) => (i === SUN ? f?.disc ?? SUN_FALLOFF : FALLOFF)
/** Draw order on the canvas, back to front: the streak, the pool of light, the halo, the glow on the line,
 *  then the sun disc on top (the CSS lists them the other way round, top layer first). */
export const DRAW_ORDER = [3, 1, 4, 0, 2]
/** The halo never rises above this strength: the light is warm, never colored. */
export const HALO_MAX = 0.75
/** Where the still picture puts the horizon line: on a laptop near the bottom, on a phone at half the
 *  screen (the canvas uses the measured line). */
export const HORIZON = 0.93
export const HORIZON_PHONE = 0.5
/** The dawn rises through the saddle of the ridgelines at this x: on a phone in the middle, on a wider
 *  screen in the open gap between the name and the lines beside it. site.css anchors the saddle there. */
export const DAWN_X_PHONE = 0.5
export const DAWN_X = 0.55

const P = (x, y, r, s, a) => ({ x, y, r, s, a })
const F = (sky, mid, low, hy, pools, disc = SUN_FALLOFF, sb = 1) => ({ sky, mid, low, hy, disc, sb, pools })

/** The one soft streak of lit air high in the sky, the same on every screen. */
const streak = () => P(0.3, 0.24, 0.55, 0.16, 0.22)

/** The hero: dawn on the horizon line h. The sun sits .012 above the line, half risen, and the glow on
 *  the line .006 above it, so the light lies on and above the line, not below it.
 *  On a wider screen (review 3) the sky thins to .15 at the line, so the horizon glows and the ridges
 *  stand darker against it, and the sun is carried by a warm halo (.75, r .08) at x, the middle of the
 *  column beside the name (effects.js measures it; site.css computes the same number as --dawn-x).
 *  On a phone the sky stays heavier (1, .82, .7) and the sun sits in the middle of the screen. */
export function heroRow(h = HORIZON, phone = false, x = phone ? DAWN_X_PHONE : DAWN_X) {
  if (phone) {
    // a portrait screen's vmax is its height, so the glow and the pool are drawn smaller there to keep
    // the same size against the width
    return F(1, 0.82, 0.7, h, [P(x, h - 0.006, 0.165, 0.05, 0.6), P(x, h, 0.231, 0.55, 0.42), P(x, h - 0.012, 0.03, 1, 1), streak(), P(x, h - 0.012, 0.12, 1, 0.55)], SUN_FALLOFF_PHONE, 0)
  }
  return F(1, 0.5, 0.15, h, [P(x, h - 0.006, 0.3, 0.05, 0.6), P(x, h, 0.42, 0.55, 0.2), P(x, h - 0.012, 0.03, 1, 1), streak(), P(x, h - 0.012, 0.08, 1, 0.75)])
}

/** The weather per section, in page order: the hero (#top), what he builds (#work), the background
 *  (#background) and contact (#contact). Dawn on the horizon under the hero; below it the sky thins so
 *  the reading sections stay luminous, the light slides right for the work, left for the background, and
 *  is brightest and faintly warm at the close. */
export const SECTIONS = ['top', 'work', 'background', 'contact']
export function rows(h = HORIZON, phone = false, x) {
  const hero = heroRow(h, phone, x)
  return [
    hero,
    F(0.6, 0.45, 0.15, 1, [P(0.82, 0.9, 0.6, 0.2, 1), P(0.78, 0.82, 0.8, 0.6, 0.95), P(0.82, 0.9, 0.03, 1, 0), P(0.3, 0.22, 0.34, 0.8, 0.5), P(0.82, 0.9, 0.12, 1, 0)], hero.disc, 0),
    F(0.55, 0.4, 0.15, 1, [P(0.18, 0.9, 0.6, 0.2, 1), P(0.22, 0.82, 0.8, 0.6, 0.95), P(0.18, 0.9, 0.03, 1, 0), P(0.74, 0.2, 0.34, 0.8, 0.5), P(0.1, 0.92, 0.36, 1, 0.12)], hero.disc, 0),
    F(0.45, 0.3, 0.1, 1, [P(0.5, 0.88, 0.7, 0.25, 1), P(0.5, 0.62, 0.95, 0.7, 1), P(0.5, 0.88, 0.03, 1, 0), P(0.5, 0.3, 0.46, 0.85, 0.7), P(0.5, 0.86, 0.3, 1, 0.3)], hero.disc, 0),
  ]
}
export const ROWS = rows()

/** Drift per pool: x and y amplitudes, then the x and y periods in seconds. The pool of light wanders
 *  and breathes most; the sun and its halo stay in the saddle; the streaks slide sideways like cloud.
 *  The periods share no common factor, so the pattern never visibly repeats. */
export const DRIFT = [
  [0.08, 0.004, 61, 83],
  [0.14, 0.22, 67, 89],
  [0.006, 0.003, 71, 97],
  [0.06, 0.04, 113, 149],
  [0.006, 0.003, 71, 97],
]
/** Every radius breathes over 41 seconds: the pool of light by BLOOM_BREATH, which with its drift moves
 *  its edge 8 to 12 levels in a typical ten seconds (npm test pins the range), the rest by BREATH. */
export const BREATH = 0.06
export const BLOOM_BREATH = 0.5
export const BREATH_PERIOD = 41
/** Under a wider hero the sky itself breathes: its middle by SKY_BREATH and its foot the other way by
 *  LOW_BREATH over SKY_PERIOD seconds (thinning first, so the first settled screen is the clearest), so
 *  the light keeps moving as the review asked (3 to 4 levels in 5 seconds, 9 to 10 in 20) while the air
 *  right above the sun holds still, and the pool of light rises and falls by only WIDE_BLOOM_AY, so it
 *  never lifts into the sky above the sun. A field's `sb` scales both (1 for the wider hero; 0 on a phone
 *  and below the hero, whose drift is as it was). */
export const SKY_BREATH = -0.24
export const LOW_BREATH = 0.1
export const SKY_PERIOD = 43
export const WIDE_BLOOM_AY = 0.1
/** The dawn on load: the pool of light, the sun and its halo rise RISE of the viewport into place and the
 *  pool's strength goes from RAMP_FROM of itself to full, over RAMP seconds on the settle curve. */
export const RAMP = 2.4
export const RISE = 0.03
export const RAMP_FROM = 0.6

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
// exact at both ends (t 0 is a, t 1 is b), so every row is reached exactly
const lerp = (a, b, t) => a * (1 - t) + b * t
const mixPool = (p, q, t) => P(lerp(p.x, q.x, t), lerp(p.y, q.y, t), lerp(p.r, q.r, t), lerp(p.s, q.s, t), lerp(p.a, q.a, t))
const mix = (f, g, t) => F(lerp(f.sky, g.sky, t), lerp(f.mid, g.mid, t), lerp(f.low, g.low, t), lerp(f.hy, g.hy, t), f.pools.map((p, i) => mixPool(p, g.pools[i], t)), f.disc, lerp(f.sb, g.sb, t))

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
export function sectionState(row, h = HORIZON, phone = false, x) {
  const all = rows(h, phone, x)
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
  let d = Math.max(Math.abs(a.sky - b.sky), Math.abs(a.mid - b.mid), Math.abs(a.low - b.low), Math.abs(a.hy - b.hy))
  a.pools.forEach((p, i) => {
    const q = b.pools[i]
    d = Math.max(d, Math.abs(p.x - q.x), Math.abs(p.y - q.y), Math.abs(p.r - q.r), Math.abs(p.s - q.s), Math.abs(p.a - q.a))
  })
  return d
}

/** The dawn and the drift on top of a state at time t (seconds since the light started). At time 0 the
 *  pool of light, the sun and its halo sit RISE lower and the pool is at RAMP_FROM of its strength: the
 *  start picture, which site.css paints while motion is allowed. From RAMP on, only the drift moves it. */
export function drift(state, t) {
  const wave = Math.sin((2 * Math.PI * t) / BREATH_PERIOD)
  const e = settle(t / RAMP)
  const sky = state.sb * Math.sin((2 * Math.PI * t) / SKY_PERIOD)
  return F(
    state.sky,
    clamp(state.mid + SKY_BREATH * sky),
    clamp(state.low + LOW_BREATH * sky),
    state.hy,
    state.pools.map((p, i) => {
      const [ax, ay0, tx, ty] = DRIFT[i]
      const ay = i === BLOOM ? lerp(ay0, WIDE_BLOOM_AY, state.sb) : ay0
      const rise = i === BLOOM || i === SUN || i === HALO ? RISE * (1 - e) : 0
      const a = i === BLOOM ? p.a * (RAMP_FROM + (1 - RAMP_FROM) * e) : p.a
      const breath = 1 + (i === BLOOM ? BLOOM_BREATH : BREATH) * wave
      return P(p.x + ax * Math.sin((2 * Math.PI * t) / tx), p.y + rise + ay * Math.sin((2 * Math.PI * t) / ty), p.r * breath, p.s, clamp(a, 0, i === HALO ? HALO_MAX : 1))
    }),
    state.disc,
    state.sb,
  )
}

/** The whole light for a fractional row at time t. */
export function fieldAt(row, t, h = HORIZON, phone = false, x) {
  return drift(sectionState(row, h, phone, x), t)
}

const RGB = COLORS.map((c) => c.split(',').map(Number))
const SKY_RGB = SKY_COLOR.split(',').map(Number)
const GROUND_RGB = [1, 3, 5].map((i) => parseInt(GROUND.slice(i, i + 2), 16))
/** Where the sky's middle stop sits, as a fraction of the way down to the horizon line. */
export const SKY_MID = 0.6

/** A falloff at t (0 at a pool's center, 1 at its edge): piecewise linear through its stops, as a
 *  gradient interpolates between its color stops. */
export function falloff(t, stops = FALLOFF) {
  if (t >= 1) return 0
  for (let k = 1; k < stops.length; k++) {
    const [o1, m1] = stops[k]
    if (t <= o1) {
      const [o0, m0] = stops[k - 1]
      return m0 + ((m1 - m0) * (t - o0)) / (o1 - o0)
    }
  }
  return 0
}

/** The sky's strength at a fraction y of the viewport: three stops, then flat below the line. */
export function skyAt(f, y) {
  const m = SKY_MID * f.hy
  if (y <= m) return f.sky + (f.mid - f.sky) * clamp(y / m)
  return f.mid + (f.low - f.mid) * clamp((y - m) / (f.hy - m))
}

/** Paints a field into an RGBA buffer of W by H pixels: the picture the CSS draws (pearl, the sky, then
 *  the pools back to front), computed in floating point at each pixel's center and rounded once. A 2D
 *  canvas gradient would be dithered pixel by pixel, and stretched across the screen that dither turns
 *  into faint streaks; these pixels hold the true value, so the stretch is a clean ramp and the grain does
 *  the rest. */
export function paint(f, W, H, out, scale = 1) {
  // `scale` holds the light at its 1440px size on a bigger screen (site.css caps every radius the same way)
  const L = Math.max(W, H) * scale
  const pools = DRAW_ORDER.filter((i) => f.pools[i].a >= 0.002).map((i) => {
    const p = f.pools[i]
    return { cx: p.x * W, cy: p.y * H, k: 1 / (p.r * L), ks: 1 / (p.r * L * p.s), a: p.a, c: RGB[i], stops: falloffs(i, f) }
  })
  let o = 0
  for (let y = 0; y < H; y++) {
    const py = y + 0.5
    const sa = skyAt(f, py / H)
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
        const a = p.a * falloff(t, p.stops)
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
const vmax = (n, cap) => (cap ? `min(${+(n * 100).toFixed(2)}vmax,${+(n * cap).toFixed(1)}px)` : `${+(n * 100).toFixed(2)}vmax`)
/** On a screen wider than this the light keeps the size it has here (the halo stays clear of the copy). */
export const LIGHT_CAP = 1440

/** The CSS background for a field, as site.css writes it: `.field` gets the sky over pearl, and
 *  `.field::before` the pools, top layer first. Tests assert site.css carries exactly these strings for
 *  the hero row (laptop and phone, the end picture and the start picture), so the still picture and the
 *  canvas's first frame are one picture. `dawnX` writes the x of the dawn's four pools as a CSS value
 *  instead (site.css uses var(--dawn-x), the middle of the column beside the name), and `cap` holds every
 *  radius at its size on a screen that wide. */
export const DAWN_POOLS = [HORIZON_GLOW, BLOOM, SUN, HALO]
export function cssPicture(f, dawnX, cap) {
  const sky = `linear-gradient(180deg,rgba(${SKY_COLOR},${num(f.sky)}) 0,rgba(${SKY_COLOR},${num(f.mid)}) ${pct(SKY_MID * f.hy)},rgba(${SKY_COLOR},${num(f.low)}) ${pct(f.hy)}),var(--pearl)`
  const pools = [...DRAW_ORDER]
    .reverse()
    .filter((i) => f.pools[i].a >= 0.002)
    .map((i) => {
      const p = f.pools[i]
      const stops = falloffs(i, f).map(([o, m]) => `rgba(${COLORS[i]},${num(p.a * m)}) ${o === 0 ? '0' : pct(o)}`).join(',')
      const x = dawnX && DAWN_POOLS.includes(i) ? dawnX : pct(p.x)
      return `radial-gradient(${vmax(p.r, cap)} ${vmax(p.r * p.s, cap)} at ${x} ${pct(p.y)},${stops})`
    })
    .join(',\n  ')
  return { sky, pools }
}
