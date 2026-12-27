import { canOpen, shortAddress } from './links.js'

// Title and address of a saved page. Only web addresses are links; anything
// else (a small script, a brave:// page) is shown as plain text.
function LinkText({ row, after = '' }) {
  const content = (
    <>
      <span className="link-title">{row.title || shortAddress(row.url)}</span>
      <span className="link-address">
        {shortAddress(row.url)}
        {after}
      </span>
    </>
  )
  return canOpen(row.url) ? (
    <a className="link-text" href={row.url} target="_blank" rel="noopener noreferrer">
      {content}
    </a>
  ) : (
    <span className="link-text" title="Works only in the browser it comes from">
      {content}
    </span>
  )
}

export default LinkText
