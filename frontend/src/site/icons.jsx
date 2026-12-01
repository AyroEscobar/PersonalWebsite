/*
  The page's only glyphs: an arrow for the buttons, and an arrow up and away for links that leave the
  site (16px grid, 1.5px stroke, currentColor). No other icons.
*/

export function Arrow() {
  return (
    <svg className="arr" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M2.75 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function ArrowOut() {
  return (
    <svg className="arr" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M4.5 11.5l7-7M5.75 4.5h5.75v5.75" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
