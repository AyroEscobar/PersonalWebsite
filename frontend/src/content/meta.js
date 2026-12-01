import { item, ui } from './item.js'
import { CANONICAL, GITHUB, LINKEDIN } from './constants.js'

/*
  Head tags, chrome words, the footer and the 404. The Vite plugin in vite.config.js writes the <head>
  from HEAD below, so index.html never holds copy of its own.
*/

export const HEAD = {
  title: item('meta-title', 'Ayro Escobar', ['identity-name']),
  description: item(
    'meta-description',
    'Software engineer, co-founder of Esvo Technologies and Viaere. Computer science at UT Dallas; internships at JPMorgan Chase and RBC Capital Markets.',
    ['identity-role', 'ven-esvo', 'ven-viaere-bio', 'identity-student', 'exp-jpm-2026', 'exp-rbc'],
  ),
  siteName: item('meta-site-name', 'Ayro Escobar', ['identity-name']),
  canonical: CANONICAL,
  // Light only (v6 Still Air): the pearl ground.
  themeColor: '#F4F6F9',
  ogImage: {
    href: `${CANONICAL}og.jpg`,
    width: 1200,
    height: 630,
    type: 'image/jpeg',
    alt: item('meta-og-alt', 'Ayro Escobar, software engineer and co-founder of Esvo Technologies and Viaere, in graphite type on a pale pearl ground with soft white light.', ['identity-name', 'identity-role', 'ven-esvo', 'ven-viaere']),
  },
  person: {
    name: 'Ayro Escobar',
    jobTitle: 'Software Engineer',
    homeLocation: 'Plano, TX',
    affiliation: 'The University of Texas at Dallas',
    sameAs: [GITHUB, LINKEDIN],
    facts: ['identity-name', 'identity-role', 'identity-hometown', 'edu-degree', 'ln-github', 'ln-linkedin'],
  },
}

export const CHROME = {
  markLabel: ui('mark-label', 'Ayro Escobar, home'),
  mainNav: ui('nav-main', 'Main'),
  pill: ui('nav-pill', 'Get in touch'),
}

export const FOOTER = {
  name: item('footer-name', 'Ayro Escobar', ['identity-name']),
  closer: item('footer-closer', 'Onto what’s next.', ['voice-post-closers']),
  navLabel: ui('footer-nav', 'Footer'),
  noTracking: ui('footer-no-tracking', 'No cookies, no analytics.'),
  source: ui('footer-source', 'Site source'),
  copyright: item('footer-copyright', '© {year} Ayro Escobar', ['identity-name']),
}

export const NOT_FOUND = {
  title: ui('nf-title', 'Not found, Ayro Escobar'),
  h1: ui('nf-h1', 'This page isn’t here.'),
  line: ui('nf-line', 'The link may be old or mistyped. Everything is on the home page.'),
  home: ui('nf-home', 'Back to the home page'),
}
