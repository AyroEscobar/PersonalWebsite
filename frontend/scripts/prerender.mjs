#!/usr/bin/env node
/*
  prerender. After the client and SSR builds:

    dist/index.html   '/'     full page HTML, so the name and every word paint before any script
    dist/404.html     '/404'  the 404, served with HTTP 404 for unknown paths

  The CSS is inlined into both pages (INLINE_CSS=0 turns it off) because it is small and it is the only
  render-blocking request. Then it hashes every inline <style> (and any inline <script>, there are none
  today) for the CSP and keeps vercel.json in sync: locally it rewrites the hashes and tells you to commit
  them; on CI (VERCEL or CI set) a stale CSP fails the build.

  Also asserts the contract QA relies on: one h1 (his name, by line), the three section h2s, the light
  (.field with its canvas and haze), no <img>, <picture> or <video> (the page has no images), no em or
  en dashes in the HTML.
*/
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST = path.join(ROOT, 'dist')
const INLINE_CSS = process.env.INLINE_CSS !== '0'

async function inlineCss(html) {
  const links = [...html.matchAll(/<link rel="stylesheet"[^>]*href="(\/assets\/[^"]+\.css)"[^>]*>/g)]
  for (const [tag, href] of links) {
    const css = (await readFile(path.join(DIST, href), 'utf8')).replace(/<\/style/gi, '<\\/style')
    html = html.replace(tag, `<style data-href="${href}">${css}</style>`)
  }
  return html
}

const sha = (text) => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`

export async function prerender() {
  const { render } = await import(pathToFileURL(path.join(ROOT, 'dist-ssr/entry-server.js')))
  const { NOT_FOUND } = await import(pathToFileURL(path.join(ROOT, 'src/content/meta.js')))
  const { HERO } = await import(pathToFileURL(path.join(ROOT, 'src/content/identity.js')))
  const { SECTION_IDS, headingId } = await import(pathToFileURL(path.join(ROOT, 'src/content/sections.js')))

  let template = await readFile(path.join(DIST, 'index.html'), 'utf8')
  if (!template.includes('<div id="root"></div>')) throw new Error('prerender: #root placeholder not found in dist/index.html')
  if (INLINE_CSS) template = await inlineCss(template)

  const home = await render('home')
  const notFound = await render('404')

  const homeHtml = template.replace('<div id="root"></div>', `<div id="root">${home}</div>`)
  const nfHtml = template
    .replace('<div id="root"></div>', `<div id="root" data-page="404">${notFound}</div>`)
    .replace(/<title>[^<]*<\/title>/, `<title>${NOT_FOUND.title.text}</title>\n    <meta name="robots" content="noindex" />`)
    .replace(/\s*<link rel="canonical"[^>]*>/, '')
    .replace(/\s*<meta property="og:url"[^>]*>/, '')

  // Contract checks.
  const problems = []
  const h1s = home.match(/<h1[\s>]/g) || []
  if (h1s.length !== 1) problems.push(`home has ${h1s.length} h1 elements, needs exactly 1`)
  const lines = HERO.name.lines.map((l, i) => `<span class="l l${i + 1}">${i > 0 ? ' ' : ''}${l}</span>`).join('')
  if (!home.includes(`<h1 class="h1" id="top-h">${lines}</h1>`)) problems.push(`the h1 is not his name in the lines ${HERO.name.lines.join(' / ')}`)
  for (const id of SECTION_IDS) {
    if (!new RegExp(`<section[^>]*id="${id}"`).test(home)) problems.push(`home is missing <section id="${id}">`)
    if (!new RegExp(`<h2[^>]*id="${headingId(id)}"`).test(home)) problems.push(`home is missing <h2 id="${headingId(id)}">`)
  }
  const h2s = home.match(/<h2[\s>]/g) || []
  if (h2s.length !== SECTION_IDS.length) problems.push(`home has ${h2s.length} h2 elements, needs exactly ${SECTION_IDS.length}`)
  for (const [name, html] of [['home', home], ['404', notFound]]) {
    if (!html.includes('<div class="field" aria-hidden="true"><canvas class="field-c"></canvas><div class="field-haze"></div></div>')) problems.push(`${name}: the light (.field with its canvas and haze) is missing`)
    for (const tag of ['img', 'picture', 'video', 'audio', 'iframe']) if (new RegExp(`<${tag}\\b`).test(html)) problems.push(`${name} contains a <${tag}> (the page has no images or media)`)
  }
  if (!/<h1[\s>]/.test(notFound)) problems.push('404 has no h1')
  for (const [name, html] of [['index.html', homeHtml], ['404.html', nfHtml]]) {
    if (/[–—]/.test(html)) problems.push(`${name} contains an en or em dash`)
  }
  if (problems.length) throw new Error(`prerender:\n  ${problems.join('\n  ')}`)

  await writeFile(path.join(DIST, 'index.html'), homeHtml)
  await writeFile(path.join(DIST, '404.html'), nfHtml)

  const scripts = new Set()
  const styles = new Set()
  for (const html of [homeHtml, nfHtml]) {
    for (const m of html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/g)) scripts.add(sha(m[1]))
    for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) styles.add(sha(m[1]))
  }
  await syncCsp({ scripts: [...scripts].sort(), styles: [...styles].sort() })
  return { homeBytes: Buffer.byteLength(homeHtml), notFoundBytes: Buffer.byteLength(nfHtml), scripts: [...scripts], styles: [...styles] }
}

/** vercel.json's CSP carries exactly the hashes of the inline style (and any inline script). */
async function syncCsp({ scripts, styles }) {
  const file = path.join(ROOT, 'vercel.json')
  const raw = await readFile(file, 'utf8')
  const config = JSON.parse(raw)
  let csp
  for (const block of config.headers || []) {
    for (const h of block.headers || []) if (h.key === 'Content-Security-Policy') csp = h
  }
  if (!csp) throw new Error('prerender: vercel.json has no Content-Security-Policy header')
  const want = {
    'script-src': `script-src 'self'${scripts.length ? ' ' + scripts.join(' ') : ''}`,
    'style-src': `style-src 'self'${styles.length ? ' ' + styles.join(' ') : ''}`,
  }
  let value = csp.value
  const stale = []
  for (const [dir, line] of Object.entries(want)) {
    const have = (value.match(new RegExp(`${dir}[^;]*`)) || [''])[0].trim()
    if (have === line) continue
    stale.push(`  have: ${have || '(none)'}\n  want: ${line}`)
    value = have ? value.replace(new RegExp(`${dir}[^;]*`), line) : `${value}; ${line}`
  }
  if (!stale.length) return
  if (process.env.VERCEL || process.env.CI) {
    throw new Error(`prerender: vercel.json CSP is stale.\n${stale.join('\n')}\n  Run \`npm run build\` locally and commit vercel.json.`)
  }
  csp.value = value
  await writeFile(file, JSON.stringify(config, null, 2) + '\n')
  console.warn(`prerender: updated the CSP hashes in vercel.json. Commit it.\n${stale.join('\n')}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  prerender()
    .then((r) => console.log(`prerender: index.html ${r.homeBytes} B, 404.html ${r.notFoundBytes} B, ${r.styles.length} inline style hash(es)`))
    .catch((e) => {
      console.error(e.message)
      process.exit(1)
    })
}
