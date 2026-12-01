#!/usr/bin/env node
/*
  QA run for v6 "Still Air". Headless Chrome over CDP against the prerendered build, served the way
  Vercel serves it (scripts/serve-dist.mjs applies vercel.json, so the CSP and Trusted Types are on).

    npm run qa                  everything: build, budget, check-dist, static scans, pages, reduced
                                motion, the 404, the font held back, the light, keyboard, axe, Lighthouse
    npm run qa -- --fast        skip Lighthouse
    npm run qa -- --no-build    reuse the current dist
    npm run qa -- --lh-runs 1   fewer Lighthouse runs (default 3, median reported)
    npm run qa -- --out <dir>   where qa-report.md, qa-report.json and shots/ go (default .build/qa)

  Ports: the static server on SERVE_PORT (default 4850), Chrome's debugging port on CDP_PORT (default
  4851). Chrome runs headless with its own profile under the scratch dir and is killed and deleted at
  the end.

  Groups (the Still Air quality bar, adapted to the person): every width from 320 to 1920 (no sideways
  scroll, the name on two lines, the horizon on the first screen, every settle landing, the nav backing,
  layout shift, page height, no console error, CSP report, failed or third-party request); the audit at
  390 and 1440 (text at least 13px, tap targets at least 44px, AA contrast on the real background);
  LCP is the name; reduced motion (nothing under opacity 1, the canvas never shown, no animation); the
  404; layout shift with the font 3s late; the light (it arrives, it drifts, it draws at most twice a
  second once settled, it follows a scroll and settles again); the copy button; the keyboard walk;
  axe; Lighthouse mobile and desktop.

  The mailto guard: QA never follows a mailto: link (macOS would open Mail). Every click on one is
  cancelled before the page sees it, and each tab asserts that no mailto navigation was requested.
*/
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { serveDist } from '../serve-dist.mjs'
import { launchChrome } from '../lib/chrome.mjs'
import { connect } from '../lib/cdp.mjs'
import { measure } from '../budget.mjs'
import { checkDist } from '../check-dist.mjs'
import { staticScan } from './static.mjs'
import { runLighthouse, TARGETS } from './lighthouse.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const argv = process.argv.slice(2)
const flag = (n) => argv.includes(n)
const opt = (n, d) => {
  const i = argv.indexOf(n)
  return i >= 0 ? argv[i + 1] : d
}
const FAST = flag('--fast')
const LH_RUNS = Number(opt('--lh-runs', 3))
const OUT = path.resolve(opt('--out', process.env.QA_OUT || path.join(ROOT, '.build/qa')))
const SHOTS = path.join(OUT, 'shots')
process.env.CDP_PORT ||= '4851'
const SERVE_PORT = Number(process.env.SERVE_PORT || 4850)
const PAGE_HEIGHT_MAX = 4700
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (...a) => console.log('qa:', ...a)
mkdirSync(SHOTS, { recursive: true })

const R = { startedAt: new Date().toISOString(), options: { FAST, LH_RUNS }, checks: [], measurements: {}, shots: [] }
const check = (area, id, ok, detail = '', status) => {
  const s = status || (ok ? 'pass' : 'fail')
  R.checks.push({ area, id, status: s, detail })
  console.log(`  ${{ pass: 'ok  ', fail: 'FAIL', warn: 'warn' }[s]} ${area}/${id}${detail ? ': ' + detail : ''}`)
}

// ---------- 1. build ----------
if (!flag('--no-build')) {
  log('build')
  const b = spawnSync(process.execPath, ['scripts/build.mjs'], { cwd: ROOT, stdio: 'inherit', env: process.env })
  check('build', 'npm run build', b.status === 0, b.status === 0 ? 'check-content, tests, vite, prerender, budget, check-dist' : `exit ${b.status}`)
  if (b.status !== 0) finish(1)
} else check('build', 'npm run build', existsSync(path.join(ROOT, 'dist/index.html')), 'skipped (--no-build), using dist')

// ---------- 2. budget, dist rules, static scans ----------
log('budget, dist rules, static scans')
try {
  const b = await measure()
  R.budget = b
  check('budget', 'budgets', !b.fails.length, b.fails.join('; ') || b.rows.map((r) => `${r.name} ${(r.gz / 1024).toFixed(1)} KB`).join(', '))
} catch (e) {
  check('budget', 'budgets', false, e.message)
}
{
  const d = checkDist()
  check('dist', 'Still Air rules on dist', !d.fails.length, d.fails.join('; ') || d.notes.join('; '))
}
for (const s of await staticScan(ROOT)) check('static', s.id, s.status === 'pass', s.detail, s.status)

// ---------- 3. serve, launch ----------
const { server, url } = await serveDist({ port: SERVE_PORT })
log(`serving dist at ${url}`)
const chrome = await launchChrome({ tag: 'qa' })
log(`chrome ${chrome.version.Browser} on :${chrome.port}`)
const cdp = await connect(chrome.wsUrl)

// Runs before any page script: CSP reports, layout shifts, LCP, FCP, canvas draws, and the mailto guard.
const PROBE = `(() => {
  window.__qa = { csp: [], ls: [], lcp: [], fcp: null, draws: 0, mailto: 0 };
  document.addEventListener('securitypolicyviolation', (e) => window.__qa.csp.push({ directive: e.violatedDirective, blocked: e.blockedURI }));
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__qa.ls.push({ value: e.value, recent: e.hadRecentInput }); }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) { const el = e.element; window.__qa.lcp.push({ at: Math.round(e.startTime), tag: el ? el.tagName.toLowerCase() : null, inH1: !!(el && el.closest && el.closest('h1')) }); } }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__qa.fcp = Math.round(e.startTime); }).observe({ type: 'paint', buffered: true });
  } catch {}
  const put = CanvasRenderingContext2D.prototype.putImageData;
  CanvasRenderingContext2D.prototype.putImageData = function (...a) {
    if (this.canvas.classList.contains('field-c')) window.__qa.draws++;
    return put.apply(this, a);
  };
  for (const type of ['click', 'auxclick']) document.addEventListener(type, (e) => {
    const a = e.target && e.target.closest && e.target.closest('a[href^="mailto:"]');
    if (a) { e.preventDefault(); e.stopImmediatePropagation(); window.__qa.mailto++; }
  }, true);
})();`

async function open({ width, height, dpr = 1, mobile = false, reduced = false }) {
  const page = await cdp.newPage({ width, height, dpr, mobile })
  page.mailtoNav = []
  page.on('Page.frameRequestedNavigation', (p) => /^mailto:/i.test(p.url || '') && page.mailtoNav.push(p.url))
  await page.media([{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }])
  await page.addInitScript(PROBE)
  return page
}
async function close(page, area) {
  check(area, `no mailto navigation (${page.viewport.width})`, page.mailtoNav.length === 0, page.mailtoNav.join(', '))
  await page.close()
}
async function shot(page, name) {
  const f = path.join(SHOTS, name)
  await page.screenshot(f)
  R.shots.push(name)
}

const STATE = `(() => {
  const h1 = document.querySelector('h1');
  const lh = parseFloat(getComputedStyle(h1).lineHeight);
  const notes = document.querySelector('.hero .notes');
  return {
    height: document.documentElement.scrollHeight,
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
    h1s: document.querySelectorAll('h1').length,
    h1Lines: Math.round(h1.getBoundingClientRect().height / lh),
    h1Font: getComputedStyle(h1).fontFamily,
    albert: document.fonts.check('300 40px "Albert Sans"'),
    navSolid: document.getElementById('nav').classList.contains('solid'),
    pre: document.querySelectorAll('.rv.pre').length,
    canvas: getComputedStyle(document.querySelector('.field-c')).opacity,
    notesBottom: notes ? Math.round(notes.getBoundingClientRect().bottom + scrollY) : null,
    vh: innerHeight,
    heroAnims: [...document.querySelectorAll('.h1 .l, .hside .sub, .hside .hlinks, .hero .notes')].reduce((n, el) => n + el.getAnimations().length, 0),
    qa: window.__qa,
  };
})()`

/** Text under 13px, tap targets under 44px, and text under AA, each against its nearest opaque background
 *  or the darkest place the light can reach (--sky, #D2DBE6). Links inside a sentence are exempt from the 44px
 *  rule (WCAG 2.5.8 inline exception). */
const AUDIT = `(() => {
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const rgba = (s) => (s.match(/[\\d.]+/g) || []).map(Number);
  const over = (fg, bg) => { const a = fg[3] ?? 1; return [0, 1, 2].map((i) => fg[i] * a + bg[i] * (1 - a)); };
  const FIELD = [210, 219, 230], PEARL = [244, 246, 249];
  const small = [], taps = [], low = [];
  let lowest = 99;
  const visible = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !el.closest('[aria-hidden="true"], .sr, .skip'); };
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el)) continue;
    const cs = getComputedStyle(el);
    const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (text) {
      const size = parseFloat(cs.fontSize);
      if (size < 13) small.push(el.tagName + ' ' + size + 'px ' + el.textContent.trim().slice(0, 30));
      let bg = null;
      for (let p = el; p && p !== document.documentElement; p = p.parentElement) {
        const c = rgba(getComputedStyle(p).backgroundColor);
        if (c.length >= 3 && (c[3] ?? 1) >= 0.5) { bg = over(c, PEARL); break; }
      }
      const base = bg ?? FIELD;
      const r = ratio(over(rgba(cs.color), base), base);
      lowest = Math.min(lowest, r);
      const large = size >= 24 || (size >= 18.66 && +cs.fontWeight >= 700);
      if (r < (large ? 3 : 4.5)) low.push(el.textContent.trim().slice(0, 30) + ' ' + r.toFixed(2));
    }
    if (el.matches('a, button, summary, input, textarea') && !(el.matches('a') && el.closest('p'))) {
      const r = el.getBoundingClientRect();
      if (r.height < 43.5) taps.push(el.tagName + ' ' + Math.round(r.height) + 'px ' + (el.textContent.trim() || '').slice(0, 24));
    }
  }
  return { small, taps, low, lowest: +lowest.toFixed(2) };
})()`

async function scrollThrough(page, step) {
  await page.eval(`(async () => {
    const h = () => document.documentElement.scrollHeight;
    for (let y = 0; y < h(); y += ${step}) { window.scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 120)); }
    window.scrollTo({ top: h(), behavior: 'instant' });
    await new Promise((r) => setTimeout(r, 900));
  })()`)
}

let exit = 0
try {
  // ---------- 4. raw responses ----------
  log('raw responses')
  {
    const { HERO } = await import(pathToFileURL(path.join(ROOT, 'src/content/identity.js')))
    const home = await fetch(`${url}/`)
    const html = await home.text()
    const h1 = ((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
    check('http', 'the name before any script', home.status === 200 && h1 === HERO.name.text, `${home.status}, h1 "${h1}"`)
    const csp = home.headers.get('content-security-policy') || ''
    const want = JSON.parse(readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')).headers.find((h) => h.source === '/(.*)').headers.find((h) => h.key === 'Content-Security-Policy').value
    check('http', 'the CSP from vercel.json is served', csp === want, csp.slice(0, 90))
    const nf = await fetch(`${url}/nothing-here`)
    check('http', 'an unknown path answers 404', nf.status === 404, String(nf.status))
    for (const p of ['/robots.txt', '/sitemap.xml', '/og.jpg', '/favicon.svg', '/apple-touch-icon.png', '/img/grain.png']) {
      const r = await fetch(`${url}${p}`)
      check('http', p, r.status === 200, String(r.status))
    }
  }

  // ---------- 5. every width ----------
  log('pages')
  const WIDTHS = [
    { name: 'm320', width: 320, height: 568, dpr: 2, mobile: true },
    { name: 'm390', width: 390, height: 844, dpr: 2, mobile: true, audit: true, horizon: true },
    { name: 't768', width: 768, height: 1024, dpr: 2, mobile: true },
    { name: 'd1280', width: 1280, height: 800, horizon: true },
    { name: 'd1440', width: 1440, height: 900, audit: true, horizon: true, lcp: true },
    { name: 'd1920', width: 1920, height: 1080 },
  ]
  for (const v of WIDTHS) {
    const page = await open(v)
    await page.goto(`${url}/`, { settle: 0 })
    await sleep(4200)
    await shot(page, `${v.name}-first.png`)
    const first = await page.eval(STATE)
    if (v.horizon) check('page', `${v.name}: the horizon and its notes on the first screen`, first.notesBottom <= first.vh, `${first.notesBottom} of ${first.vh}`)
    check('page', `${v.name}: the name on two lines`, first.h1Lines === 2, `${first.h1Lines} lines`)
    {
      const st = await page.eval(`(() => {
        const probe = (el) => { const s = document.createElement('span'); s.style.display = 'inline-block'; s.style.width = '0'; s.style.height = '0'; el.append(s); const y = s.getBoundingClientRect().bottom; s.remove(); return y }
        const h1 = document.querySelector('.h1')
        // the top of the capitals: the A's height in the H1's own face, measured on a canvas
        const c = document.createElement('canvas').getContext('2d')
        c.font = getComputedStyle(h1).fontWeight + ' ' + getComputedStyle(h1).fontSize + ' "Albert Sans"'
        const cap = c.measureText('E').actualBoundingBoxAscent
        const links = [...document.querySelectorAll('.hlinks a')].map((a) => { a.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = a.getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * 0.8); return !!(el && a.contains(el)) })
        scrollTo({ top: 0, behavior: 'instant' })
        return { line: document.querySelector('.hero .hz').getBoundingClientRect().top, base1: probe(h1.querySelector('.l1')), base2: probe(h1.querySelector('.l2')), cap, ridges: [...document.querySelectorAll('.ridge')].map((r) => r.getBoundingClientRect().bottom), links }
      })()`)
      const ridgesOk = st.ridges.every((b) => Math.abs(b - st.line) <= 1)
      if (v.width < 760) {
        const capTop = st.base1 - st.cap
        check('page', `${v.name}: the line at half the screen, the name hanging 20px under it, the ridgelines on it`, Math.abs(st.line / v.height - 0.5) <= 0.02 && Math.abs(capTop - st.line - 20) <= 3 && ridgesOk, `line ${st.line.toFixed(1)} of ${v.height}, capitals ${(capTop - st.line).toFixed(1)}px under it, ridges ${st.ridges.map((b) => b.toFixed(1)).join(' ')}`)
      } else {
        check('page', `${v.name}: Escobar stands on the horizon line, the ridgelines rise from it`, Math.abs(st.base2 - st.line) <= 2 && ridgesOk, `baseline ${st.base2.toFixed(1)}, line ${st.line.toFixed(1)}, ridges ${st.ridges.map((b) => b.toFixed(1)).join(' ')}`)
      }
      check('page', `${v.name}: both hero links take the pointer over their whole box`, st.links.every(Boolean), JSON.stringify(st.links))
    }
    check('page', `${v.name}: the light arrived (canvas shown)`, first.canvas === '1', `opacity ${first.canvas}`)
    for (const id of ['work', 'background', 'contact']) {
      await page.eval(`document.getElementById('${id}').scrollIntoView({ behavior: 'instant' }); window.scrollBy(0, -${v.width < 1000 ? 60 : 72})`)
      await sleep(1600)
      await shot(page, `${v.name}-${id}.png`)
    }
    await page.eval('window.scrollTo({ top: 0, behavior: "instant" })')
    await sleep(400)
    await scrollThrough(page, Math.round(v.height * 0.4))
    const s = await page.eval(STATE)
    const errors = page.console.filter((c) => c.type !== 'warning')
    check('page', `${v.name}: no console errors`, errors.length === 0, errors.slice(0, 3).map((e) => e.text).join(' | '))
    check('page', `${v.name}: no CSP reports`, s.qa.csp.length === 0, JSON.stringify(s.qa.csp.slice(0, 2)))
    const failed = page.requests.filter((r) => r.failed && !r.canceled)
    const third = page.requests.filter((r) => r.url && !r.url.startsWith(url) && !/^data:/.test(r.url))
    check('page', `${v.name}: no failed or third-party requests`, !failed.length && !third.length, [...failed, ...third].map((r) => r.url).slice(0, 3).join(', '))
    check('page', `${v.name}: one h1, in Albert Sans, loaded`, s.h1s === 1 && /^"?Albert Sans/.test(s.h1Font) && s.albert, `${s.h1s}, ${s.h1Font.slice(0, 40)}, ${s.albert}`)
    check('page', `${v.name}: no sideways scroll`, s.scrollW <= s.clientW, `${s.scrollW} vs ${s.clientW}`)
    check('page', `${v.name}: every settle landed`, s.pre === 0, `${s.pre} still hidden`)
    check('page', `${v.name}: the nav has its backing below the top`, s.navSolid)
    const cls = s.qa.ls.filter((x) => !x.recent).reduce((n, x) => n + x.value, 0)
    check('page', `${v.name}: layout shift at most 0.02`, cls <= 0.02, cls.toFixed(4))
    check('page', `${v.name}: page at most ${PAGE_HEIGHT_MAX}px`, s.height <= PAGE_HEIGHT_MAX, `${s.height}px`)
    R.measurements[`height${v.name}`] = s.height
    if (v.lcp) {
      const lcp = s.qa.lcp.at(-1)
      R.measurements.lcp = lcp
      R.measurements.fcp = s.qa.fcp
      check('page', `${v.name}: the LCP element is the name, within 200ms of first paint`, !!lcp?.inH1 && lcp.at - s.qa.fcp <= 200, `${JSON.stringify(lcp)}, FCP ${s.qa.fcp}ms`)
    }
    if (v.audit) {
      await page.eval('window.scrollTo({ top: 0, behavior: "instant" })')
      await sleep(600)
      const a = await page.eval(AUDIT)
      R.measurements[`lowestContrast${v.name}`] = a.lowest
      check('audit', `${v.name}: no text under 13px`, !a.small.length, a.small.slice(0, 3).join(' | '))
      check('audit', `${v.name}: tap targets at least 44px`, !a.taps.length, a.taps.slice(0, 4).join(' | '))
      check('audit', `${v.name}: AA contrast on the real ground`, !a.low.length, a.low.slice(0, 4).join(' | ') || `lowest ${a.lowest}:1`)
    }
    await close(page, 'page')
  }

  // ---------- 5b. contrast on the real pixels ----------
  // Every text run measured against the pixels under it: the text is made transparent (CSP bypassed for
  // this tab only), the screen is captured, and the text color is compared with the darkest and the
  // lightest pixel inside each line box. Grain, the live light and the nav backing are all in the pixels.
  log('contrast on the real pixels')
  try {
    const { default: sharp } = await import('../../tools/sharp.mjs')
    const lum = (c) => {
      const [r, g, b] = c.map((v) => {
        v /= 255
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const ratio = (a, b) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
      return (x + 0.05) / (y + 0.05)
    }
    const RUNS = `(() => {
      const out = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement;
        if (!n.textContent.trim() || el.closest('[aria-hidden="true"], .sr, .skip')) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
        const range = document.createRange(); range.selectNodeContents(n);
        for (const r of range.getClientRects()) {
          if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
          const nav = document.getElementById('nav').getBoundingClientRect();
          if (!el.closest('#nav') && r.top < nav.bottom) continue;
          out.push({ text: n.textContent.trim().slice(0, 28), color: cs.color.match(/[\\d.]+/g).slice(0, 3).map(Number), size: parseFloat(cs.fontSize), weight: +cs.fontWeight, x: r.left, y: r.top, w: r.width, h: r.height });
        }
      }
      return out;
    })()`
    const HIDE = `(() => { const s = document.createElement('style'); s.id = 'qa-hide'; s.textContent = '*{color:transparent!important;text-decoration-color:transparent!important;caret-color:transparent!important}'; document.head.append(s); })()`
    for (const v of [{ name: 'm390', width: 390, height: 844, dpr: 2, mobile: true }, { name: 'd1440', width: 1440, height: 900 }, { name: 'd1280', width: 1280, height: 800, dawnOnly: true }, { name: 'd1920', width: 1920, height: 1080, dawnOnly: true }]) {
      const page = await open(v)
      await page.send('Page.setBypassCSP', { enabled: true })
      await page.goto(`${url}/`, { settle: 0 })
      await sleep(4200)
      const fails = []
      let lowest = { r: 99 }
      let runs = 0
      {
        await page.eval(HIDE)
        await page.eval(`(() => { const s = document.createElement('style'); s.id = 'qa-hide-line'; s.textContent = '.hz{visibility:hidden}'; document.head.append(s) })()`)
        await sleep(60)
        const file = path.join(OUT, `.dawn-${v.name}.png`)
        await page.screenshot(file)
        await page.eval(`document.getElementById('qa-hide').remove(); document.getElementById('qa-hide-line').remove()`)
        const { data } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true })
        const L = []
        for (let i = 0; i < data.length; i += 3) L.push(Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]))
        L.sort((x, y) => x - y)
        const q = (p) => L[Math.floor((L.length - 1) * p)]
        const hist = { min: L[0], p1: q(0.01), p50: q(0.5), p99: q(0.99), max: L.at(-1) }
        R.measurements[`dawnHistogram${v.name}`] = hist
        // the light is concentrated in the sun now, so the spread of the bulk is narrower than the range
        check('dawn', `${v.name}: the first screen's background spans 40 levels or more (p1 to p99 at least 20)`, hist.max - hist.min >= 40 && hist.p99 - hist.p1 >= 20, JSON.stringify(hist))
        // where the sun is: the middle of a phone; from 1000px the middle of the column beside the name (the
        // canvas measures the same point); between them 55%. Each pixel read is the mean of a 3 by 3 block, so
        // the grain does not decide it.
        const d = v.dpr || 1
        const geo = await page.eval(`(() => {
          const side = document.querySelector('.hside').getBoundingClientRect()
          const w = document.documentElement.clientWidth
          const x = innerWidth < 760 ? w * 0.5 : innerWidth < 1000 ? w * 0.55 : side.left + side.width / 2
          let text = 0
          const walk = document.createTreeWalker(document.querySelector('.hside'), NodeFilter.SHOW_TEXT)
          for (let n; (n = walk.nextNode()); ) { const range = document.createRange(); range.selectNodeContents(n); for (const r of range.getClientRects()) if (r.height > 2) text = Math.max(text, r.bottom) }
          const peaks = []
          // the ridgelines' top edge every 4px, so the rows below read the sky alone
          const top = new Array(Math.ceil(w / 4) + 1).fill(1e9)
          for (const cls of ['ridge-near', 'ridge-far']) {
            const path = document.querySelector('.' + cls + ' path')
            const m = path.getScreenCTM()
            const len = path.getTotalLength()
            const pts = []
            for (let k = 0; k <= 4000; k++) { const p = path.getPointAtLength((len * k) / 4000); pts.push({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f }) }
            for (const p of pts) { const i = Math.round(p.x / 4); if (i >= 0 && i < top.length) top[i] = Math.min(top[i], p.y) }
            const line = document.querySelector('.hero .hz').getBoundingClientRect().top
            const found = []
            for (let k = 8; k < pts.length - 8; k++) {
              const p = pts[k]
              if (p.x < 24 || p.x > w - 24 || p.y > line - 12) continue
              if (pts.slice(k - 8, k + 9).every((q) => q.y >= p.y)) found.push(p)
            }
            found.sort((a, b) => a.y - b.y)
            for (const p of found.slice(0, 3)) peaks.push({ ridge: cls.slice(6), x: p.x, y: p.y })
          }
          return { line: document.querySelector('.hero .hz').getBoundingClientRect().top, x, w, h: innerHeight, text, peaks, top }
        })()`)
        const W = geo.w * d
        const at = (x, y, j = 0, i = 0) => ((Math.round(y * d) + j) * W + Math.round(x * d) + i) * 3
        const px = (x, y) => { let s = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = at(x, y, j, i); s += 0.2126 * data[k] + 0.7152 * data[k + 1] + 0.0722 * data[k + 2]; n++ } return s / n }
        const warmth = (x, y) => { let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = at(x, y, j, i); s += data[k] - data[k + 2] } return s / 9 }
        const sy = geo.line - 0.012 * geo.h
        const around = (r, a0, a1, f) => { let m = -1e9; for (let a = a0; a <= a1; a += 5) m = Math.max(m, f(geo.x + r * Math.cos((a * Math.PI) / 180), sy - r * Math.sin((a * Math.PI) / 180))); return m }
        let disc = 0
        for (let j = -12; j <= 12; j += 3) for (let i = -12; i <= 12; i += 3) disc = Math.max(disc, px(geo.x + i, sy + j))
        if (v.width < 760) {
          // the phone's sun (unchanged since review 2): the air 60px away 236 at most, the ends of the
          // horizon 228 at most
          const ring = around(60, 20, 160, px)
          const ends = [px(6, geo.line - 4), px(geo.w - 7, geo.line - 4)]
          const sun = { disc: +disc.toFixed(1), ring60: +ring.toFixed(1), ends: ends.map((e) => +e.toFixed(1)) }
          R.measurements[`dawnSun${v.name}`] = sun
          check('dawn', `${v.name}: a sun you can see (disc 250 or more, the air 60px away 236 at most, the ends of the horizon 228 at most)`, disc >= 250 && ring <= 236 && ends.every((e) => e <= 228), JSON.stringify(sun))
        } else {
          // review 3: a warm sun in open sky over a glowing horizon, the ridges darker than the sky behind them
          let warm = -99
          for (let r = 15; r <= 45; r += 5) warm = Math.max(warm, around(r, 20, 160, warmth))
          const air = around(120, 45, 135, px)
          const haloTop = sy - 0.08 * Math.min(Math.max(geo.w, geo.h), 1440)
          const clear = haloTop - geo.text
          const rows = []
          for (let k = 0; k < 10; k++) {
            const y = ((k + 0.5) * geo.line) / 10
            let s = 0, n = 0
            for (let x = 4; x < geo.w - 4; x += 8) if (y < geo.top[Math.round(x / 4)] - 4) { s += px(x, y); n++ }
            rows.push(+(s / n).toFixed(1))
          }
          const peaks = geo.peaks.map((p) => ({ ridge: p.ridge, x: Math.round(p.x), ridgeLum: +px(p.x, p.y + 4).toFixed(1), skyLum: +px(p.x, p.y - 8).toFixed(1) })).map((p) => ({ ...p, below: +(p.skyLum - p.ridgeLum).toFixed(1) }))
          const sun = { x: Math.round(geo.x), disc: +disc.toFixed(1), warmRB: +warm.toFixed(1), air120: +air.toFixed(1), haloClear: Math.round(clear), rows, peaks }
          R.measurements[`dawnSun${v.name}`] = sun
          check('dawn', `${v.name}: a warm white sun (disc 250 or more, red at least 10 over blue in the ring, the air 120px above 242 at most)`, disc >= 250 && warm >= 10 && air <= 242, JSON.stringify({ disc: sun.disc, warmRB: sun.warmRB, air120: sun.air120 }))
          check('dawn', `${v.name}: the sun's halo stays 24px or more clear of the copy beside the name`, clear >= 24, `${Math.round(clear)}px`)
          check('dawn', `${v.name}: the sky (above the ridgelines) climbs from about 216 at the top to about 240 at the line`, rows[0] <= 222 && rows[9] >= 236 && rows.every((r, k) => k === 0 || r >= rows[k - 1] - 1.5), rows.join(' '))
          // review 3 measures this at 1440; at the other widths the far peak sits a level higher in the sky
          const floor = v.width === 1440 ? 15 : 14.5
          check('dawn', `${v.name}: the ridgelines' peaks stand ${floor} levels or more below what is right above them`, peaks.length > 1 && peaks.every((p) => p.below >= floor), JSON.stringify(peaks))
        }
      }
      if (v.dawnOnly) {
        await close(page, 'pixels')
        continue
      }
      for (const at of ['top', 'work', 'background', 'contact', 'end']) {
        if (at === 'end') await page.eval('window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })')
        else if (at !== 'top') await page.eval(`document.getElementById('${at}').scrollIntoView({ behavior: 'instant' }); window.scrollBy(0, -${v.width < 1000 ? 60 : 72})`)
        await sleep(at === 'top' ? 0 : 1800)
        const list = await page.eval(RUNS)
        await page.eval(HIDE)
        await sleep(60)
        const file = path.join(OUT, `.pixels-${v.name}-${at}.png`)
        await page.screenshot(file)
        await page.eval(`document.getElementById('qa-hide').remove()`)
        const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true })
        const d = v.dpr || 1
        for (const t of list) {
          let lo = null
          let hi = null
          const x0 = Math.max(0, Math.floor(t.x * d)), x1 = Math.min(info.width, Math.ceil((t.x + t.w) * d))
          const y0 = Math.max(0, Math.floor(t.y * d)), y1 = Math.min(info.height, Math.ceil((t.y + t.h) * d))
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              const i = (y * info.width + x) * 3
              const px = [data[i], data[i + 1], data[i + 2]]
              const l = lum(px)
              if (!lo || l < lo.l) lo = { l, px }
              if (!hi || l > hi.l) hi = { l, px }
            }
          }
          if (!lo) continue
          runs++
          const r = Math.min(ratio(t.color, lo.px), ratio(t.color, hi.px))
          const large = t.size >= 24 || (t.size >= 18.66 && t.weight >= 700)
          if (r < lowest.r) lowest = { r, text: t.text, at }
          if (r < (large ? 3 : 4.5)) fails.push(`${at} "${t.text}" ${r.toFixed(2)}`)
        }
      }
      R.measurements[`pixelContrast${v.name}`] = { lowest: +lowest.r.toFixed(2), text: lowest.text, where: lowest.at, runs }
      check('pixels', `${v.name}: every text run AA against the darkest and lightest pixel under it`, !fails.length, fails.slice(0, 4).join(' | ') || `${runs} runs, lowest ${lowest.r.toFixed(2)}:1 ("${lowest.text}", ${lowest.at})`)
      await close(page, 'pixels')
    }
  } catch (e) {
    check('pixels', 'measured', false, `${e.message} (npm run tools)`)
  }

  // ---------- 6. reduced motion ----------
  log('reduced motion')
  for (const v of [{ name: 'm390', width: 390, height: 844, dpr: 2, mobile: true }, { name: 'd1280', width: 1280, height: 800 }]) {
    const page = await open({ ...v, reduced: true })
    await page.goto(`${url}/`, { settle: 0 })
    await sleep(900)
    await shot(page, `${v.name}-reduced-first.png`)
    const s = await page.eval(STATE)
    const faded = await page.eval(`[...document.querySelectorAll('body *')].filter((el) => !el.closest('.field, .sr') && parseFloat(getComputedStyle(el).opacity) < 1).map((el) => el.tagName + '.' + el.className).slice(0, 5)`)
    const anims = await page.eval('document.getAnimations().length')
    check('reduced', `${v.name}: nothing under opacity 1`, !faded.length, faded.join(', '))
    check('reduced', `${v.name}: the canvas never shows, the still light is the page`, s.canvas === '0' && s.qa.draws === 0, `opacity ${s.canvas}, ${s.qa.draws} draws`)
    check('reduced', `${v.name}: no animation runs`, anims === 0 && s.heroAnims === 0, `${anims} animations`)
    check('reduced', `${v.name}: nothing waits for a settle`, s.pre === 0, `${s.pre}`)
    for (const id of ['work', 'contact']) {
      await page.eval(`document.getElementById('${id}').scrollIntoView({ behavior: 'instant' }); window.scrollBy(0, -${v.width < 1000 ? 60 : 72})`)
      await sleep(300)
      await shot(page, `${v.name}-reduced-${id}.png`)
    }
    await close(page, 'reduced')
  }

  // ---------- 7. the 404 ----------
  log('404')
  {
    const page = await open({ width: 1440, height: 900 })
    await page.goto(`${url}/nothing-here`, { settle: 1600 })
    const nf = await page.eval(`({ h1: document.querySelectorAll('h1').length, home: [...document.querySelectorAll('a')].some((a) => a.getAttribute('href') === '/' && /home page/i.test(a.textContent)), noindex: !!document.querySelector('meta[name="robots"][content="noindex"]'), csp: window.__qa.csp.length })`)
    check('404', 'one h1, the way home, noindex, no CSP report', nf.h1 === 1 && nf.home && nf.noindex && nf.csp === 0, JSON.stringify(nf))
    const errors = page.console.filter((c) => c.type !== 'warning' && !/status of 404/.test(c.text))
    check('404', 'no console errors', !errors.length, errors.map((e) => e.text).slice(0, 2).join(' | '))
    await shot(page, 'd1440-404.png')
    await close(page, '404')
  }

  // ---------- 8. the font 3s late ----------
  log('font held back')
  for (const v of [{ width: 390, height: 844, dpr: 2, mobile: true }, { width: 1280, height: 800 }]) {
    const page = await open(v)
    await page.send('Fetch.enable', { patterns: [{ urlPattern: '*.woff2', requestStage: 'Request' }] })
    page.on('Fetch.requestPaused', (p) => setTimeout(() => page.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {}), 3000))
    await page.goto(`${url}/`, { settle: 0 })
    await sleep(5200)
    const r = await page.eval(`({ cls: window.__qa.ls.filter((s) => !s.recent).reduce((n, s) => n + s.value, 0), albert: document.fonts.check('300 40px "Albert Sans"') })`)
    R.measurements[`clsFontLate${v.width}`] = +r.cls.toFixed(4)
    check('font', `${v.width}: layout shift at most 0.02 with the font 3s late`, r.cls <= 0.02 && r.albert, `${r.cls.toFixed(4)}, loaded ${r.albert}`)
    await close(page, 'font')
  }

  // ---------- 9. the light ----------
  log('the light')
  {
    const page = await open({ width: 1440, height: 900 })
    await page.goto(`${url}/`, { settle: 0 })
    await sleep(4000)
    const sample = `(() => { const c = document.querySelector('.field-c'); const g = c.getContext('2d'); return Array.from(g.getImageData(0, 0, c.width, c.height).data).filter((_, i) => i % 4 === 1); })()`
    const a = await page.eval(sample)
    let d0 = await page.eval('window.__qa.draws')
    await sleep(5000)
    let d1 = await page.eval('window.__qa.draws')
    const idleRate = (d1 - d0) / 5
    R.measurements.idleDrawsPerSecond = +idleRate.toFixed(2)
    check('light', 'settled, the light draws at most twice a second (no frame loop)', idleRate <= 2 && idleRate > 0, `${idleRate.toFixed(2)} draws a second`)
    await sleep(5000)
    const b = await page.eval(sample)
    const diffs = a.map((v, i) => Math.abs(v - b[i])).sort((x, y) => x - y)
    const mean = diffs.reduce((n, x) => n + x, 0) / diffs.length
    const p99 = diffs[Math.floor(diffs.length * 0.99)]
    R.measurements.drift10s = { mean: +mean.toFixed(2), p99, max: diffs.at(-1) }
    // the unit test pins the typical ten seconds over ten minutes (8 to 12 levels); here, that it moves on screen
    check('light', 'it drifts where you can see it, and never jumps', p99 >= 2 && diffs.at(-1) <= 25, `in 10 s: mean ${mean.toFixed(2)}, p99 ${p99}, max ${diffs.at(-1)} levels`)
    d0 = await page.eval('window.__qa.draws')
    await page.eval(`document.getElementById('contact').scrollIntoView({ behavior: 'instant' })`)
    await sleep(1000)
    d1 = await page.eval('window.__qa.draws')
    check('light', 'it follows a scroll at up to 15 draws a second', d1 - d0 >= 8 && d1 - d0 <= 17, `${d1 - d0} draws in the second after a jump`)
    await sleep(8000)
    d0 = await page.eval('window.__qa.draws')
    await sleep(3000)
    d1 = await page.eval('window.__qa.draws')
    check('light', 'and settles again', (d1 - d0) / 3 <= 2, `${((d1 - d0) / 3).toFixed(2)} draws a second`)
    await close(page, 'light')
  }

  // ---------- 10. the copy button ----------
  log('copy')
  for (const v of [{ width: 390, height: 844, dpr: 2, mobile: true }, { width: 1440, height: 900 }]) {
    const page = await open(v)
    await cdp.send('Browser.grantPermissions', { origin: url, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] })
    await page.goto(`${url}/`, { settle: 1200 })
    await page.eval(`document.getElementById('contact').scrollIntoView({ behavior: 'instant' })`)
    await sleep(400)
    const box = await page.eval(`(() => { const r = document.querySelector('.copy').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`)
    await page.click(box.x, box.y)
    await sleep(500)
    const r = await page.eval(`(async () => ({ label: document.querySelector('.copy').textContent, status: document.querySelector('.close [role="status"]').textContent, clip: await navigator.clipboard.readText().catch(() => null) }))()`)
    check('copy', `${v.width}: Copy puts the address on the clipboard and says so`, /^Copied/.test(r.label) && /copied/i.test(r.status) && r.clip === 'ayro@esvotech.com', JSON.stringify(r))
    if (v.width === 1440) await shot(page, 'd1440-contact-copied.png')
    await close(page, 'copy')
  }

  // ---------- 11. keyboard ----------
  log('keyboard')
  {
    const page = await open({ width: 1440, height: 900 })
    await page.goto(`${url}/`, { settle: 1500 })
    const stops = []
    for (let i = 0; i < 20; i++) {
      await page.key('Tab')
      await sleep(700) // focus scrolls the control into view, smoothly when motion is allowed
      stops.push(
        await page.eval(`(() => { const el = document.activeElement; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return { body: el === document.body, label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 28), ring: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2, color: cs.outlineColor, hidden: r.bottom < 0 || r.top > innerHeight }; })()`),
      )
      // past the last control focus leaves the page (the body); the walk is one lap
      if (stops.at(-1).body) {
        stops.pop()
        break
      }
    }
    check('keyboard', 'the skip link is the first stop', /^Skip to content$/.test(stops[0].label), stops[0].label)
    const noRing = stops.filter((s) => !s.ring)
    check('keyboard', 'every stop shows the 2px steel ring', !noRing.length && stops.every((s) => /52, 88, 124/.test(s.color)), noRing.map((s) => s.label).join(', '))
    check('keyboard', 'no focused control is off screen', stops.every((s) => !s.hidden), stops.filter((s) => s.hidden).map((s) => s.label).join(', '))
    R.measurements.tabOrder = stops.map((s) => s.label)
    await close(page, 'keyboard')
  }

  // ---------- 12. axe ----------
  log('axe')
  try {
    const { axeSource } = await import('../../tools/axe.mjs')
    for (const [route, p] of [['home', '/'], ['404', '/nothing-here']]) {
      for (const v of [{ width: 390, height: 844, dpr: 2, mobile: true }, { width: 1440, height: 900 }]) {
        const page = await open(v)
        await page.goto(`${url}${p}`, { settle: 1500 })
        await page.eval(axeSource + ';true')
        const res = await page.eval(`axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'] } }).then((r) => r.violations.map((v) => ({ id: v.id, n: v.nodes.length, nodes: v.nodes.slice(0, 3).map((x) => x.target.join(' ')) })))`)
        check('axe', `${route}@${v.width}`, !res.length, res.map((x) => `${x.id} (${x.n}: ${x.nodes.join(' ; ')})`).join(', '))
        await close(page, 'axe')
      }
    }
  } catch (e) {
    check('axe', 'axe ran', false, `${e.message} (npm run tools)`)
  }

  // ---------- 13. Lighthouse ----------
  if (!FAST) {
    log(`lighthouse (${LH_RUNS} runs each)`)
    const lh = await runLighthouse({ port: chrome.port, url, runs: LH_RUNS, log: (m) => console.log(m) })
    R.lighthouse = lh
    if (lh.skipped) check('lighthouse', 'ran', false, lh.skipped)
    else {
      for (const form of ['mobile', 'desktop']) {
        const m = lh[form].median
        const t = TARGETS[form]
        const misses = []
        for (const k of ['performance', 'accessibility', 'best-practices', 'seo']) if (m[k] < t[k]) misses.push(`${k} ${m[k]} < ${t[k]}`)
        if (m.lcp > t.lcp) misses.push(`LCP ${Math.round(m.lcp)}ms > ${t.lcp}`)
        if (m.tbt > t.tbt) misses.push(`TBT ${Math.round(m.tbt)}ms > ${t.tbt}`)
        if (m.cls > t.cls) misses.push(`CLS ${m.cls} > ${t.cls}`)
        check('lighthouse', form, !misses.length, misses.join(', ') || `perf ${m.performance}, a11y ${m.accessibility}, bp ${m['best-practices']}, seo ${m.seo}, FCP ${Math.round(m.fcp)}ms, LCP ${Math.round(m.lcp)}ms, TBT ${Math.round(m.tbt)}ms, CLS ${m.cls}`)
        if (m.failedAudits.length) check('lighthouse', `${form} binary audits`, true, m.failedAudits.join(', '), 'warn')
      }
    }
  }
} catch (e) {
  check('qa', 'the run completed', false, e.stack?.split('\n').slice(0, 3).join(' | '))
  exit = 1
} finally {
  cdp.close()
  await chrome.kill()
  server.close()
}
finish(exit)

function finish(code) {
  const failed = R.checks.filter((c) => c.status === 'fail')
  R.finishedAt = new Date().toISOString()
  R.summary = { total: R.checks.length, failed: failed.length, warned: R.checks.filter((c) => c.status === 'warn').length }
  mkdirSync(OUT, { recursive: true })
  writeFileSync(path.join(OUT, 'qa-report.json'), JSON.stringify(R, null, 2))
  const md = [
    `# QA, v6 Still Air`,
    '',
    `${R.finishedAt}: ${R.summary.total - failed.length} of ${R.summary.total} checks pass${R.summary.warned ? `, ${R.summary.warned} warning(s)` : ''}.`,
    '',
    '| Area | Check | Result | Detail |',
    '|---|---|---|---|',
    ...R.checks.map((c) => `| ${c.area} | ${c.id} | ${c.status} | ${String(c.detail).replace(/\|/g, '/').slice(0, 220)} |`),
    '',
    '## Measurements',
    '',
    '```json',
    JSON.stringify(R.measurements, null, 2),
    '```',
  ].join('\n')
  writeFileSync(path.join(OUT, 'qa-report.md'), md + '\n')
  console.log(`qa: ${R.summary.total - failed.length}/${R.summary.total} checks passed; report and shots in ${OUT}`)
  process.exit(code || (failed.length ? 1 : 0))
}
