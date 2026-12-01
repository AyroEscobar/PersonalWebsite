/*
  Single-source constants. Change a value here and every page, meta tag and
  check picks it up. The age lives only here (check-content rule 8).
*/

// [identity-age] Ayro asked for his age on the site (Thu Oct 15, 2026). Birthday unknown: bump it here.
export const AGE = 20

// [ln-linkedin] His real profile (Ayro, Sat Oct 17, 2026). The other slug, on his resume and his email
// signature, is wrong: scripts/check-content.mjs fails the build if it shows up anywhere.
export const LINKEDIN = 'https://www.linkedin.com/in/ayroescobar/'

// [ln-email] The one way to reach him on the site (Ayro, Mon Oct 5, 2026).
export const EMAIL = 'ayro@esvotech.com'

// [ln-github]
export const GITHUB = 'https://github.com/AyroEscobar'

// [prj-personal-website]
export const REPO = 'https://github.com/AyroEscobar/PersonalWebsite'

// [ln-viaere]
export const VIAERE = 'https://viaere.com'

// [ln-esvo]
export const ESVO = 'https://esvotech.com'

// Canonical host (questions.md #27 default: www, which is what is served today).
export const CANONICAL = 'https://www.ayroescobar.com/'
export const HOST = 'ayroescobar.com'
