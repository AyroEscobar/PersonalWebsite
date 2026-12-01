import { item } from './item.js'
import { ESVO, VIAERE } from './constants.js'

/*
  What he builds now: only Esvo Technologies and Viaere, in that order. Each line is the live site's own
  words, read on Mon Nov 30, 2026: esvotech.com (its tagline and its share description) and viaere.com
  (its headline, its share description, and his line on viaere.com/about). His titles: Co-founder at
  Esvo (the title on his signature since Nov 2026; facts.json ven-esvo still says Founder and needs the
  update) and Co-founder, Founding Engineer at Viaere. Never clients, numbers, counts or customers.
*/

export const WORK = {
  title: item('work-title', 'What I’m building', ['ven-esvo', 'ven-viaere']),
}

export const PROJECTS = [
  {
    id: 'card-esvo',
    name: 'Esvo Technologies',
    role: 'Co-founder',
    line: 'Software that evolves with you.',
    blurb: 'We learn how your business works, then build the software for it, and keep improving it with you.',
    link: 'esvotech.com',
    href: ESVO,
    facts: ['ven-esvo', 'ven-esvo-site', 'ln-esvo'],
  },
  {
    id: 'card-viaere',
    name: 'Viaere',
    role: 'Co-founder, Founding Engineer',
    line: 'Your entire flight operation, optimized in one place.',
    blurb: 'A schedule that understands maintenance. I built Viaere from the ground up: maintenance tracking, the optimizer, scheduling and billing.',
    link: 'viaere.com',
    href: VIAERE,
    facts: ['ven-viaere', 'ven-viaere-tagline', 'ven-viaere-bio', 'ln-viaere'],
  },
]
