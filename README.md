# ayroescobar.com

My personal site. One page, prerendered, in "Still Air": a light page made of daylight. Dawn on the horizon: a pale blue sky that glows toward the horizon, one soft streak of lit air, a warm sun half risen in the saddle of two ridgelines that stand dark against the glow and fade into the valley mist, my name on the horizon line, graphite type, one steel accent, and a light that rises once and keeps drifting behind still type. What I'm building now (Esvo Technologies and Viaere), a short list of background, and how to reach me.

## Stack

- React 19.3 and Vite 7, one plain stylesheet (`frontend/src/site/site.css`)
- Prerendered with `react-dom/static`, so every word paints before any script runs
- The light: CSS gradients for the first paint, then a 128 pixel 2D canvas that paints the same picture pixel by pixel and lets the dawn rise and drift (`frontend/src/lib/field.js`, unit tested), and a seeded grain tile. The two ridgelines are inline SVGs that fade to nothing at the line. No WebGL, no photos, no video
- Albert Sans, one self-hosted variable font file, preloaded
- No cookies, no analytics, no third-party requests

## Run it

```bash
cd frontend
npm install
npm run dev        # http://localhost:4852
npm run build      # check-content, tests, vite build, ssr build, prerender, budget, check-dist
npm run preview    # serves dist the way Vercel does (headers, CSP, 404, compression)
npm run qa         # the full headless QA (npm run tools once first)
```

## How it holds together

| Path | What lives there |
|---|---|
| `frontend/src/content/` | Every visible string, each one tagged with the fact it comes from |
| `frontend/src/site/` | The page (`Page.jsx`), the stylesheet with every token, the live behaviour (`effects.js`), the two glyphs |
| `frontend/src/lib/field.js` | The light: its weather per section, its drift, and the CSS picture it starts from |
| `frontend/scripts/` | Build, prerender, content checks, budgets, the Still Air rules on dist, the share image, the grain, QA |
| `frontend/tools/` | Local-only tooling (Lighthouse, axe, sharp); `npm run tools` |

Rules are code, not good intentions. The build fails on copy with no source, en or em dashes, banned or generic hero words, private details, off-palette colors, contrast under the floor, a bouncy curve, motion outside `prefers-reduced-motion: no-preference`, a blur on content, a second font, an image on the page, or a blown budget. `npm run qa` serves the build with its real headers and checks every width from 320 to 1920: no sideways scroll, the name on two lines, the horizon on the first screen, layout shift (also with the font held back 3 seconds), AA contrast measured on the real pixels, tap targets, the keyboard walk, axe, reduced motion, the light's cadence (15 draws a second only while it follows a scroll, then at most twice a second), and Lighthouse on mobile and desktop.

Under reduced motion the page is the same, still: the light is the CSS picture, every word is there at once, nothing animates.

The page makes no sound: no audio files, no Web Audio, nothing that plays. QA fails if any of it shows up.

Fonts: SIL Open Font License, licence in `frontend/src/assets/fonts/`. Everything else is listed in `frontend/CREDITS.md`.
