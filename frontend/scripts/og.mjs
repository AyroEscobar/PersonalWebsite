#!/usr/bin/env node
/*
  og. The share image and the touch icon, drawn in the page's own look (v6 Still Air). Run by hand after
  a copy or style change (`npm run og`), then commit public/og.jpg and public/apple-touch-icon.png.

    public/og.jpg               1200 by 630, composed for a 520 px preview (LinkedIn, iMessage): the light
                                from the page (the hero row of src/lib/field.js, the same CSS), his name
                                in Albert Sans Light, the hero's two lines under it, the horizon
                                hairline. A JPEG at quality 90, 60 KB or less.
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
const { ROWS, cssPicture } = await import(pathToFileURL(path.join(ROOT, 'src/lib/field.js')))
const { default: sharp } = await import('../tools/sharp.mjs')
const font = `data:font/woff2;base64,${readFileSync(path.join(ROOT, 'src/assets/fonts/albert-sans-latin-wght-normal.woff2')).toString('base64')}`
const { sky, pools } = cssPicture(ROWS[0])
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

// vmax in the picture is the card's long side, as on a landscape screen
const vmax = (css) => css.replace(/([\d.]+)vmax/g, (_, n) => `${((+n * W) / 100).toFixed(1)}px`)

const og = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:'Albert Sans';font-weight:100 900;src:url(${font}) format('woff2')}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden}
body{--pearl:#F4F6F9;position:relative;font-family:'Albert Sans',sans-serif;-webkit-font-smoothing:antialiased;background:#F4F6F9}
/* the light, softened by a few pixels so Chrome's gradient dither does not turn into noise the palette
   cannot hold (this card is never served as a page, so the page's no-filter rule does not reach it) */
.sky,.sky::before{position:absolute;inset:-24px}
.sky{background:${sky};filter:blur(4px)}
.sky::before{content:"";inset:0;background:${vmax(pools)}}
main{position:absolute;left:88px;right:88px;bottom:112px;z-index:1}
h1{font-size:136px;font-weight:300;letter-spacing:-.045em;line-height:.92;color:#1A1E26;margin-left:-.04em;white-space:nowrap}
p{margin-top:30px;font-size:30px;line-height:1.45;letter-spacing:-.005em;color:#474E5B}
p span{display:block;white-space:nowrap}
.hz{position:absolute;left:88px;right:88px;bottom:72px;height:1px;z-index:1;background:linear-gradient(90deg,transparent,rgba(26,30,38,.16) 22%,rgba(26,30,38,.10) 50%,rgba(26,30,38,.16) 78%,transparent)}
.site{position:absolute;right:88px;bottom:34px;font-size:20px;font-weight:500;letter-spacing:.01em;color:#5F6673;z-index:1}
</style></head><body>
<div class="sky"></div>
<main><h1>${esc(HERO.name.text)}</h1><p>${HERO.sub.lines.map((l) => `<span>${esc(l)}</span>`).join('')}</p></main>
<div class="hz"></div><div class="site">ayroescobar.com</div>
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
