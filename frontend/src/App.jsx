import { useEffect } from 'react'
import { startEffects } from './site/effects.js'
import { Home, NotFound } from './site/Page.jsx'

/*
  The home page (v6 Still Air): the light, the name, what he builds now, the background, contact and the
  footer. Landmark and focus order: the skip link, the nav (his name, the three sections), <main> with
  the hero (the page's one <h1>), Work, Background and Contact, then the footer.
*/
export function App() {
  useEffect(() => startEffects(), [])
  return <Home />
}

/** The 404: the same light, nav and footer; the light stays in its hero state (no sections to follow). */
export function NotFoundPage() {
  useEffect(() => startEffects(), [])
  return <NotFound />
}
