import { item, ui } from './item.js'
import { EMAIL, LINKEDIN } from './constants.js'

/*
  The first screen: his name and one short line about who he is, then two ways to act and two quiet notes
  on the horizon. The h1 is his name in two lines (the page renders and animates it by line; a check
  asserts the lines join to the name). Builders render it; they do not rewrite it.
*/

export const HERO = {
  name: item('hero-name', 'Ayro Escobar', ['identity-name'], { lines: ['Ayro', 'Escobar'] }),
  sub: item('hero-sub', 'Software engineer. Co-founder of Esvo Technologies and Viaere.', ['identity-role', 'ven-esvo', 'ven-viaere'], {
    lines: ['Software engineer.', 'Co-founder of Esvo\u00a0Technologies and Viaere.'],
  }),
  email: { id: 'hero-email', label: 'Email me', href: `mailto:${EMAIL}`, facts: ['ln-email'] },
  linkedin: { id: 'hero-linkedin', label: 'LinkedIn', href: LINKEDIN, facts: ['ln-linkedin'] },
  notePlace: item('hero-note-place', 'Plano, Texas', ['identity-hometown']),
  noteSchool: item('hero-note-school', 'Computer science at UT\u00a0Dallas', ['identity-student']),
}

export const SKIP = ui('skip-link', 'Skip to content')
