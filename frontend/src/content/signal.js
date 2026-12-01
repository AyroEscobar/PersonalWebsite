import { item, ui } from './item.js'
import { EMAIL, GITHUB, LINKEDIN } from './constants.js'

/*
  Contact: his own words (voice-contact, split at the question), the one address with a copy button, and
  his two profiles. The site's only contact is ayro@esvotech.com.
*/

export const CONTACT = {
  title: item('contact-title', 'Building something, stuck on something hard, or just want to trade ideas?', ['voice-contact']),
  sub: item('contact-sub', 'My inbox is open and I move fast. I am always down to meet people who build.', ['voice-contact']),
  email: item('contact-email', EMAIL, ['ln-email'], { mailto: `mailto:${EMAIL}` }),
  emailLabel: ui('contact-email-label', 'Email'),
  copy: ui('contact-copy', 'Copy'),
  copied: ui('contact-copied', 'Copied'),
  copyRest: ui('contact-copy-rest', ' the email address'),
  copiedStatus: ui('contact-copied-status', 'Email address copied'),
  channels: [
    { id: 'channel-linkedin', label: 'LinkedIn', href: LINKEDIN, facts: ['ln-linkedin'] },
    { id: 'channel-github', label: 'GitHub', href: GITHUB, facts: ['ln-github'] },
  ],
}
