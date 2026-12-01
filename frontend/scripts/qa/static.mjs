/*
  Static scans of dist for the QA run. Returns a list of { id, status: 'pass' | 'fail' | 'warn', detail }.
*/
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { BANNED, DASH_RE, PRIVATE_SHAPES, SMALL_NEAR, loadDenylist, loadNearRules, readTokens, termRegex, walk, hexToRgb, WRONG_LINKEDIN_RE } from '../lib/rules.mjs'

export async function staticScan(ROOT) {
  const DIST = path.join(ROOT, 'dist')
  const out = []
  const push = (id, status, detail) => out.push({ id, status, detail })
  const rel = (f) => path.relative(DIST, f)

  const html = walk(DIST, { exts: ['.html'] })
  const js = walk(DIST, { exts: ['.js'] })
  const css = walk(DIST, { exts: ['.css'] })
  const text = walk(DIST, { exts: ['.html', '.js', '.css', '.json', '.txt', '.xml', '.svg'] })

  // Dashes (fonts and images are binary and excluded by extension).
  const dashHits = text.filter((f) => DASH_RE.test(readFileSync(f, 'utf8'))).map(rel)
  push('dashes', dashHits.length ? 'fail' : 'pass', dashHits.length ? `U+2013/U+2014 in ${dashHits.join(', ')}` : `none in ${text.length} files`)

  // Banned words, and "small" next to Esvo, in the visible HTML text.
  const visibleText = html.map((f) => readFileSync(f, 'utf8').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')).join(' ')
  const banned = BANNED.filter((re) => re.test(visibleText)).map(String)
  if (SMALL_NEAR.test(visibleText)) banned.push(`"${visibleText.match(SMALL_NEAR)[0]}"`)
  push('banned-words', banned.length ? 'fail' : 'pass', banned.length ? banned.join(', ') : 'none in the prerendered text')

  // Privacy: denylist terms (held groups included unless ALLOW_HELD=1), its proximity rules, and shapes.
  const deny = loadDenylist()
  const shapes = [...PRIVATE_SHAPES, ...loadNearRules()]
  const privacy = []
  for (const f of text) {
    const t = readFileSync(f, 'utf8')
    if (deny) for (const term of deny) if (termRegex(term).test(t)) privacy.push(`${rel(f)}: denylist term`)
    for (const s of shapes) if (s.re.test(t)) privacy.push(`${rel(f)}: ${s.name}`)
  }
  push('privacy', privacy.length ? 'fail' : deny ? 'pass' : 'warn', privacy.length ? privacy.join('; ') : deny ? 'denylist terms, proximity rules, EIN and phone shapes clean' : 'denylist missing, shape checks only')

  const index = existsSync(path.join(DIST, 'index.html')) ? readFileSync(path.join(DIST, 'index.html'), 'utf8') : ''

  // The LinkedIn slug (Ayro, Sat Oct 17, 2026): his profile is /in/ayroescobar/, the other slug is wrong.
  {
    const wrong = text.filter((f) => WRONG_LINKEDIN_RE.test(readFileSync(f, 'utf8'))).map(rel)
    const real = index.includes('https://www.linkedin.com/in/ayroescobar/')
    push('linkedin-slug', !wrong.length && real ? 'pass' : 'fail', wrong.length ? `the wrong slug in ${wrong.join(', ')}` : real ? 'only /in/ayroescobar/' : 'index.html does not link /in/ayroescobar/')
  }

  // Contact: the one address, everywhere.
  {
    const mails = [...new Set([...visibleText.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+/g)].map((m) => m[0]))]
    push('contact', mails.length === 1 && mails[0] === 'ayro@esvotech.com' ? 'pass' : 'fail', `addresses on the page: ${mails.join(', ') || 'none'}`)
  }

  // CSS palette: every hex is a token from src/site/site.css.
  const tokens = readTokens(readFileSync(path.join(ROOT, 'src/site/site.css'), 'utf8'))
  const allowed = new Set([...Object.values(tokens).map((h) => h.toUpperCase()), '#FFF', '#FFFFFF'])
  const cssText = css.map((f) => readFileSync(f, 'utf8')).join('\n') + index.replace(/^[\s\S]*?<style[^>]*>|<\/style>[\s\S]*$/g, '')
  const hexes = [...new Set([...cssText.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g)].map((m) => m[0].toUpperCase()))]
  const off = hexes.filter((h) => !allowed.has(h))
  push('palette', off.length ? 'fail' : 'pass', off.length ? `off-palette ${off.join(', ')}` : `${hexes.length} hex colors, all tokens`)
  const tokenRgb = new Set([...Object.values(tokens).map((h) => hexToRgb(h).join(',')), '255,255,255', '0,0,0'])
  const offRgb = [...new Set([...cssText.matchAll(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g)].map((m) => `${m[1]},${m[2]},${m[3]}`))].filter((r) => !tokenRgb.has(r))
  if (offRgb.length) push('palette-rgb', 'fail', `rgb() values not matching a token: ${offRgb.join(' | ')}`)

  // Cut effects; keyframes touch transform and opacity only.
  const cut = []
  if (/mix-blend-mode\s*:/.test(cssText)) cut.push('mix-blend-mode')
  if (/repeating-(linear|radial)-gradient/.test(cssText)) cut.push('a repeating gradient (scanline risk)')
  if (/corner-shape|clip-path\s*:\s*polygon/.test(cssText)) cut.push('chamfers')
  if (/cursor\s*:\s*(url\(|none)/.test(cssText)) cut.push('cursor replacement')
  for (const m of cssText.matchAll(/@keyframes\s+([\w-]+)\s*{([\s\S]*?})\s*}/g)) {
    const props = [...m[2].matchAll(/([a-z-]+)\s*:/g)].map((p) => p[1]).filter((p) => !/^(transform|opacity|translate|scale)$/.test(p))
    if (props.length) cut.push(`@keyframes ${m[1]} animates ${[...new Set(props)].join(', ')}`)
  }
  push('effects', cut.length ? 'fail' : 'pass', cut.length ? cut.join('; ') : 'no cut effects; keyframes touch transform and opacity only')

  // Dependencies that are gone, and no lazy chunk at all.
  const jsText = js.map((f) => readFileSync(f, 'utf8')).join('\n')
  const gone = [
    ['three.js', /WebGLRenderer|three\.module|REVISION\s*=\s*['"]\d+/],
    ['Firebase', /firestore|firebaseapp/i],
    ['Mapbox', /mapbox/i],
    ['framer-motion', /framer-motion/],
    ['react-router', /react-router|createBrowserRouter/],
  ]
    .filter(([, re]) => re.test(jsText + index))
    .map(([n]) => n)
  push('removed-deps', gone.length || js.length !== 1 ? 'fail' : 'pass', gone.length ? `in dist: ${gone.join(', ')}` : js.length !== 1 ? `${js.length} script files (one entry expected)` : 'one script file; no three, Firebase, Mapbox, framer-motion or react-router')

  // Sound: the site makes no sound.
  const htmlText = html.map((f) => readFileSync(f, 'utf8')).join('\n')
  const sound = [
    ['Web Audio', /\b(webkit)?AudioContext\b/.test(jsText)],
    ['new Audio()', /\bnew Audio\(/.test(jsText)],
    ['speech synthesis', /speechSynthesis/.test(jsText)],
    ['vibration', /\.vibrate\(/.test(jsText)],
    ['<audio> or <video>', /<(audio|video)\b/i.test(htmlText)],
  ]
    .filter(([, hit]) => hit)
    .map(([n]) => n)
  push('sound', sound.length ? 'fail' : 'pass', sound.length ? `makes sound: ${sound.join(', ')}` : 'silent: no Web Audio, media elements, speech or vibration')

  // Copy invariants on the prerendered page.
  const pageText = index.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')
  const closers = (pageText.match(/Onto what(&#x27;|'|’)s next\./g) || []).length
  push('closer-once', closers === 1 ? 'pass' : 'fail', `"Onto what’s next." appears ${closers} time(s)`)
  push('competed', /\b(won(?!['’]t)|placed|winner|finalist)\b/i.test(pageText) ? 'fail' : 'pass', 'no award or placement words')
  return out
}
