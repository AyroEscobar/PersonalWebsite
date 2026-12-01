/*
  The v6 "Still Air" page: dawn on the horizon behind his name, the two ventures he builds, a dense list
  of background, contact, and a one-line footer. Every word comes from src/content/*. No style attributes
  anywhere: the live values (the light) are set by src/site/effects.js through a canvas.
*/
import { useEffect, useRef, useState } from 'react'
import { BACKGROUND } from '../content/background.js'
import { EMAIL, REPO } from '../content/constants.js'
import { HERO, SKIP } from '../content/identity.js'
import { CHROME, FOOTER, NOT_FOUND } from '../content/meta.js'
import { PROJECTS, WORK } from '../content/projects.js'
import { SECTIONS, headingId } from '../content/sections.js'
import { CONTACT } from '../content/signal.js'
import { Arrow, ArrowOut } from './icons.jsx'
import { FAR, NEAR } from './ridges.js'

const YEAR = __BUILD_DATE__.slice(0, 4)
const OUT = { target: '_blank', rel: 'noopener noreferrer' }

/** The light: a still CSS picture, a 128 pixel canvas that drifts it after hydration, the haze that lifts
 *  once on load (pure CSS) and the grain. Decorative, fixed behind everything. */
export function Field() {
  return (
    <div className="field" aria-hidden="true">
      <canvas className="field-c" />
      <div className="field-haze" />
    </div>
  )
}

/** The two ridgelines, each its own SVG (the far one taller), filled with a gradient that fades to
 *  nothing at the horizon line so they dissolve into the valley mist. The stop colors come from site.css,
 *  which from 760px also holds each crest's tone further down (the middle stop's opacity). */
function Ridges() {
  return (
    <>
      <svg className="ridge ridge-far" viewBox="0 0 4800 200" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="rg-far" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="200">
            <stop className="sf" offset="0" stopOpacity="1" />
            <stop className="sf" offset=".6" stopOpacity=".7" />
            <stop className="sf" offset="1" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path fill="url(#rg-far)" d={FAR} />
      </svg>
      <svg className="ridge ridge-near" viewBox="0 0 4800 200" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="rg-near" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="200">
            <stop className="sn" offset="0" stopOpacity="1" />
            <stop className="sn" offset=".75" stopOpacity=".6" />
            <stop className="sn" offset="1" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path fill="url(#rg-near)" d={NEAR} />
      </svg>
    </>
  )
}

export function Nav({ home = true }) {
  return (
    <header className="nav" id="nav">
      <a className="skip" href="#main">{SKIP.text}</a>
      <div className="wrap nav-in">
        <a className="mark" href={home ? '#top' : '/'} aria-label={CHROME.markLabel.text}>{HERO.name.text}</a>
        <nav className="links" aria-label={CHROME.mainNav.text}>
          {SECTIONS.map((s) => <a key={s.id} className="tl" href={home ? `#${s.id}` : `/#${s.id}`}>{s.label.text}</a>)}
        </nav>
      </div>
    </header>
  )
}

function Hero() {
  const h = HERO
  return (
    <section className="hero" id="top" aria-labelledby="top-h">
      <Ridges />
      <div className="wrap hcopy">
        <h1 className="h1" id="top-h">
          {h.name.lines.map((line, i) => <span key={line} className={`l l${i + 1}`}>{i > 0 ? ` ${line}` : line}</span>)}
        </h1>
        <div className="hside">
          <p className="sub">{h.sub.lines.map((line, i) => <span key={line}>{i > 0 ? ` ${line}` : line}</span>)}</p>
          <p className="hlinks">
            <a className="tl go" href={h.email.href}>{h.email.label}<Arrow /></a>
            <a className="tl go out" href={h.linkedin.href} {...OUT}>{h.linkedin.label}<ArrowOut /></a>
          </p>
        </div>
      </div>
      <div className="wrap horizon">
        <div className="hz" aria-hidden="true" />
        <ul className="notes">
          <li>{h.notePlace.text}</li>
          <li>{h.noteSchool.text}</li>
        </ul>
      </div>
    </section>
  )
}

function Work() {
  return (
    <section className="band work" id="work" aria-labelledby={headingId('work')}>
      <div className="wrap">
        <h2 className="label rv" id={headingId('work')}>{WORK.title.text}</h2>
        <ul className="projects">
          {PROJECTS.map((p) => (
            <li key={p.id} className="pj">
              <h3>{p.name}</h3>
              <p className="label role">{p.role}</p>
              <div className="pj-body">
                <p className="line">{p.line}</p>
                <p className="blurb">{p.blurb}</p>
                <a className="tl go out" href={p.href} {...OUT}>{p.link}<ArrowOut /></a>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Background() {
  const b = BACKGROUND
  return (
    <section className="band bg" id="background" aria-labelledby={headingId('background')}>
      <div className="wrap">
        <h2 className="label rv" id={headingId('background')}>{b.label.text}</h2>
        <ul className="cv">
          {b.roles.map((r) => (
            <li key={r.id}>
              <span className="co">{r.org}</span>
              <span className="ro">{r.role}</span>
              <span className="dt">{r.dates}</span>
            </li>
          ))}
        </ul>
        <p className="cvnote">{b.note.text}</p>
      </div>
    </section>
  )
}

function CopyEmail() {
  const c = CONTACT
  const [copied, setCopied] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(EMAIL)
    } catch {
      return
    }
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 2400)
  }
  return (
    <>
      <button className="tl copy" type="button" onClick={onCopy}>
        <span key={copied ? 'done' : 'idle'}>{copied ? c.copied.text : c.copy.text}</span>
        <span className="sr">{c.copyRest.text}</span>
      </button>
      <p className="sr" role="status">{copied ? c.copiedStatus.text : ''}</p>
    </>
  )
}

function Contact() {
  const c = CONTACT
  return (
    <section className="band close" id="contact" aria-labelledby={headingId('contact')}>
      <div className="wrap">
        <div className="rv">
          <h2 id={headingId('contact')}>{c.title.text}</h2>
          <p className="lead">{c.sub.text}</p>
        </div>
        <a className="tl mail" href={c.email.mailto}>{c.email.text}</a>
        <div className="acts">
          <CopyEmail />
          {c.channels.map((ch) => <a key={ch.id} className="tl go out" href={ch.href} {...OUT}>{ch.label}<ArrowOut /></a>)}
        </div>
      </div>
    </section>
  )
}

export function Footer() {
  const f = FOOTER
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="hz rest" aria-hidden="true" />
        <div className="fline">
          <p>{f.copyright.text.replace('{year}', YEAR)}</p>
          <p>{f.closer.text}</p>
          <a className="tl" href={REPO} {...OUT}>{f.source.text}</a>
        </div>
      </div>
    </footer>
  )
}

export function Home() {
  return (
    <>
      <Field />
      <Nav />
      <main id="main">
        <Hero />
        <Work />
        <Background />
        <Contact />
      </main>
      <Footer />
    </>
  )
}

export function NotFound() {
  const n = NOT_FOUND
  return (
    <>
      <Field />
      <Nav home={false} />
      <main id="main" className="nf">
        <div className="wrap">
          <h1>{n.h1.text}</h1>
          <p className="sub">{n.line.text}</p>
          <a className="tl go" href="/">{n.home.text}<Arrow /></a>
        </div>
      </main>
      <Footer />
    </>
  )
}
