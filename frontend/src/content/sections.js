import { ui } from './item.js'

/*
  The three sections with a nav entry, in scroll order. The hero is #top and has no nav entry. Section
  ids are stable: the nav, deep links, the light's weather (src/lib/field.js SECTIONS) and the prerender
  contract all key off them.
*/
export const SECTIONS = [
  { id: 'work', label: ui('nav-work', 'Work') },
  { id: 'background', label: ui('nav-background', 'Background') },
  { id: 'contact', label: ui('nav-contact', 'Contact') },
]

export const SECTION_IDS = SECTIONS.map((s) => s.id)

// Heading element id for a section: <h2 id={headingId(id)}>, aria-labelledby on the <section>.
export const headingId = (id) => `${id}-h`
