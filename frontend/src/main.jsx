import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './site/site.css'
import Root from './Root.jsx'

// iOS Safari applies :active only to a page with a touch listener; React's root listeners arrive with
// hydration, so this passive no-op gives the prerendered page its press feedback from the first paint.
document.addEventListener('touchstart', () => {}, { passive: true })

const el = document.getElementById('root')
// Prerendered pages carry data-page. In `vite dev`, any path but / is the 404.
const page = el.dataset.page || (import.meta.env.DEV && window.location.pathname !== '/' ? '404' : 'home')

const tree = (
  <StrictMode>
    <Root page={page} />
  </StrictMode>
)
if (el.hasChildNodes()) hydrateRoot(el, tree)
else createRoot(el).render(tree)
