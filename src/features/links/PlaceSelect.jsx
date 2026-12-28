import { placeOptions } from './links.js'

// "Folder": every folder, indented by its depth.
function PlaceSelect({ places, value, onChange, without }) {
  return (
    <label className="field-stack">
      <span className="field-label">Folder</span>
      <select className="input" value={value} onChange={(event) => onChange(event.target.value)}>
        {placeOptions(places, without).map((option) => (
          <option key={option.id} value={option.id}>
            {'\u2003'.repeat(option.depth) + option.name}
          </option>
        ))}
      </select>
    </label>
  )
}

export default PlaceSelect
