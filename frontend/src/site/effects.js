/*
  The page's live behaviour, started once after hydration. Everything here is an enhancement: the
  prerendered page is complete, visible and still without it. Values go through a canvas and class
  names; there are no style attributes. Nothing reads the pointer and nothing takes over the native
  scroll.

  - the nav gets its pearl backing after 24px of scroll
  - heading blocks that start below the first screen fade in once (never what is already on screen; a
    block that takes keyboard focus or is scrolled past shows at once)
  - the light: a 128 pixel canvas that drifts the CSS picture and follows the section in view. It draws
    15 times a second only while it is catching up with a scroll, then once every 700ms, and not at all
    while the tab is hidden.

  Under reduced motion only the nav backing runs; the light is the still CSS picture.
*/
import { DAWN_X, DAWN_X_PHONE, HORIZON, LIGHT_CAP, RAMP, SECTIONS, distance, drift, easeToward, paint, rowAt, sectionState } from '../lib/field.js'

const DRAW_MS = 66 // at most 15 draws a second while the light follows a scroll
const IDLE_MS = 700 // once it has caught up, the slow drift is drawn this often
const SETTLED = 0.0005 // the largest pool difference that counts as caught up
const LONG_SIDE = 128

export function startEffects() {
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const stops = []
  const nav = document.getElementById('nav')

  // Settle in once.
  const pending = new Set()
  let io = null
  const settle = (el, i) => {
    io?.unobserve(el)
    pending.delete(el)
    const d = i > 0 ? `d${i}` : ''
    if (d) el.classList.add(d)
    el.classList.add('run')
    el.classList.remove('pre')
    const done = (e) => {
      if (e.target !== el || e.propertyName !== 'opacity') return
      el.removeEventListener('transitionend', done)
      el.classList.remove('run')
      if (d) el.classList.remove(d)
    }
    el.addEventListener('transitionend', done)
  }
  /** Shows a hidden block at once, with no transition (a jump past it, or keyboard focus inside it). */
  const reveal = (el) => {
    io?.unobserve(el)
    pending.delete(el)
    el.classList.add('now')
    el.classList.remove('pre')
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('now')))
  }
  if (!rm && 'IntersectionObserver' in window) {
    io = new IntersectionObserver(
      (entries) => {
        entries
          .filter((en) => en.isIntersecting)
          .map((en) => en.target)
          .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
          .forEach((el, i) => settle(el, Math.min(i, 5)))
      },
      { rootMargin: '0px 0px -4% 0px' },
    )
    for (const el of document.querySelectorAll('.rv')) {
      if (el.getBoundingClientRect().top > innerHeight) {
        el.classList.add('pre')
        pending.add(el)
        io.observe(el)
      }
    }
    // Keyboard focus never lands on something still transparent.
    const onFocus = (e) => {
      const el = e.target?.closest?.('.rv.pre')
      if (el) reveal(el)
    }
    document.addEventListener('focusin', onFocus)
    stops.push(() => {
      io?.disconnect()
      document.removeEventListener('focusin', onFocus)
    })
  }

  let ticking = false
  function frame() {
    ticking = false
    // Read everything first, then write, so a scroll frame never forces layout twice.
    const solid = scrollY > 24
    const past = pending.size ? [...pending].filter((el) => el.getBoundingClientRect().bottom < 0) : []
    nav?.classList.toggle('solid', solid)
    past.forEach(reveal)
  }
  const onScroll = () => {
    if (!ticking) {
      ticking = true
      requestAnimationFrame(frame)
    }
  }
  frame()
  addEventListener('scroll', onScroll, { passive: true })
  stops.push(() => removeEventListener('scroll', onScroll))

  const saveData = navigator.connection?.saveData === true
  if (!rm && !saveData) stops.push(startLight())

  return () => stops.forEach((s) => s())
}

/** The moving light. The canvas backing store is 128 pixels on its long side and the browser stretches
 *  it to the screen, which is what makes it soft. Frame one equals the CSS picture under it. */
function startLight() {
  const field = document.querySelector('.field')
  const canvas = field?.querySelector('.field-c')
  const ctx = canvas?.getContext('2d', { alpha: false })
  if (!field || !canvas || !ctx) return () => {}

  const sections = SECTIONS.map((id) => document.getElementById(id)).filter(Boolean)
  const line = document.querySelector('.hero .hz')
  // the phone layout (under 760px): the line at half the screen, the sun in the middle
  const phoneQ = matchMedia('(max-width: 759.98px)')
  // from 1000px the sun rises in the column beside the name: its middle, measured (site.css computes the
  // same point as --dawn-x for the ridgelines' saddle and the still picture)
  const wideQ = matchMedia('(min-width: 1000px)')
  const side = document.querySelector('.hside')
  let anchors = [0]
  // the hero's horizon line, as a fraction of the viewport at the top of the page: the dawn sits on it
  let hy = HORIZON
  let phone = phoneQ.matches
  let sunX = phone ? DAWN_X_PHONE : DAWN_X
  function measure() {
    const y = scrollY
    const vh = innerHeight
    const max = document.documentElement.scrollHeight - vh / 2
    anchors = sections.map((s) => {
      const r = s.getBoundingClientRect()
      return r.top + y + r.height / 2
    })
    if (anchors.length) {
      anchors[0] = Math.max(anchors[0], vh / 2)
      anchors[anchors.length - 1] = Math.min(anchors.at(-1), max)
      for (let i = 1; i < anchors.length; i++) anchors[i] = Math.max(anchors[i], anchors[i - 1])
    }
    if (line) hy = Math.min(1, Math.max(0.3, (line.getBoundingClientRect().top + y) / vh))
    phone = phoneQ.matches
    if (phone) sunX = DAWN_X_PHONE
    else if (wideQ.matches && side) {
      const r = side.getBoundingClientRect()
      sunX = (r.left + r.width / 2) / document.documentElement.clientWidth
    } else sunX = DAWN_X
  }

  let W = 0
  let H = 0
  /** Sizes the backing store to the screen's own proportions (so the pools stay the shape they are in
   *  the CSS); true when it changed, which clears the canvas, so the caller redraws at once. */
  function size() {
    const r = field.getBoundingClientRect()
    const long = Math.max(r.width, r.height) || 1
    const short = Math.max(8, Math.round((LONG_SIDE * Math.min(r.width, r.height)) / long))
    ;[W, H] = r.width >= r.height ? [LONG_SIDE, short] : [short, LONG_SIDE]
    if (canvas.width === W && canvas.height === H) return false
    canvas.width = W
    canvas.height = H
    return true
  }

  let img = null
  /** One frame: the field's pixels, computed by src/lib/field.js paint() and put on the canvas. */
  function draw(f) {
    if (!img || img.width !== W || img.height !== H) img = ctx.createImageData(W, H)
    paint(f, W, H, img.data, Math.min(1, LIGHT_CAP / Math.max(innerWidth, innerHeight)))
    ctx.putImageData(img, 0, 0)
  }

  const row = () => (sections.length > 1 ? rowAt(scrollY + innerHeight / 2, anchors) : 0)
  measure()
  size()
  const target = () => sectionState(row(), hy, phone, sunX)
  let state = target()
  let t = 0
  let last = 0
  let timer = 0
  let idle = false
  let shown = false

  const schedule = (ms) => {
    clearTimeout(timer)
    idle = ms === IDLE_MS
    timer = setTimeout(tick, ms)
  }
  function tick() {
    timer = 0
    if (document.hidden) return
    const now = performance.now()
    t += last ? Math.min(now - last, 1200) / 1000 : 0
    last = now
    const goal = target()
    state = easeToward(state, goal)
    draw(drift(state, t))
    if (!shown) {
      shown = true
      canvas.classList.add('on')
    }
    // the dawn's first seconds move on their own, so they are drawn at the full rate
    schedule(distance(state, goal) > SETTLED || t < RAMP ? DRAW_MS : IDLE_MS)
  }
  /** A scroll cuts an idle wait short, so the light follows at 15 draws a second until it catches up. */
  const onScroll = () => {
    if (!document.hidden && (idle || !timer)) schedule(DRAW_MS)
  }
  /** Hidden: nothing runs. Visible again: carry on from where the drift was, without a jump. */
  const onVisible = () => {
    clearTimeout(timer)
    timer = 0
    last = 0
    if (!document.hidden) schedule(DRAW_MS)
  }
  const onResize = () => {
    measure()
    if (size() && shown) draw(drift(state, t))
  }
  const ro = 'ResizeObserver' in window ? new ResizeObserver(() => measure()) : null
  ro?.observe(document.body)
  document.addEventListener('visibilitychange', onVisible)
  addEventListener('scroll', onScroll, { passive: true })
  addEventListener('resize', onResize)
  void document.fonts?.ready.then(measure)
  onVisible()

  return () => {
    clearTimeout(timer)
    ro?.disconnect()
    document.removeEventListener('visibilitychange', onVisible)
    removeEventListener('scroll', onScroll)
    removeEventListener('resize', onResize)
  }
}
