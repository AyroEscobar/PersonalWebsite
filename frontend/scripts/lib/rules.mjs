/*
  The rules the brief and voice.md set, as code (shared by check-content,
  budget and the QA run). Nothing here names a private term: the privacy
  denylist is read from outside the repo (DENYLIST_PATH), because the repo
  is public.
*/
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const HQ = path.join(os.homedir(), 'Desktop/HQ/personal-brand')
export const FACTS_PATH = process.env.FACTS_PATH || path.join(HQ, 'facts.json')
export const DENYLIST_PATH = process.env.DENYLIST_PATH || path.join(HQ, 'denylist.txt')

// U+2013 en dash and U+2014 em dash (plus the figure dash and horizontal bar, same look).
export const DASH_RE = /[‒–—―]/

// voice.md "Don't" list and research components.md 3.6.
export const BANNED = [
  /\bpassionate\b/i,
  /\binnovative\b/i,
  /\bcutting[- ]edge\b/i,
  /\bleverag(e|es|ed|ing)\b/i,
  /\bsynerg(y|ies|istic)\b/i,
  /\bthrilled\b/i,
  /\bprompt engineer(ing)?\b/i,
  /\bexcited to announce\b/i,
  /\bworld[- ]class\b/i,
  /\bgame[- ]chang(er|ing)\b/i,
  /\brockstar\b/i,
  /\bninja\b/i,
  /\bguru\b/i,
  /\bvisionary\b/i,
  /\bdisrupt(ive|ing|or)?\b/i,
  /\bin every direction that matters\b/i,
  /\bnext[- ]gen\b/i,
  /\bseamless(ly)?\b/i,
  /\bunleash\b/i,
  /\bwon\b(?= (at|first|second|third|best|the))/i,
  // the generic hero words (Still Air cringe list item 7)
  /\bunlock(s|ed|ing)?\b/i,
  /\belevat(e|es|ed|ing)\b/i,
  /\bsupercharg(e|es|ed|ing)\b/i,
  /\btransform your\b/i,
]

// Esvo is never called small (Nov 24, 2026): "small" within three words of Esvo, company or team.
export const SMALL_NEAR = /\bsmall\b(?:\W+[\p{L}\p{N}’']+){0,3}?\W+(?:esvo|company|team)\b|\b(?:esvo|company|team)\b(?:\W+[\p{L}\p{N}’']+){0,3}?\W+small\b/iu

// Shapes that must never ship (PLAN.md 12 step 8). Rules that name a term,
// including proximity rules, live in the denylist outside the repo.
export const PRIVATE_SHAPES = [
  { name: 'EIN-shaped number', re: /\b\d{2}-\d{7}\b/ },
  { name: 'phone-shaped number', re: /(?<![\w.])\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/ },
]

export function loadFacts() {
  if (!existsSync(FACTS_PATH)) return null
  const list = JSON.parse(readFileSync(FACTS_PATH, 'utf8'))
  return new Map(list.map((f) => [f.id, f]))
}

/*
  The denylist (outside the repo, DENYLIST_PATH). One term per line, '#'
  comments, groups separated by a blank line.

    a group whose comment says [held] is skipped when ALLOW_HELD=1
    near: <term> | <word>, <word>       a proximity rule: fails when <term>
                                        sits within NEAR_CHARS characters of
                                        any listed word, on either side

  readDenylist() returns { terms, near } (near: [{ name, re }]) or null when
  the file is missing. loadDenylist() returns just the terms.
*/
export const NEAR_CHARS = 80
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function readDenylist() {
  if (!existsSync(DENYLIST_PATH)) return null
  const allowHeld = process.env.ALLOW_HELD === '1'
  const terms = []
  const near = []
  for (const group of readFileSync(DENYLIST_PATH, 'utf8').split(/\n\s*\n/)) {
    const lines = group.split('\n').map((l) => l.trim()).filter(Boolean)
    if (allowHeld && lines.some((l) => l.startsWith('#') && /\[held\]/i.test(l))) continue
    for (const l of lines) {
      if (l.startsWith('#')) continue
      const m = l.match(/^near:\s*(.+?)\s*\|\s*(.+)$/i)
      if (!m) {
        terms.push(l)
        continue
      }
      const words = m[2].split(',').map((w) => w.trim()).filter(Boolean).map(esc).join('|')
      const term = esc(m[1])
      near.push({
        name: `denylist proximity rule ${near.length + 1}`,
        re: new RegExp(`(${words})[\\s\\S]{0,${NEAR_CHARS}}${term}|${term}[\\s\\S]{0,${NEAR_CHARS}}(${words})`),
      })
    }
  }
  return { terms, near }
}

export function loadDenylist() {
  return readDenylist()?.terms ?? null
}

/** Proximity rules from the denylist (empty when the file is missing). */
export function loadNearRules() {
  return readDenylist()?.near ?? []
}

export function termRegex(term) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^\\w])${escaped}([^\\w]|$)`, 'i')
}

/** Recursively list files under dir, skipping node_modules and dotted dirs. */
export function walk(dir, { exts = null, skip = [] } = {}) {
  const out = []
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const p = path.join(dir, name)
    if (skip.some((s) => p.includes(s))) continue
    const st = statSync(p)
    if (st.isDirectory()) out.push(...walk(p, { exts, skip }))
    else if (!exts || exts.includes(path.extname(name).toLowerCase())) out.push(p)
  }
  return out
}

/** Line and column for an index into text. */
export function where(text, index) {
  const before = text.slice(0, index)
  const line = before.split('\n').length
  return `${line}:${index - before.lastIndexOf('\n')}`
}

// ---------- color ----------

export function hexToRgb(hex) {
  let h = hex.replace('#', '')
  if (h.length === 3) h = [...h].map((c) => c + c).join('')
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16))
}

export function luminance([r, g, b]) {
  const f = (v) => {
    v /= 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

export function contrast(a, b) {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (l1 + 0.05) / (l2 + 0.05)
}

/** Hex tokens from the first :root block of src/site/site.css: { pearl: '#F4F6F9', ... } */
export function readTokens(css) {
  const block = css.match(/:root\s*{([\s\S]*?)}/)[1]
  const out = {}
  for (const m of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{3,6})\s*;/g)) out[m[1]] = m[2].toUpperCase()
  return out
}

/** a over b at alpha (sRGB, the way the browser composites). */
export const over = (a, b, alpha) => a.map((v, i) => v * alpha + b[i] * (1 - alpha))

/*
  The wrong LinkedIn slug (Ayro, Sat Oct 17, 2026: /in/ayroescobar/ is his profile; the other one, on his
  resume and his email signature, is wrong and is never published). check-content and the QA static scan
  fail on it anywhere in src, public, index.html or dist.
*/
export const WRONG_LINKEDIN_RE = /ayro-escobar/i
export const LINKEDIN_OK = 'https://www.linkedin.com/in/ayroescobar/'

/*
  Palette pairs (src/site/site.css :root). Grounds: white, pearl, the warm halo, --sky (the darkest sky,
  the top of the dawn; review 1 moved the floor there on purpose), the phone's soft near ridgeline, and
  from 760px the darker near ridgeline (review 3). Text can pass over all of them, so every ink holds its
  floor on each: 7 for the name and headings, 4.5 for body, labels and links, 3 for the focus ring. The
  one exception is ink 3 on the darker ridgeline (4.3:1): the only ink 3 in the hero is the two notes,
  and they sit below the horizon line, where no ridgeline is.
*/
export const DERIVED_GROUNDS = () => ({})
const pair = (fg, bg, min, kind) => ({ fg, bg, min, kind })
export const CONTRAST_RULES = ['white', 'pearl', 'dawn', 'sky', 'ridge-near-soft', 'ridge-near'].flatMap((bg) => [
  pair('ink', bg, 7, 'headings and the name'),
  pair('ink-2', bg, 4.5, 'body and leads'),
  ...(bg === 'ridge-near' ? [] : [pair('ink-3', bg, 4.5, 'labels and notes')]),
  pair('steel', bg, 4.5, 'links on hover and focus'),
  pair('steel', bg, 3, 'the focus ring'),
])
