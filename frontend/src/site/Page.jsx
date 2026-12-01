/*
  The v6 "Still Air" page: a field of soft daylight behind the name, what he builds now (Esvo
  Technologies and Viaere), one line of background, contact, and the footer. Every word comes from
  src/content/*. No style attributes anywhere: the live values (the light) are set by src/site/effects.js
  through a canvas.
*/
import { useEffect, useRef, useState } from 'react'
import { BACKGROUND } from '../content/background.js'
import { EMAIL, GITHUB, LINKEDIN, REPO } from '../content/constants.js'
import { HERO, SKIP } from '../content/identity.js'
import { CHROME, FOOTER, NOT_FOUND } from '../content/meta.js'
import { PROJECTS, WORK } from '../content/projects.js'
import { SECTIONS, headingId } from '../content/sections.js'
import { CONTACT } from '../content/signal.js'
import { Arrow, ArrowOut } from './icons.jsx'

const YEAR = __BUILD_DATE__.slice(0, 4)
const OUT = { target: '_blank', rel: 'noopener noreferrer' }
const MAILTO = `mailto:${EMAIL}`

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
      <div className="wrap hcopy">
        <h1 className="h1" id="top-h">
          {h.name.lines.map((line, i) => <span key={line} className={`l l${i + 1}`}>{i > 0 ? ` ${line}` : line}</span>)}
        </h1>
        <div className="hside">
          <p className="sub">{h.sub.lines.map((line, i) => <span key={line}>{i > 0 ? ` ${line}` : line}</span>)}</p>
          <div className="ctas">
            <a className="btn pri" href={h.email.href}>{h.email.label}<Arrow /></a>
            <a className="btn sec" href={h.linkedin.href} {...OUT}>{h.linkedin.label}</a>
          </div>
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
              <div className="pj-head">
                <h3>{p.name}</h3>
                <p className="label role">{p.role}</p>
              </div>
              <div className="pj-body">
                <p className="line">{p.line}</p>
                <p className="blurb">{p.blurb}</p>
                <a className="tl out" href={p.href} {...OUT}>{p.link}<ArrowOut /></a>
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
        <h2 className="label" id={headingId('background')}>{b.label.text}</h2>
        <div className="bhead rv">
          <p className="statement">{b.title.text}</p>
          <p className="lead">{b.line.text}</p>
        </div>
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
      <button className="btn sec copy" type="button" onClick={onCopy}>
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
          <p className="lead csub">{c.sub.text}</p>
        </div>
        <div className="pane">
          <p className="label">{c.emailLabel.text}</p>
          <div className="addr">
            <a className="tl mail" href={c.email.mailto}>{c.email.text}</a>
            <CopyEmail />
          </div>
        </div>
        <div className="also">
          {c.channels.map((ch) => <a key={ch.id} className="tl out" href={ch.href} {...OUT}>{ch.label}<ArrowOut /></a>)}
        </div>
      </div>
    </section>
  )
}

export function Footer({ home = true }) {
  const f = FOOTER
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="hz" aria-hidden="true" />
        <div className="frow">
          <div className="fbrand">
            <a className="mark" href={home ? '#top' : '/'} aria-label={CHROME.markLabel.text}>{f.name.text}</a>
            <p>{f.closer.text}</p>
          </div>
          <nav className="fnav" aria-label={f.navLabel.text}>
            {SECTIONS.map((s) => <a key={s.id} className="tl" href={home ? `#${s.id}` : `/#${s.id}`}>{s.label.text}</a>)}
          </nav>
          <div className="fcontact">
            <a className="tl" href={MAILTO}>{EMAIL}</a>
            <a className="tl" href={LINKEDIN} {...OUT}>{CONTACT.channels[0].label}</a>
            <a className="tl" href={GITHUB} {...OUT}>{CONTACT.channels[1].label}</a>
          </div>
        </div>
        <div className="fbase">
          <p>{f.copyright.text.replace('{year}', YEAR)}</p>
          <p>{f.noTracking.text}</p>
          <p><a className="tl" href={REPO} {...OUT}>{f.source.text}</a></p>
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
        <div className="wrap nfcopy">
          <h1>{n.h1.text}</h1>
          <p className="sub">{n.line.text}</p>
          <a className="btn pri" href="/">{n.home.text}<Arrow /></a>
        </div>
      </main>
      <Footer home={false} />
    </>
  )
}
