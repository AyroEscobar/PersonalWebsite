#!/usr/bin/env node
/*
  build (`npm run build`, also what Vercel runs).

    1  force a production build (the live site once shipped React's dev build)
    2  fix BUILD_SHA and BUILD_DATE once, so both builds and the stamp agree
    3  check-content      (fails on unsourced copy, dashes, privacy, banned words, contrast, the cringe list)
    4  unit tests         the light's math (src/lib/field.test.js)
    5  vite build         client, with a manifest
    6  vite build --ssr   src/entry-server.jsx into dist-ssr
    7  prerender          dist/index.html, dist/404.html, the CSP hashes
    8  budget             gzip budgets and banned code
    9  check-dist         the Still Air rules on what ships
   10  tidy               manifest to .build/, dist-ssr removed

  Flags: --skip-check (only for debugging a broken check), --keep-ssr
*/
import { execSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
process.chdir(ROOT)
const args = new Set(process.argv.slice(2))
const t0 = Date.now()
const step = (n) => console.log(`\nbuild: ${n}`)

if (process.env.NODE_ENV && process.env.NODE_ENV !== 'production') {
  console.warn(`build: NODE_ENV was "${process.env.NODE_ENV}" in the environment. Forcing production.`)
}
process.env.NODE_ENV = 'production'

if (!process.env.BUILD_SHA) {
  let sha = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7)
  if (!sha) {
    try {
      sha = execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
    } catch {
      sha = 'dev'
    }
  }
  process.env.BUILD_SHA = sha
}
if (!process.env.BUILD_DATE) process.env.BUILD_DATE = new Date().toISOString().slice(0, 10)
console.log(`build: mode production, sha ${process.env.BUILD_SHA}, date ${process.env.BUILD_DATE}`)

const fail = (msg) => {
  console.error(`\nbuild: FAILED at ${msg}`)
  process.exit(1)
}

// 3, 4
if (!args.has('--skip-check')) {
  step('check-content')
  const { checkContent } = await import('./check-content.mjs')
  const { errors } = await checkContent()
  if (errors.length) fail('check-content')
  step('unit tests')
  const t = spawnSync(process.execPath, ['--test', '--test-reporter=dot', 'src/lib/field.test.js'], { stdio: 'inherit' })
  if (t.status !== 0) fail('unit tests')
}

// 5, 6
const { build } = await import('vite')
step('vite build (client)')
await build({ mode: 'production', logLevel: 'warn' }).catch((e) => fail(`vite client build: ${e.message}`))
step('vite build (ssr)')
await build({
  mode: 'production',
  logLevel: 'warn',
  build: {
    ssr: 'src/entry-server.jsx',
    outDir: 'dist-ssr',
    emptyOutDir: true,
    manifest: false,
    copyPublicDir: false,
    rollupOptions: { output: { entryFileNames: 'entry-server.js' } },
  },
}).catch((e) => fail(`vite ssr build: ${e.message}`))

// 7
step('prerender')
const { prerender } = await import('./prerender.mjs')
const pr = await prerender().catch((e) => fail(e.message))
console.log(`prerender: index.html ${pr.homeBytes} B, 404.html ${pr.notFoundBytes} B, ${pr.styles.length} inline style hash(es), ${pr.scripts.length} inline script hash(es)`)

// 8
step('budget')
const { measure, printTable } = await import('./budget.mjs')
let result
try {
  result = await measure()
} catch (e) {
  fail(e.message)
}
printTable(result)
mkdirSync(path.join(ROOT, '.build'), { recursive: true })
writeFileSync(path.join(ROOT, '.build/budget.json'), JSON.stringify(result, null, 2))

// 9
step('check-dist')
const { checkDist } = await import('./check-dist.mjs')
const dist = checkDist()
for (const n of dist.notes) console.log(`check-dist: ${n}`)
for (const f of dist.fails) console.error(`  ${f}`)
if (!dist.fails.length) console.log('check-dist: ok, index.html and 404.html pass every Still Air rule')

// 10: the manifest is for our scripts, not for visitors.
const manifest = path.join(ROOT, 'dist/.vite/manifest.json')
if (existsSync(manifest)) {
  renameSync(manifest, path.join(ROOT, '.build/manifest.json'))
  rmSync(path.join(ROOT, 'dist/.vite'), { recursive: true, force: true })
}
if (!args.has('--keep-ssr')) rmSync(path.join(ROOT, 'dist-ssr'), { recursive: true, force: true })

if (result.fails.length) fail('budget')
if (dist.fails.length) fail('check-dist')
console.log(`\nbuild: ok in ${((Date.now() - t0) / 1000).toFixed(1)} s`)
