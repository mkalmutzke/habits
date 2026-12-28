import './saveTo.css'

const TARGETS = [
  { id: 'bookmarks', name: 'Bookmarks' },
  { id: 'reading', name: 'Reading list' },
]

// Bookmarks or Reading list: two radio buttons side by side (also used by the
// browser extension).
function SaveTo({ value, onChange }) {
  return (
    <fieldset className="save-to">
      <legend className="field-label">Save to</legend>
      {TARGETS.map((target) => (
        <label key={target.id} className="save-to-option">
          <input type="radio" name="save-to" value={target.id} checked={value === target.id} onChange={() => onChange(target.id)} />
          {target.name}
        </label>
      ))}
    </fieldset>
  )
}

export default SaveTo
