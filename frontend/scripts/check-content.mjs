#!/usr/bin/env node
/*
  check-content. Runs before every build. Fails on:

    1  a visible content string with no fact ids and no ui flag
    2  a fact id that is missing from facts.json or not public
    3  a `verbatim` item that does not match his quote in facts.json
    4  a duplicate content id
    5  an en or em dash anywhere in src, index.html or public (fonts and binaries excepted)
    6  a banned word (voice.md, and the generic hero words of the Still Air cringe list), "small" within
       three words of Esvo, company or team
    7  a privacy denylist term or proximity rule, an EIN or phone shape
    8  an age spelled out anywhere in src ("twenty", "20 years", "I'm 20"): the age is read from the
       one AGE constant in src/content/constants.js (identity-age); "Onto what's next." not exactly once
    9  a palette pair under its floor (rules.mjs CONTRAST_RULES): every ink on white, pearl, the darkest
       place the light reaches and the raised surface; white on the graphite button
   10  an off-palette color literal (#hex or rgb() in CSS and JSX: only the tokens in src/site/site.css),
       or a cut effect (scanlines, glitch, chamfers, cursor replacement, blend modes) in src
   11  an import of three, @react-three, framer-motion, firebase or react-router anywhere
   12  backdrop-filter outside the one nav rule; SVG noise or displacement anywhere
   13  a monospace face anywhere
   14  a keyframe or transition that animates backdrop-filter, box-shadow or filter
   15  the Still Air cringe list in the stylesheet: conic gradients, gradient text, hidden cursors,
       uppercase, italics, dark-mode rules, ch measures, text under 13px; in src, no pointer, wheel or
       touch move listeners, no style attributes and no HTML string sinks
   16  the wrong LinkedIn slug anywhere in src, public or index.html; the real profile missing from
       src/content/constants.js
   17  the page out of step: the H1's lines must join to his name, and the light's weather
       (src/lib/field.js SECTIONS) must follow the sections in page order

  facts.json and the denylist live outside the public repo. When either is missing (on Vercel)
  those checks are skipped with a warning.

  Usage: node scripts/check-content.mjs   (exit 1 on any error)
*/
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  BANNED,
  CONTRAST_RULES,
  DASH_RE,
  DERIVED_GROUNDS,
  PRIVATE_SHAPES,
  SMALL_NEAR,
  contrast,
  hexToRgb,
  loadDenylist,
  loadFacts,
  loadNearRules,
  readTokens,
  termRegex,
  walk,
  where,
  FACTS_PATH,
  DENYLIST_PATH,
  WRONG_LINKEDIN_RE,
  LINKEDIN_OK,
} from './lib/rules.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const rel = (p) => path.relative(ROOT, p)

export async function checkContent({ quiet = false } = {}) {
  const errors = []
  const warnings = []
  const err = (m) => errors.push(m)
  const warn = (m) => warnings.push(m)

  const facts = loadFacts()
  if (!facts) warn(`facts.json not found at ${FACTS_PATH}: fact id checks skipped`)
  const deny = loadDenylist()
  if (!deny) warn(`denylist not found at ${DENYLIST_PATH}: denylist check skipped`)
  const shapes = [...PRIVATE_SHAPES, ...loadNearRules()]

  // ---------- 1 to 4, 8: the content modules ----------
  const { NON_VISIBLE } = await import(pathToFileURL(path.join(ROOT, 'src/content/item.js')))
  const contentDir = path.join(ROOT, 'src/content')
  const modules = walk(contentDir, { exts: ['.js'] }).filter((f) => !/\/(item|index)\.js$/.test(f))
  const ids = new Map()
  const visible = []

  const checkFacts = (list, at) => {
    for (const id of list) {
      if (typeof id !== 'string') err(`${at}: fact id ${JSON.stringify(id)} is not a string`)
      else if (facts && !facts.has(id)) err(`${at}: unknown fact id "${id}"`)
      else if (facts && facts.get(id).public !== true) err(`${at}: fact "${id}" is not public in facts.json`)
    }
  }

  const visit = (node, at, inherited, isUi, file) => {
    if (node == null || typeof node === 'function') return
    if (typeof node === 'string') {
      visible.push({ text: node, at, file })
      if (!inherited.length && !isUi) err(`${at}: visible string has no fact ids and no ui flag: "${node.slice(0, 70)}"`)
      return
    }
    if (typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach((n, i) => visit(n, `${at}[${i}]`, inherited, isUi, file))
    let facts2 = inherited
    let ui2 = isUi
    if (Array.isArray(node.facts)) {
      if (!node.facts.length) err(`${at}: empty facts array`)
      checkFacts(node.facts, at)
      facts2 = node.facts
    }
    if (node.ui === true) ui2 = true
    if (typeof node.id === 'string' && (node.text !== undefined || node.facts || node.ui)) {
      if (ids.has(node.id)) err(`${at}: duplicate content id "${node.id}" (also at ${ids.get(node.id)})`)
      else ids.set(node.id, at)
    }
    if (node.verbatim && facts) {
      const f = facts.get(node.verbatim)
      if (!f) err(`${at}: verbatim fact "${node.verbatim}" not found`)
      else {
        const quote = f.fact.replace(/^'|'$/g, '')
        const parts = quote.split(/\s*\.\.\.\s*/).map((s) => s.trim()).filter(Boolean)
        let from = 0
        for (const part of parts) {
          const i = node.text.indexOf(part, from)
          if (i < 0) {
            err(`${at}: not verbatim to ${node.verbatim}; missing "${part.slice(0, 60)}"`)
            break
          }
          from = i + part.length
        }
      }
    }
    for (const [k, v] of Object.entries(node)) {
      if (NON_VISIBLE.has(k)) continue
      visit(v, `${at}.${k}`, facts2, ui2, file)
    }
  }

  for (const file of modules) {
    const mod = await import(pathToFileURL(file))
    const name = path.basename(file, '.js')
    if (name === 'constants') continue // constants are values, not copy; scanned as text below
    for (const [exp, value] of Object.entries(mod)) {
      if (/_IDS$|^ALLOWED_/.test(exp)) continue
      visit(value, `${name}.${exp}`, [], false, file)
    }
  }

  // “Onto what’s next.” exactly once in the content (with the curly apostrophe: EB Garamond's straight one is a tick)
  const closers = visible.filter((v) => v.text.includes('Onto what’s next.'))
  if (closers.length !== 1) err(`"Onto what’s next." must appear exactly once in content; found ${closers.length}`)

  // Banned words in content strings.
  for (const v of visible) {
    for (const re of BANNED) if (re.test(v.text)) err(`${v.at}: banned word ${re} in "${v.text.slice(0, 70)}"`)
    if (SMALL_NEAR.test(v.text)) err(`${v.at}: "small" next to Esvo, company or team in "${v.text.slice(0, 70)}" (never call Esvo small)`)
  }

  // ---------- 5, 6, 7, 10 to 16: every source text file ----------
  const textExts = ['.js', '.jsx', '.mjs', '.css', '.html', '.svg', '.txt', '.xml', '.json', '.md']
  const files = [
    ...walk(path.join(ROOT, 'src'), { exts: textExts, skip: ['src/assets/fonts'] }),
    ...walk(path.join(ROOT, 'public'), { exts: textExts }),
    path.join(ROOT, 'index.html'),
  ].filter((f) => existsSync(f))

  const siteCss = readFileSync(path.join(ROOT, 'src/site/site.css'), 'utf8')
  const tokens = readTokens(siteCss)
  const tokenHex = new Set(Object.values(tokens).map((h) => h.toUpperCase()))
  const tokenRgb = new Set(Object.values(tokens).map((h) => hexToRgb(h).join(',')))

  const CUT_EFFECTS = [
    { re: /\bscan-?lines?\b/i, name: 'scanlines' },
    { re: /\bglitch/i, name: 'glitch' },
    { re: /chromatic[- ]aberration/i, name: 'chromatic aberration' },
    { re: /feTurbulence|feDisplacementMap/, name: 'SVG noise or displacement' },
    { re: /corner-shape\s*:/, name: 'chamfered corners' },
    { re: /cursor\s*:\s*url\(/, name: 'cursor replacement' },
    { re: /mix-blend-mode\s*:/, name: 'mix-blend-mode (the grain is a plain tile)' },
    { re: /\bmatrix rain\b|katakana|\bscanline\b|\bnetrunner\b|\bjack in\b|access granted|initializing/i, name: 'cringe-list vocabulary' },
  ]
  // the Still Air cringe list, in the stylesheet
  const CSS_CRINGE = [
    [/conic-gradient/i, 'a conic gradient'],
    [/background-clip\s*:\s*text/i, 'gradient text'],
    [/cursor\s*:\s*none/i, 'a hidden cursor'],
    [/text-transform\s*:\s*uppercase/i, 'uppercase text'],
    [/prefers-color-scheme/i, 'a dark-mode rule (light only)'],
    [/font-style\s*:\s*italic/i, 'italics'],
    [/:\s*[^;{}]*\b\d*\.?\d+ch\b/, 'a ch measure (it re-wraps when the font arrives; use em)'],
  ]
  const BANNED_IMPORTS = /from\s+['"](three(\/[\w./-]+)?|@react-three\/[\w-]+|framer-motion|motion\/react|firebase(\/[\w-]+)?|react-router(-dom)?)['"]|import\(\s*['"](three|@react-three|framer-motion|firebase|react-router)/
  let backdropRules = 0

  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    const r = rel(file)
    const isCode = /\.(js|jsx|mjs|css|html|svg)$/.test(file)

    const dash = text.match(new RegExp(DASH_RE.source, 'g'))
    if (dash) {
      const i = text.search(DASH_RE)
      err(`${r}:${where(text, i)}: en or em dash (${dash.length} in file)`)
    }

    // 16: the wrong LinkedIn slug, anywhere in src, public or index.html
    {
      const m = text.match(WRONG_LINKEDIN_RE)
      if (m) err(`${r}:${where(text, m.index)}: the wrong LinkedIn slug; his profile is ${LINKEDIN_OK}`)
    }

    if (r.startsWith('src/') && !r.startsWith('src/content/')) {
      for (const re of BANNED) {
        const m = text.match(re)
        if (m) err(`${r}:${where(text, m.index)}: banned word "${m[0]}"`)
      }
      const small = text.match(SMALL_NEAR)
      if (small) err(`${r}:${where(text, small.index)}: "small" next to Esvo, company or team ("${small[0]}")`)
    }

    if (deny) {
      for (const term of deny) {
        const m = text.match(termRegex(term))
        if (m) err(`${r}:${where(text, m.index)}: denylist term (see ${DENYLIST_PATH})`)
      }
    }
    for (const sh of shapes) {
      const m = text.match(sh.re)
      if (m) err(`${r}:${where(text, m.index)}: ${sh.name}`)
    }

    // 8: the age comes from one constant (Ayro asked for it, Thu Oct 15, 2026), so a birthday is a
    // one-line change; a spelled-out age anywhere else in src goes stale unseen
    if (r.startsWith('src/') && r !== 'src/content/constants.js') {
      const m = text.match(/\btwenty\b|\b\d{2} years\b|\b\d{2}[ -]year[ -]old\b|\bI['’]?m \d{2}\b|\bI am \d{2}\b/i)
      if (m) err(`${r}:${where(text, m.index)}: an age ("${m[0]}"); read it from AGE in src/content/constants.js`)
    }

    if (isCode && r.startsWith('src/')) {
      for (const m of text.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![\w-])/g)) {
        const hex = m[0].length === 4 ? '#' + [...m[0].slice(1)].map((c) => c + c).join('') : m[0]
        if (!tokenHex.has(hex.toUpperCase())) err(`${r}:${where(text, m.index)}: off-palette color ${m[0]} (use a token)`)
      }
      for (const m of text.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/g)) {
        const c = `${m[1]},${m[2]},${m[3]}`
        if (!tokenRgb.has(c) && c !== '255,255,255') err(`${r}:${where(text, m.index)}: off-palette color ${m[0]})`)
      }
      for (const c of CUT_EFFECTS) {
        const m = text.match(c.re)
        if (m) err(`${r}:${where(text, m.index)}: cut effect, ${c.name}`)
      }

      // Comments may name what is banned; code may not. Positions stay put.
      const code = text
        .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
        .replace(/(^|\s)\/\/.*$/gm, (c) => c.replace(/[^\n]/g, ' '))

      // 12: one glass rule, the nav once scrolled (with its -webkit- twin); never from a script
      if (r.endsWith('.css')) {
        for (const m of code.matchAll(/([^{}]*)\{([^{}]*)\}/g)) if (/(^|[\s;{])backdrop-filter\s*:/.test(m[2])) backdropRules++
      } else {
        const m = code.match(/backdrop-filter|backdropFilter/)
        if (m) err(`${r}:${where(text, m.index)}: backdrop-filter from a script`)
      }

      // 13: no monospace face ships
      {
        const m = code.match(/\bmonospace\b|\bfont-mono\b|ui-monospace|var\(--mono\)|<(code|kbd|samp|pre)[\s>]/)
        if (m) err(`${r}:${where(text, m.index)}: monospace (${m[0].trim()}); no monospace face ships`)
      }

      // 11: the removed dependencies, never imported
      const imp = code.match(BANNED_IMPORTS)
      if (imp) err(`${r}:${where(text, imp.index)}: removed dependency imported (${imp[0]})`)

      // 15: nothing reads the pointer or takes over the scroll; no style attributes (CSP), no HTML sinks
      if (/\.(js|jsx|mjs)$/.test(r)) {
        const listener = code.match(/\b(mousemove|pointermove|wheel|touchmove)\b/i)
        if (listener) err(`${r}:${where(text, listener.index)}: "${listener[1]}": no pointer followers and no scroll hijacking`)
        const styleAttr = code.match(/\bstyle\s*=\s*[{"']/)
        if (styleAttr) err(`${r}:${where(text, styleAttr.index)}: a style attribute (the CSP allows no inline style); use a class`)
        const sink = code.match(/dangerouslySetInnerHTML|\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML|document\.write/)
        if (sink) err(`${r}:${where(text, sink.index)}: an HTML string sink (Trusted Types forbids it)`)
      }

      if (r.endsWith('.css')) {
        // 14: the light moves; the material never animates
        for (const m of text.matchAll(/@keyframes\s+[\w-]+\s*\{([\s\S]*?\})\s*\}/g)) {
          const pr = m[1].match(/(^|[\s;{])(-webkit-)?(backdrop-filter|box-shadow|filter)\s*:/)
          if (pr) err(`${r}:${where(text, m.index)}: a keyframe animates ${pr[3]}`)
        }
        for (const m of text.matchAll(/transition(-property)?\s*:([^;]*)/g)) {
          const pr = m[2].match(/\b(backdrop-filter|box-shadow|filter)\b/)
          if (pr) err(`${r}:${where(text, m.index)}: a transition animates ${pr[1]}`)
        }
        // 15: the cringe list in the stylesheet, and no text under 13px (font-size and clamp's floor)
        code.split('\n').forEach((line, i) => {
          for (const [re, why] of CSS_CRINGE) if (re.test(line)) err(`${r}:${i + 1}: ${why}`)
          for (const d of line.matchAll(/font(?:-size)?\s*:\s*([^;}]+)/g)) {
            const hit = d[1].match(/clamp\(\s*([\d.]+)(px|rem|em)/) ?? d[1].match(/(?:^|[\s/])([\d.]+)(px|rem|em)\b/)
            if (!hit) continue
            const px = hit[2] === 'px' ? +hit[1] : +hit[1] * 16
            if (px < 13) err(`${r}:${i + 1}: font size ${hit[1]}${hit[2]} is under the 13px floor`)
          }
        })
      }
    }
  }
  if (backdropRules > 1) err(`src: backdrop-filter in ${backdropRules} rules; exactly one (the nav once scrolled) is allowed`)

  // ---------- 16: the real profile is the one constant ----------
  {
    const constants = readFileSync(path.join(ROOT, 'src/content/constants.js'), 'utf8')
    if (!constants.includes(`LINKEDIN = '${LINKEDIN_OK}'`)) err(`src/content/constants.js: LINKEDIN must be '${LINKEDIN_OK}'`)
  }

  // ---------- 17: the page in step: the name's lines, the light's weather ----------
  {
    const { HERO } = await import(pathToFileURL(path.join(ROOT, 'src/content/identity.js')))
    if (HERO.name.lines.join(' ') !== HERO.name.text) err(`identity.js: the H1 lines "${HERO.name.lines.join(' / ')}" do not join to "${HERO.name.text}"`)
    const { SECTION_IDS } = await import(pathToFileURL(path.join(ROOT, 'src/content/sections.js')))
    const { SECTIONS: WEATHER, ROWS } = await import(pathToFileURL(path.join(ROOT, 'src/lib/field.js')))
    const want = ['top', ...SECTION_IDS]
    if (WEATHER.join() !== want.join()) err(`src/lib/field.js SECTIONS is ${WEATHER.join(', ')}; the page order is ${want.join(', ')}`)
    if (ROWS.length !== WEATHER.length) err(`src/lib/field.js has ${ROWS.length} weather rows for ${WEATHER.length} sections`)
  }

  // ---------- 9: palette contrast, every ink on every ground it can sit on ----------
  const pairs = []
  {
    const derived = DERIVED_GROUNDS(tokens)
    const colorOf = (name) => (derived[name] ? derived[name] : tokens[name] ? hexToRgb(tokens[name]) : null)
    for (const rule of CONTRAST_RULES) {
      const fg = colorOf(rule.fg)
      const bg = colorOf(rule.bg)
      if (!fg || !bg) {
        err(`contrast: token --${!fg ? rule.fg : rule.bg} missing from :root in src/site/site.css`)
        continue
      }
      const ratio = contrast(fg, bg)
      pairs.push({ ...rule, ratio })
      if (ratio < rule.min) err(`contrast: --${rule.fg} on ${rule.bg} is ${ratio.toFixed(2)}, needs ${rule.min} (${rule.kind})`)
    }
  }

  // ---------- 9: links take their surface's ink, so they are measured with it ----------
  {
    const block = siteCss.match(/(^|\n)a\{([^}]*)\}/)
    const color = block?.[2].match(/(^|[\s;])color\s*:\s*([^;]+)/)?.[2].trim()
    if (!color) err('contrast: src/site/site.css has no `a{color:...}` rule for links')
    else if (color !== 'inherit') err(`contrast: links are ${color} (site.css); they must inherit their surface's ink`)
  }

  if (!quiet) {
    for (const w of warnings) console.warn(`check-content: warning: ${w}`)
    if (errors.length) {
      console.error(`check-content: ${errors.length} error(s)`)
      for (const e of errors) console.error(`  ${e}`)
    } else {
      console.log(
        `check-content: ok (${visible.length} strings, ${ids.size} ids, ${files.length} files, ${pairs.length} contrast pairs, lowest ${Math.min(...pairs.map((p) => p.ratio)).toFixed(2)})`,
      )
    }
  }
  return { errors, warnings, pairs, strings: visible.length }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { errors } = await checkContent()
  process.exit(errors.length ? 1 : 0)
}
