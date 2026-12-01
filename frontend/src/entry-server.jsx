import { StrictMode } from 'react'
import { prerenderToNodeStream } from 'react-dom/static'
import Root from './Root.jsx'

/*
  Prerender entry. scripts/prerender.mjs calls render() for '/' and '/404' after the client build and
  injects the HTML into the built index.html, so the name and every word paint before any script runs.
*/
export async function render(page = 'home') {
  const { prelude } = await prerenderToNodeStream(
    <StrictMode>
      <Root page={page} />
    </StrictMode>,
  )
  let html = ''
  for await (const chunk of prelude) html += chunk
  return html
}
