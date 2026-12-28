import Icon from '../../shared/ui/Icon.jsx'

function SearchField({ value, onChange, label }) {
  return (
    <div className="search-field">
      <Icon name="search" />
      <input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={label} aria-label={label} />
    </div>
  )
}

export default SearchField
