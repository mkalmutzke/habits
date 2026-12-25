import './Grip.css'

// The six dots you drag a row by (see useDragReorder: `gripProps`).
function Grip({ label, disabled, ...props }) {
  return (
    <button type="button" className="wg-grip" aria-label={label} disabled={disabled} {...props}>
      <svg viewBox="0 0 14 18" aria-hidden="true">
        <circle cx="4" cy="3" r="1.6" />
        <circle cx="10" cy="3" r="1.6" />
        <circle cx="4" cy="9" r="1.6" />
        <circle cx="10" cy="9" r="1.6" />
        <circle cx="4" cy="15" r="1.6" />
        <circle cx="10" cy="15" r="1.6" />
      </svg>
    </button>
  )
}

export default Grip
