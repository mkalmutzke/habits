// The app's line icons in one place (24 × 24, drawn with the text colour by
// the CSS of the place they're used in). Always decorative: the button or
// link around an icon carries the label.
const ICONS = {
  plus: <path d="M12 6v12M6 12h12" />,
  plusLarge: <path d="M12 5v14M5 12h14" />,
  chevronLeft: <path d="m15 18-6-6 6-6" />,
  chevronRight: <path d="m9 6 6 6-6 6" />,
  chevronDown: <path d="m6 9 6 6 6-6" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  star: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
  calendar: <path d="M8 2v4M16 2v4M3 9h18M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />,
  repeat: <path d="M17 2l4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      <path d="M4 20 20 4" />
    </>
  ),
  alarm: (
    <>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2 2M5 3 2 6M22 6l-3-3" />
    </>
  ),
  // v3.6: habits shown in groups / as one list
  groups: (
    <>
      <rect x="3" y="4" width="18" height="6" rx="1.5" />
      <rect x="3" y="14" width="18" height="6" rx="1.5" />
    </>
  ),
  list: <path d="M4 6h16M4 12h16M4 18h16" />,
  // v3.6: header and brief icons
  run: (
    <>
      <circle cx="14" cy="4" r="2" />
      <path d="M8 21l3-6 3 2v4M6 12l3-4 4 1 3 4h3" />
    </>
  ),
  newspaper: <path d="M4 5h13v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM17 9h3v10a2 2 0 0 1-2 2M7 9h7M7 13h7M7 17h4" />,
  briefcase: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18z" />
    </>
  ),
  refresh: <path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" />,
  // v3.8: server health
  server: (
    <>
      <rect x="3" y="4" width="18" height="7" rx="2" />
      <rect x="3" y="13" width="18" height="7" rx="2" />
      <path d="M7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6" />
    </>
  ),
  // v4.3: section icons, and the header's More button
  chart: <path d="M4 4v16h16M7.5 15l3.5-4.5 3 2.5 5-6.5" />,
  habit: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.3l2.8 2.8L16 9.5" />
    </>
  ),
  cart: <path d="M3 4h2.5l2.3 11h10L20 7.5H6.3M9 19.5v.01M16.5 19.5v.01" />,
  todos: <path d="M4 6.5L5.5 8 8 5M4 13l1.5 1.5L8 11.5M4 19.5L5.5 21 8 18M12 6.5h8M12 13h8M12 19.5h8" />,
  arrange: <path d="M8 4v16M8 4L5 7M8 4l3 3M16 20V4M16 20l-3-3M16 20l3-3" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="2.6" />,
  // v4.3: something is broken; Settings rows
  warning: <path d="M12 3 2.5 20h19zM12 10v4.5M12 17.5v.01" />,
  pulse: <path d="M3 12h4l3-7 4 14 3-7h4" />,
  // v4.4: bookmarks and reading list
  folder: <path d="M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  bookmark: <path d="M7 3h10a1 1 0 0 1 1 1v17l-6-4.5L6 21V4a1 1 0 0 1 1-1z" />,
  book: <path d="M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14" />,
  puzzle: <path d="M4 8h4.5a2.5 2.5 0 1 1 5 0H18v4.5a2.5 2.5 0 1 1 0 5V21H4z" />,
  grid: <path d="M4 4h16v6H4zM4 14h7v6H4zM15 14h5v6h-5z" />,
  bell: <path d="M6 10a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20.5h4" />,
  note: <path d="M5 3h10l4 4v14H5zM9 11h6M9 15h6" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.5-6 8-6s8 2 8 6" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8v.01" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15V5a2 2 0 0 1 2-2h10" />
    </>
  ),
}

// Icons outside a styled button (back link, settings arrow) bring their own
// size and line style: `size` in px, `outline` for a 2px round stroke.
const OUTLINE = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }

// <Icon name="plus" />; other props (className, …) go to the <svg>.
// `path` draws any other single path (e.g. the smart-list icons).
function Icon({ name, path, size, outline = false, ...props }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" width={size} height={size} {...(outline ? OUTLINE : {})} {...props}>
      {path ? <path d={path} /> : ICONS[name]}
    </svg>
  )
}

export default Icon
