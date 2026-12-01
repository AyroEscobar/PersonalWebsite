#!/usr/bin/env node
/*
  budget. Runs after every build on dist, gzip -9. Fails the build when a budget is blown or something
  banned ships. Measured, never assumed. The v6 "Still Air" budgets:

    entry JS (entry + static imports)    80 KB gz   React and React DOM are most of it
    own effects code (effects + field)    4 KB gz   bundled and minified on its own
    CSS                                  12 KB gz
    HTML for / (the CSS is inlined)      40 KB gz
    fonts                                 one file, Albert Sans, 40 KB, the one preload
    the grain tile                       12 KB      dist/img holds nothing else
    the share image                      60 KB      og.jpg, 1200 by 630
    first-load images                    40 KB      the grain; the page has no <img>
    initial transfer                    200 KB      html (with its css), entry, the font, the grain, the favicon
    three, R3F, Firebase, Mapbox, framer-motion, react-router, a React development build, third-party
    requests, media files: zero

  Usage: node scripts/budget.mjs [--json]   Writes .build/budget.json.
  QA imports measure() for its bundle report.
*/
import { existsSync, readFileSync, statSync, mkdirSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { walk } from './lib/rules.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST = path.join(ROOT, 'dist')
const KB = 1024

export const BUDGETS = {
  entryJs: 80 * KB,
  effects: 4 * KB,
  css: 12 * KB,
  html: 40 * KB,
  fonts: 40 * KB,
  fontFiles: 1,
  grain: 12 * KB,
  og: 60 * KB,
  images: 40 * KB,
  initial: 200 * KB,
}

const gz = (buf) => gzipSync(buf, { level: 9 }).length

/** Width and height from a JPEG's first start-of-frame marker. */
function jpegSize(b) {
  for (let i = 2; i < b.length - 9; ) {
    if (b[i] !== 0xff) return { w: 0, h: 0 }
    const marker = b[i + 1]
    if (marker >= 0xc0 && marker <= 0xc3) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) }
    i += 2 + b.readUInt16BE(i + 2)
  }
  return { w: 0, h: 0 }
}
const fileGz = (p) => gz(readFileSync(p))
const raw = (p) => statSync(p).size

function readManifest() {
  for (const p of [path.join(DIST, '.vite/manifest.json'), path.join(ROOT, '.build/manifest.json')]) {
    if (existsSync(p)) return JSON.parse(readFileSync(p, 'utf8'))
  }
  throw new Error('budget: no Vite manifest (dist/.vite/manifest.json or .build/manifest.json). Build first.')
}

/** The effects code alone (src/site/effects.js with src/lib/field.js), bundled and minified by esbuild,
 *  which Vite always installs. */
async function effectsBytes() {
  const { build } = await import('esbuild')
  const out = await build({ entryPoints: [path.join(ROOT, 'src/site/effects.js')], bundle: true, minify: true, format: 'esm', write: false, logLevel: 'silent' })
  return gz(Buffer.from(out.outputFiles.map((f) => f.text).join('')))
}

export async function measure() {
  if (!existsSync(path.join(DIST, 'index.html'))) throw new Error('budget: dist/index.html missing. Build first.')
  const manifest = readManifest()
  const rows = []
  const fails = []
  const add = (group, name, bytes, budget, extra = {}) => {
    const row = { group, name, gz: bytes, budget, ok: budget == null || bytes <= budget, ...extra }
    rows.push(row)
    if (!row.ok) fails.push(`${group} ${name}: ${(bytes / KB).toFixed(1)} KB over ${(budget / KB).toFixed(0)} KB`)
    return row
  }

  // Entry: index.html's chunk and everything it statically imports. There are no lazy chunks.
  const entryKey = Object.keys(manifest).find((k) => manifest[k].isEntry)
  const entryFiles = new Set()
  const visit = (key) => {
    const c = manifest[key]
    if (!c || entryFiles.has(c.file)) return
    entryFiles.add(c.file)
    for (const imp of c.imports || []) visit(imp)
  }
  visit(entryKey)
  let entryGz = 0
  for (const f of entryFiles) entryGz += fileGz(path.join(DIST, f))
  add('js', `entry (${entryFiles.size} file${entryFiles.size > 1 ? 's' : ''})`, entryGz, BUDGETS.entryJs, { files: [...entryFiles] })
  const lazy = Object.values(manifest).filter((c) => c.isDynamicEntry)
  if (lazy.length) fails.push(`lazy chunks: ${lazy.map((c) => c.file).join(', ')} (the page has none)`)
  try {
    add('js', 'own effects code (effects + field)', await effectsBytes(), BUDGETS.effects)
  } catch (e) {
    fails.push(`could not bundle src/site/effects.js to measure it: ${e.message}`)
  }

  // CSS: every stylesheet in dist.
  const allCss = walk(path.join(DIST, 'assets'), { exts: ['.css'] })
  add('css', `css (${allCss.length} file${allCss.length === 1 ? '' : 's'})`, allCss.reduce((s, f) => s + fileGz(f), 0), BUDGETS.css)

  // HTML (the CSS is inlined into it).
  const indexHtml = readFileSync(path.join(DIST, 'index.html'), 'utf8')
  const htmlGz = gz(Buffer.from(indexHtml))
  add('html', 'index.html', htmlGz, BUDGETS.html)
  if (existsSync(path.join(DIST, '404.html'))) add('html', '404.html', fileGz(path.join(DIST, '404.html')), BUDGETS.html)

  // Fonts: exactly one file, Albert Sans, preloaded once.
  const preloads = [...indexHtml.matchAll(/<link rel="preload" href="\/([^"]+\.woff2)"/g)].map((m) => m[1])
  const allFonts = walk(path.join(DIST, 'assets'), { exts: ['.woff2', '.woff', '.ttf', '.otf'] })
  add('fonts', `${allFonts.length} font file(s)`, allFonts.reduce((s, f) => s + raw(f), 0), BUDGETS.fonts, { files: allFonts.map((f) => path.basename(f)) })
  if (allFonts.length !== BUDGETS.fontFiles) fails.push(`fonts: ${allFonts.length} font files in dist; exactly one (Albert Sans) ships`)
  for (const f of allFonts) if (!/\/albert-sans-latin-wght-normal-[\w-]+\.woff2$/.test(f)) fails.push(`fonts: unexpected font file ${path.basename(f)}`)
  if (preloads.length !== 1 || !/albert-sans-latin-wght-normal/.test(preloads[0] || '')) fails.push(`fonts: expected exactly one preload, Albert Sans; found ${preloads.join(', ') || 'none'}`)

  // Images: the grain tile is the only image the page paints; the share image and the icons sit beside it.
  const imgDir = walk(path.join(DIST, 'img'))
  if (imgDir.length !== 1 || path.basename(imgDir[0] || '') !== 'grain.png') fails.push(`dist/img must hold only grain.png, found ${imgDir.map((f) => path.relative(DIST, f)).join(', ') || 'nothing'}`)
  const grain = path.join(DIST, 'img/grain.png')
  if (existsSync(grain)) add('images', 'grain.png', raw(grain), BUDGETS.grain)
  const og = path.join(DIST, 'og.jpg')
  if (!existsSync(og)) fails.push('dist/og.jpg is missing (npm run og)')
  else {
    const { w, h } = jpegSize(readFileSync(og))
    add('images', `og.jpg (${w}x${h})`, raw(og), BUDGETS.og)
    if (w !== 1200 || h !== 630) fails.push(`og.jpg is ${w}x${h}; the share image is 1200 by 630`)
  }
  const cssText = allCss.map((f) => readFileSync(f, 'utf8')).join('\n') + indexHtml
  const firstImgs = new Set([...cssText.matchAll(/url\(\s*["']?\/([^"')]+\.(?:png|svg|webp|avif|jpe?g))/g)].map((m) => m[1]))
  for (const m of indexHtml.matchAll(/<img\b[^>]*\ssrc="\/([^"]+)"/g)) firstImgs.add(m[1])
  const imgBytes = [...firstImgs].reduce((s, f) => s + (existsSync(path.join(DIST, f)) ? raw(path.join(DIST, f)) : (fails.push(`first-load image /${f} is not in dist`), 0)), 0)
  add('images', `first-load images (${firstImgs.size})`, imgBytes, BUDGETS.images)

  // Initial transfer: html (with its css), the entry, the font, the first-load images, the favicon.
  const initial =
    htmlGz +
    entryGz +
    allFonts.reduce((s, f) => s + raw(f), 0) +
    imgBytes +
    (existsSync(path.join(DIST, 'favicon.svg')) ? fileGz(path.join(DIST, 'favicon.svg')) : 0)
  add('total', 'initial transfer', initial, BUDGETS.initial)

  // Banned content in dist.
  const jsFiles = walk(DIST, { exts: ['.js'] })
  const htmlFiles = walk(DIST, { exts: ['.html'] })
  const BANNED = [
    { re: /WebGLRenderer|three\.module|ShaderChunk/, name: 'three.js' },
    { re: /@react-three|useFrame\(/, name: 'react-three-fiber' },
    { re: /firestore|firebaseapp|initializeApp\(/i, name: 'Firebase' },
    { re: /mapbox/i, name: 'Mapbox' },
    { re: /framer-motion|motion\.div/, name: 'framer-motion' },
    { re: /react-router|createBrowserRouter/, name: 'react-router' },
    { re: /validateDOMNesting|In HTML, %s cannot be a/, name: 'React development build' },
  ]
  for (const f of [...jsFiles, ...htmlFiles]) {
    const text = readFileSync(f, 'utf8')
    for (const b of BANNED) if (b.re.test(text)) fails.push(`banned in dist: ${b.name} in ${path.relative(DIST, f)}`)
  }
  for (const f of walk(DIST, { exts: ['.mp3', '.wav', '.mp4', '.mov', '.ogg', '.m4a', '.webm', '.glb', '.gltf', '.lottie'] })) fails.push(`media file in dist: ${path.relative(DIST, f)}`)

  // Third-party resources: anything the browser would fetch from another origin.
  const third = []
  for (const f of htmlFiles) {
    const t = readFileSync(f, 'utf8')
    for (const m of t.matchAll(/<(script|link|img|source|iframe|video|audio)\b[^>]*\b(src|href|srcset)="(https?:)?\/\/[^"]+"[^>]*>/g)) {
      if (!/rel="canonical"/.test(m[0])) third.push(`${path.relative(DIST, f)}: ${m[0].slice(0, 100)}`)
    }
  }
  for (const f of allCss) {
    const t = readFileSync(f, 'utf8')
    for (const m of t.matchAll(/url\(\s*['"]?(https?:)?\/\/[^)]+\)|@import\s+url\(\s*['"]?https?:/g)) third.push(`${path.relative(DIST, f)}: ${m[0].slice(0, 100)}`)
  }
  for (const f of jsFiles) {
    const t = readFileSync(f, 'utf8')
    for (const m of t.matchAll(/(fetch|import|sendBeacon|EventSource|WebSocket)\(\s*[`'"](https?:|wss?:)?\/\/[^`'"]+/g)) third.push(`${path.relative(DIST, f)}: ${m[0].slice(0, 100)}`)
  }
  for (const t of third) fails.push(`third-party resource: ${t}`)

  return { rows, fails, entryFiles: [...entryFiles], preloads, initial, budgets: BUDGETS }
}

export function printTable({ rows, fails }) {
  const pad = (s, n) => String(s).padEnd(n)
  console.log('budget:')
  for (const r of rows) {
    const b = r.budget == null ? '' : `/ ${(r.budget / KB).toFixed(0)} KB`
    console.log(`  ${r.ok ? 'ok  ' : 'FAIL'} ${pad(r.group, 7)} ${pad(r.name, 40)} ${pad((r.gz / KB).toFixed(1) + ' KB', 10)} ${b}`)
  }
  if (fails.length) {
    console.error(`budget: ${fails.length} failure(s)`)
    for (const f of fails) console.error(`  ${f}`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const result = await measure()
    printTable(result)
    mkdirSync(path.join(ROOT, '.build'), { recursive: true })
    writeFileSync(path.join(ROOT, '.build/budget.json'), JSON.stringify(result, null, 2))
    if (process.argv.includes('--json')) console.log(JSON.stringify(result))
    process.exit(result.fails.length ? 1 : 0)
  } catch (e) {
    console.error(e.message)
    process.exit(1)
  }
}
