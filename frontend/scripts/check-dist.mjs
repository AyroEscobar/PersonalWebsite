#!/usr/bin/env node
/*
  check-dist. The v6 "Still Air" rules, checked on what ships (dist), after the prerender and the
  budget. Carried over from the checks built for esvotech.com on Mon Nov 30, 2026, because a rule with
  no check gets broken. Fails the build on:

    HTML   one h1 and headings that never skip a level; no <img>, <picture>, <video>, <iframe>, <object>
           or <embed>; no emoji; no arrow, middle dot, em or en dash; light only (theme-color #F4F6F9,
           color-scheme light); one font preload; external URLs only from the allowlist, and every link
           out an <a target="_blank" rel="noopener noreferrer">; unique ids, in-page links and aria
           references that resolve; no style attributes; no inline script but JSON-LD; every mailto goes
           to ayro@esvotech.com; the generic hero words and "small" next to Esvo nowhere in the text
    CSS    only the token colors (and the light's stops, the same colors at lower alpha); only the three
           token curves, none with overshoot, and every transition and animation names one; every
           transition and animation inside prefers-reduced-motion: no-preference; nothing infinite; no
           filter on content; backdrop-filter in exactly one rule (the nav) at 20px or less; no gradient
           text, conic gradients, blend modes, hidden cursors, uppercase or italics; no dark-mode rule;
           at most three box-shadow values
    files  robots.txt and sitemap.xml; CREDITS.md names the grain tile and every runtime dependency;
           vercel.json pins the CSP and the security headers

  Usage: node scripts/check-dist.mjs   (exit 1 on any failure). The build runs it last.
*/
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { BANNED, SMALL_NEAR, walk } from './lib/rules.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST = path.join(ROOT, 'dist')

/** Every URL the pages may name. Links out (the second list) must open a new tab. */
const ALLOWED_URLS = [
  /^https:\/\/www\.ayroescobar\.com\/(og\.jpg)?$/,
  /^https:\/\/schema\.org$/,
  /^https:\/\/esvotech\.com$/,
  /^https:\/\/viaere\.com$/,
  /^https:\/\/www\.linkedin\.com\/in\/ayroescobar\/$/,
  /^https:\/\/github\.com\/AyroEscobar(\/PersonalWebsite)?$/,
]
const OUTBOUND = [/^https:\/\/esvotech\.com$/, /^https:\/\/viaere\.com$/, /^https:\/\/www\.linkedin\.com\//, /^https:\/\/github\.com\//]
const NAMESPACES = /^http:\/\/www\.w3\.org\/(2000\/svg|1999\/xlink|1999\/xhtml)$/
const EMAIL = 'ayro@esvotech.com'

export function checkDist() {
  const fails = []
  const fail = (m) => fails.push(m)
  const notes = []
  if (!existsSync(path.join(DIST, 'index.html'))) return { fails: ['dist/index.html is missing; run the full build'], notes }

  const pages = [['index.html', readFileSync(path.join(DIST, 'index.html'), 'utf8')]]
  if (existsSync(path.join(DIST, '404.html'))) pages.push(['404.html', readFileSync(path.join(DIST, '404.html'), 'utf8')])
  else fail('dist/404.html is missing')
  const indexIds = new Set([...pages[0][1].matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))
  const urlsIn = (text) => [...text.matchAll(/\b(?:https?:)?\/\/[a-z0-9][^\s"'`<>)\\]*/gi)].map((m) => m[0].replace(/[.,;]+$/, ''))

  for (const [name, html] of pages) {
    const body = html.replace(/<style[\s\S]*?<\/style>/g, '')
    const h1s = (body.match(/<h1[\s>]/g) ?? []).length
    if (h1s !== 1) fail(`${name}: ${h1s} <h1> elements; exactly one`)
    const levels = [...body.matchAll(/<h([1-6])[\s>]/g)].map((m) => +m[1])
    levels.forEach((level, i) => {
      const prev = i === 0 ? 0 : levels[i - 1]
      if (level > prev + 1) fail(`${name}: heading level skips from h${prev || '(none)'} to h${level}`)
    })
    for (const tag of ['img', 'picture', 'video', 'audio', 'iframe', 'object', 'embed']) if (new RegExp(`<${tag}\\b`, 'i').test(body)) fail(`${name}: contains a <${tag}> (no photos, video or media)`)
    const emoji = body.match(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]|\u{FE0F}|\p{Emoji_Presentation}/u)
    if (emoji) fail(`${name}: contains an emoji (${emoji[0]})`)
    for (const [needle, label] of [['→', 'arrow'], ['·', 'middle dot'], ['—', 'em dash'], ['–', 'en dash']]) if (html.includes(needle)) fail(`${name}: contains an ${label} (${needle})`)
    if (!/<meta name="theme-color" content="#F4F6F9"/.test(html)) fail(`${name}: <meta name="theme-color" content="#F4F6F9"> is missing (light only)`)
    if (!/<meta name="color-scheme" content="light"/.test(html)) fail(`${name}: <meta name="color-scheme" content="light"> is missing`)
    const fontPreloads = [...html.matchAll(/<link rel="preload"[^>]*as="font"[^>]*>/g)]
    if (fontPreloads.length !== 1) fail(`${name}: ${fontPreloads.length} font preloads; exactly one (Albert Sans)`)
    if (/<link rel="preload"[^>]*as="image"/.test(html)) fail(`${name}: an image preload (the page has no images)`)

    for (const m of html.matchAll(/<script\b([^>]*)>/gi)) {
      const attrs = m[1]
      if (/\bsrc="\/assets\/[^"]+"/.test(attrs)) continue
      if (/\bsrc=/.test(attrs)) fail(`${name}: script with a non-/assets src: <script${attrs}>`)
      else if (!/type="application\/ld\+json"/.test(attrs)) fail(`${name}: inline <script${attrs}> (only application/ld+json)`)
    }
    for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try {
        JSON.parse(m[1])
      } catch (e) {
        fail(`${name}: JSON-LD does not parse: ${e.message}`)
      }
    }
    if (/\sstyle\s*=/i.test(body)) fail(`${name}: a style= attribute (the CSP allows none)`)

    for (const url of urlsIn(body)) {
      if (NAMESPACES.test(url)) continue
      if (!ALLOWED_URLS.some((re) => re.test(url))) fail(`${name}: external URL outside the allowlist: ${url}`)
    }
    for (const m of body.matchAll(/<(\w+)\b([^>]*)>/g)) {
      const [, tag, attrs] = m
      for (const url of urlsIn(attrs).filter((u) => OUTBOUND.some((re) => re.test(u)))) {
        if (tag === 'link' || tag === 'meta') continue
        const ok = tag === 'a' && attrs.includes(` href="${url}"`) && / target="_blank"/.test(attrs) && / rel="noopener noreferrer"/.test(attrs)
        if (!ok) fail(`${name}: ${url} must be the href of an <a target="_blank" rel="noopener noreferrer">, found <${tag}${attrs.slice(0, 80)}>`)
      }
    }

    const idList = [...body.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])
    const seen = new Set()
    for (const id of idList) {
      if (seen.has(id)) fail(`${name}: duplicate id="${id}"`)
      seen.add(id)
    }
    for (const m of body.matchAll(/\shref="(\/)?#([^"]*)"/g)) {
      const [, rootPrefix, id] = m
      if (id === '') fail(`${name}: empty href="#"`)
      else if (rootPrefix) {
        if (!indexIds.has(id)) fail(`${name}: href="/#${id}" has no id="${id}" in index.html`)
      } else if (id !== 'top' && !seen.has(id)) fail(`${name}: href="#${id}" has no matching id`)
    }
    for (const m of body.matchAll(/\s(aria-labelledby|aria-describedby|aria-controls|for)="([^"]+)"/g)) {
      for (const id of m[2].split(/\s+/)) if (!seen.has(id)) fail(`${name}: ${m[1]}="${id}" points at a missing id`)
    }
    for (const m of body.matchAll(/href="mailto:([^"?]+)/g)) if (m[1] !== EMAIL) fail(`${name}: mailto ${m[1]} (only ${EMAIL})`)

    const text = body.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, '’')
    for (const re of BANNED) if (re.test(text)) fail(`${name}: banned word "${text.match(re)[0]}"`)
    if (SMALL_NEAR.test(text)) fail(`${name}: "small" next to Esvo, company or team: "${text.match(SMALL_NEAR)[0]}"`)
  }
  if (pages[1] && !/<meta name="robots" content="noindex"/.test(pages[1][1])) fail('404.html lacks <meta name="robots" content="noindex">')

  // ---------- CSS: a stack walk over the built stylesheet, so every declaration is read with its at-rules ----------
  {
    const cssFiles = walk(path.join(DIST, 'assets'), { exts: ['.css'] })
    const css = cssFiles.map((f) => readFileSync(f, 'utf8')).join('\n')
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, '')
    const decls = []
    {
      const stack = []
      let start = 0
      let paren = 0
      let quote = null
      const push = (seg) => {
        const m = seg.match(/^\s*([-\w]+)\s*:\s*([\s\S]*?)\s*$/)
        if (m && stack.length) decls.push({ prop: m[1].toLowerCase(), value: m[2], stack: [...stack], selector: stack.at(-1) })
      }
      for (let i = 0; i < clean.length; i++) {
        const c = clean[i]
        if (quote) {
          if (c === quote) quote = null
          continue
        }
        if (c === '"' || c === "'") {
          quote = c
          continue
        }
        if (c === '(') paren++
        else if (c === ')') paren = Math.max(0, paren - 1)
        if (paren) continue
        if (c === '{') {
          stack.push(clean.slice(start, i).trim())
          start = i + 1
        } else if (c === '}') {
          push(clean.slice(start, i))
          stack.pop()
          start = i + 1
        } else if (c === ';') {
          push(clean.slice(start, i))
          start = i + 1
        }
      }
    }
    const inMotionBlock = (d) => d.stack.some((p) => /^@media/.test(p) && /prefers-reduced-motion:\s*no-preference/.test(p))
    const inFontFace = (d) => d.stack.some((p) => /^@font-face/.test(p))
    const where = (d) => d.stack.join(' > ')

    if (/prefers-color-scheme/.test(clean)) fail('dist CSS has a prefers-color-scheme rule (light only)')

    const TOKEN_RGB = new Set([
      'f4f6f9', 'ffffff', 'd2dbe6', 'f6e7d4', // pearl, white, sky, dawn
      'c9d2de', 'd6dee8', 'cfd8e3', 'dfe6ee', // the near and the far ridgeline, and their phone versions
      '1a1e26', '474e5b', '565d6a', // ink, ink 2, ink 3
      '34587c', // steel
      '000000', // only as fully transparent ("transparent" minifies to #0000)
    ])
    const NAMED = /(?<![-\w])(black|white|red|green|blue|gray|grey|silver|navy|teal|purple|orange|yellow|pink|aqua|fuchsia|lime|maroon|olive)(?![-\w])/i
    const colorsIn = (v) => {
      const out = []
      for (const m of v.matchAll(/#([0-9a-f]{3,8})\b/gi)) {
        let h = m[1].toLowerCase()
        if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('')
        out.push({ rgb: h.slice(0, 6), a: h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1, raw: m[0] })
      }
      for (const m of v.matchAll(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/gi)) {
        const rgb = [m[1], m[2], m[3]].map((n) => Math.round(+n).toString(16).padStart(2, '0')).join('')
        const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]
        out.push({ rgb, a, raw: m[0] })
      }
      return out
    }
    for (const d of decls) {
      if (inFontFace(d) || /^(font|src|content|grid|transition|animation|will-change)/.test(d.prop)) continue
      for (const c of colorsIn(d.value)) {
        if (!(TOKEN_RGB.has(c.rgb) && (c.rgb !== '000000' || c.a === 0))) fail(`dist CSS: ${c.raw} in ${d.prop} (${where(d)}) is not a token color`)
      }
      if (/color|background|border|outline|fill|stroke|shadow|decoration/.test(d.prop) && NAMED.test(d.value)) fail(`dist CSS: named color "${d.value.match(NAMED)[0]}" in ${d.prop} (${where(d)})`)
    }

    const TOKEN_CURVES = ['.22,1,.36,1', '.25,1,.5,1', '.65,0,.35,1']
    for (const m of clean.matchAll(/cubic-bezier\(([^)]*)\)/g)) {
      const nums = m[1].split(',').map((n) => parseFloat(n))
      const norm = m[1].replace(/\s+/g, '').replace(/(^|,)0\./g, '$1.')
      if (!(nums.length === 4 && nums.every((n) => n >= 0 && n <= 1))) fail(`dist CSS: ${m[0]} overshoots (every control point between 0 and 1)`)
      if (!TOKEN_CURVES.includes(norm)) fail(`dist CSS: ${m[0]} is not one of the three token curves`)
    }
    for (const d of decls) {
      if (!/^(transition|animation)(-timing-function)?$/.test(d.prop)) continue
      if (/^none$/i.test(d.value)) continue
      for (const part of d.value.split(/,(?![^(]*\))/)) {
        if (!/var\(--ease-(settle|out|inout)\)/.test(part)) fail(`dist CSS: "${d.prop}: ${part.trim()}" (${where(d)}) does not use a token curve`)
        if (/(^|\s)(ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end)(\s|$)|steps\(/.test(part)) fail(`dist CSS: "${part.trim()}" uses a keyword curve`)
      }
    }

    const motion = decls.filter((d) => /^(animation|transition)/.test(d.prop) || (d.prop === 'scroll-behavior' && d.value === 'smooth'))
    const loose = motion.filter((d) => !inMotionBlock(d))
    if (loose.length) fail(`dist CSS: ${loose.length} motion declaration(s) outside prefers-reduced-motion: no-preference: ${loose.slice(0, 3).map((d) => `${d.selector} { ${d.prop} }`).join('; ')}`)
    if (/\binfinite\b/.test(clean)) fail('dist CSS contains "infinite" (nothing loops)')
    if (/transition:\s*all\b/i.test(clean)) fail('dist CSS contains transition: all')

    const filters = decls.filter((d) => d.prop === 'filter' && d.value !== 'none')
    if (filters.length) fail(`dist CSS: filter on content (${filters.map((d) => `${where(d)} { filter: ${d.value} }`).slice(0, 3).join('; ')}); the only blur is the nav's backdrop`)
    const backdrop = new Set(decls.filter((d) => /^(-webkit-)?backdrop-filter$/.test(d.prop)).map((d) => where(d)))
    if (backdrop.size !== 1) fail(`dist CSS: backdrop-filter in ${backdrop.size} rules (exactly one: the nav once scrolled)`)
    for (const d of decls.filter((d) => /^(-webkit-)?backdrop-filter$/.test(d.prop))) for (const m of d.value.matchAll(/blur\(([\d.]+)px\)/g)) if (+m[1] > 20) fail(`dist CSS: backdrop blur(${m[1]}px) is over 20px`)

    for (const [re, why] of [
      [/background-clip:\s*text/i, 'gradient text'],
      [/conic-gradient/i, 'a conic gradient'],
      [/mix-blend-mode/i, 'a blend mode'],
      [/cursor:\s*none/i, 'a hidden cursor'],
      [/text-transform:\s*uppercase/i, 'uppercase text'],
    ]) if (re.test(clean)) fail(`dist CSS contains ${why}`)
    if (decls.some((d) => d.prop === 'font-style' && d.value === 'italic')) fail('dist CSS sets italics')

    const vars = new Map(decls.filter((d) => d.prop.startsWith('--')).map((d) => [d.prop, d.value]))
    const shadows = new Set(decls.filter((d) => d.prop === 'box-shadow' && d.value !== 'none').map((d) => d.value.replace(/var\((--[\w-]+)\)/g, (_, v) => vars.get(v) ?? v)))
    if (shadows.size > 3) fail(`dist CSS has ${shadows.size} distinct box-shadow values (at most 3): ${[...shadows].join(' | ')}`)
    notes.push(`${motion.length} motion rules, all inside no-preference; ${shadows.size} box-shadow value(s); ${backdrop.size} backdrop rule`)
  }

  // ---------- files ----------
  if (!existsSync(path.join(DIST, 'robots.txt'))) fail('dist/robots.txt is missing')
  const sitemap = path.join(DIST, 'sitemap.xml')
  if (!existsSync(sitemap)) fail('dist/sitemap.xml is missing')
  else if (!readFileSync(sitemap, 'utf8').includes('<loc>https://www.ayroescobar.com/</loc>')) fail('dist/sitemap.xml does not list https://www.ayroescobar.com/')
  {
    const credits = existsSync(path.join(ROOT, 'CREDITS.md')) ? readFileSync(path.join(ROOT, 'CREDITS.md'), 'utf8') : null
    if (credits === null) fail('frontend/CREDITS.md is missing')
    else {
      for (const f of ['public/img/grain.png', 'albert-sans-latin-wght-normal.woff2', 'public/og.jpg', 'public/favicon.svg', 'public/apple-touch-icon.png']) if (!credits.includes(f)) fail(`CREDITS.md does not name ${f}`)
      const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
      for (const dep of Object.keys(pkg.dependencies ?? {})) if (!credits.includes(dep)) fail(`CREDITS.md does not name the dependency ${dep}`)
    }
  }
  {
    const PINNED = {
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
    }
    const config = JSON.parse(readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'))
    const all = config.headers?.find((h) => h.source === '/(.*)')?.headers ?? []
    const get = (k) => all.find((h) => h.key === k)?.value
    for (const [k, v] of Object.entries(PINNED)) if (get(k) !== v) fail(`vercel.json: ${k} is "${get(k) ?? 'missing'}", pinned "${v}"`)
    const csp = get('Content-Security-Policy') ?? ''
    for (const part of ["default-src 'self'", "script-src 'self'", "img-src 'self'", "font-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "require-trusted-types-for 'script'", "trusted-types 'none'"]) {
      if (!csp.includes(part)) fail(`vercel.json CSP lacks ${part}`)
    }
    if (/unsafe-inline|unsafe-eval|wasm-unsafe-eval|data:/.test(csp)) fail(`vercel.json CSP allows ${csp.match(/unsafe-inline|unsafe-eval|wasm-unsafe-eval|data:/)[0]}`)
    const assets = config.headers?.find((h) => h.source === '/assets/(.*)')?.headers ?? []
    if (assets.find((h) => h.key === 'Cache-Control')?.value !== 'public, max-age=31536000, immutable') fail('vercel.json: /assets/* is not cached immutable for a year')
  }
  return { fails, notes }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { fails, notes } = checkDist()
  for (const n of notes) console.log(`check-dist: ${n}`)
  if (fails.length) {
    console.error(`check-dist: ${fails.length} failure(s)`)
    for (const f of fails) console.error(`  ${f}`)
    process.exit(1)
  }
  console.log('check-dist: ok, index.html and 404.html pass every Still Air rule')
}
