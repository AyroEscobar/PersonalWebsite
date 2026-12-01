#!/usr/bin/env node
/*
  og. The share image and the touch icon, drawn in the page's own look (v6 Still Air). Run by hand after
  a copy or style change (`npm run og`), then commit public/og.jpg and public/apple-touch-icon.png.

    public/og.jpg               1200 by 630, composed for a 520 px preview (LinkedIn, iMessage): the page's
                                dawn (the hero row of src/lib/field.js, the same CSS: the sun half risen
                                in the saddle) and its two ridgelines fading into the mist, his name on
                                the horizon line, the hero's line under it. A JPEG at quality 90, 60 KB
                                or less.
    public/apple-touch-icon.png 180 by 180: public/favicon.svg (the graphite A) drawn full bleed.

  Rendered headlessly from self-contained pages (the font inlined as a data URL). Needs `npm run tools`
  (sharp, for the JPEG and the PNG).
*/
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { launchChrome } from './lib/chrome.mjs'
import { connect } from './lib/cdp.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'public/og.jpg')
const ICON = path.join(ROOT, 'public/apple-touch-icon.png')
const W = 1200
const H = 630

const { HERO } = await import(pathToFileURL(path.join(ROOT, 'src/content/identity.js')))
const { heroRow, cssPicture, HORIZON_GLOW, BLOOM, SUN, HALO } = await import(pathToFileURL(path.join(ROOT, 'src/lib/field.js')))
const { FAR, NEAR } = await import(pathToFileURL(path.join(ROOT, 'src/site/ridges.js')))
const { default: sharp } = await import('../tools/sharp.mjs')
const font = `data:font/woff2;base64,${readFileSync(path.join(ROOT, 'src/assets/fonts/albert-sans-latin-wght-normal.woff2')).toString('base64')}`
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

// the card's horizon line, and the dawn on it (vmax in the picture is the card's long side)
const LINE = 486
// on the card the name runs across the middle, so the sun rises in the open sky to its right
const DAWN = 0.83
const row = heroRow(LINE / H, false)
row.pools = row.pools.map((p, i) => ([HORIZON_GLOW, BLOOM, SUN, HALO].includes(i) ? { ...p, x: DAWN } : p))
const { sky, pools } = cssPicture(row)
const vmax = (css) => css.replace(/([\d.]+)vmax/g, (_, n) => `${((+n * W) / 100).toFixed(1)}px`)
const RH = 100 // the near ridgeline's height on the card; the far one is RF
const RF = 190
const sub = HERO.sub.lines.join(' ').replace(/\u00a0/g, ' ')

const og = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:'Albert Sans';font-weight:100 900;src:url(${font}) format('woff2')}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden}
body{--pearl:#F4F6F9;position:relative;font-family:'Albert Sans',sans-serif;-webkit-font-smoothing:antialiased;background:#F4F6F9}
/* the light, softened by a few pixels so Chrome's gradient dither does not turn into noise (this card is
   never served as a page, so the page's no-filter rule does not reach it) */
.sky,.sky::before{position:absolute;inset:-24px}
.sky{background:${sky};filter:blur(4px)}
.sky::before{content:"";inset:0;background:${vmax(pools)}}
svg{position:absolute}
.far{top:${LINE - RF}px;left:${Math.round(DAWN * W - RF * 12)}px;width:${RF * 24}px;height:${RF}px}
.near{top:${LINE - RH}px;left:${Math.round(DAWN * W - RH * 12)}px;width:${RH * 24}px;height:${RH}px}
.sf{stop-color:#DFE6EE}.sn{stop-color:#CFD8E3}
h1{position:absolute;left:88px;bottom:calc(${H - LINE}px - .11em);font-size:150px;font-weight:260;letter-spacing:-.05em;line-height:.92;color:#1A1E26;margin-left:-.08em;white-space:nowrap}
.hz{position:absolute;left:88px;right:88px;top:${LINE}px;height:1px;background:linear-gradient(90deg,transparent,rgba(26,30,38,.16) 22%,rgba(26,30,38,.10) 50%,rgba(26,30,38,.16) 78%,transparent)}
p{position:absolute;left:88px;top:${LINE + 26}px;font-size:27px;line-height:1.4;letter-spacing:-.005em;color:#474E5B;white-space:nowrap}
.site{position:absolute;right:88px;top:${LINE + 31}px;font-size:20px;font-weight:500;letter-spacing:.01em;color:#565D6A}
</style></head><body>
<div class="sky"></div>
<svg class="far" viewBox="0 0 4800 200" preserveAspectRatio="none"><defs><linearGradient id="gf" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="200"><stop class="sf" offset="0" stop-opacity="1"/><stop class="sf" offset=".6" stop-opacity=".7"/><stop class="sf" offset="1" stop-opacity="0"/></linearGradient></defs><path fill="url(#gf)" d="${FAR}"/></svg>
<svg class="near" viewBox="0 0 4800 200" preserveAspectRatio="none"><defs><linearGradient id="gn" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="200"><stop class="sn" offset="0" stop-opacity="1"/><stop class="sn" offset=".75" stop-opacity=".6"/><stop class="sn" offset="1" stop-opacity="0"/></linearGradient></defs><path fill="url(#gn)" d="${NEAR}"/></svg>
<h1>${esc(HERO.name.text)}</h1><div class="hz"></div>
<p>${esc(sub)}</p><div class="site">ayroescobar.com</div>
</body></html>`

const icon = `<!doctype html><html><head><meta charset="utf-8"><style>
*{margin:0;padding:0}html,body{width:180px;height:180px;overflow:hidden;background:#1A1E26}
svg{display:block;width:180px;height:180px}
</style></head><body>${readFileSync(path.join(ROOT, 'public/favicon.svg'), 'utf8').replace(/<rect[^>]*\/>/, '<rect width="32" height="32" fill="#1A1E26"/>')}</body></html>`

process.env.SCRATCH_DIR ||= path.join(ROOT, '.build/og')
const chrome = await launchChrome({ tag: 'og' })
try {
  const cdp = await connect(chrome.wsUrl)
  const shoot = async (html, w, h) => {
    const page = await cdp.newPage({ width: w, height: h, dpr: 1 })
    const file = path.join(process.env.SCRATCH_DIR, `card-${w}.html`)
    writeFileSync(file, html)
    await page.goto(pathToFileURL(file).href, { settle: 600 })
    await page.eval('document.fonts.ready.then(() => true)')
    const tmp = path.join(process.env.SCRATCH_DIR, `card-${w}.png`)
    await page.screenshot(tmp)
    await page.close()
    return tmp
  }
  const card = await shoot(og, W, H)
  // JPEG at 90 with full chroma: smooth light with no banding, crisp type, about 40 KB (a 256 color PNG
  // either bands the light into rings or runs past 60 KB)
  await sharp(card).jpeg({ quality: 90, mozjpeg: true, chromaSubsampling: '4:4:4' }).toFile(OUT)
  const touch = await shoot(icon, 180, 180)
  await sharp(touch).png({ compressionLevel: 9 }).toFile(ICON)
  cdp.close()
} finally {
  await chrome.kill()
}
console.log(`og: public/og.jpg ${W}x${H}, ${(statSync(OUT).size / 1024).toFixed(1)} KB; public/apple-touch-icon.png 180x180, ${(statSync(ICON).size / 1024).toFixed(1)} KB`)
