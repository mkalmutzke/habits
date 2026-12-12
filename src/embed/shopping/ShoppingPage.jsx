import { useState } from 'react'
import { cleanTitle } from '../../features/shopping/shopping.js'
import ShoppingItem, { RenameField } from '../../features/shopping/ShoppingItem.jsx'
import '../../features/shopping/shopping.css'
import { useShopping } from '../../features/shopping/useShopping.js'
import '../../features/todos/todos.css'
import { useOnline } from '../../shared/data/hooks.js'
import { useToast } from '../../shared/ui/toast.js'
import { MAX_PASTED, pastedItems } from './paste.js'
import './shoppingPage.css'

// The Shopping page in Trilium (v4.1, design "Shopping"): the app's shopping
// list with a keyboard – the field is always there, Enter adds and keeps the
// field ready for the next item, pasting several lines adds one item per line.
// Click ticks, F2 or a double click renames, "Clear ticked" with Undo.
function ShoppingPage({ user }) {
  const online = useOnline()
  const toast = useToast()
  const { items, loading, addItem, addItems, toggleItem, renameItem, clearTicked, restoreItems } = useShopping(user.id)
  const [draft, setDraft] = useState('')
  const [renaming, setRenaming] = useState(null)
  const ticked = items.filter((item) => item.ticked_at).length
  const toBuy = items.length - ticked

  function handleAdd(event) {
    event.preventDefault()
    const title = cleanTitle(draft)
    if (!title) return
    addItem(title)
    setDraft('')
  }

  function handlePaste(event) {
    const text = event.clipboardData.getData('text')
    if (!/\r?\n/.test(text.trim())) return // one line: paste into the field as usual
    event.preventDefault()
    const titles = pastedItems(text)
    if (titles.length === 0) return
    addItems(titles)
    const lines = text.split(/\r?\n/).filter((line) => cleanTitle(line)).length
    toast.show(
      lines > MAX_PASTED
        ? `${titles.length} items added – the first ${MAX_PASTED} lines`
        : `${titles.length} ${titles.length === 1 ? 'item' : 'items'} added`,
    )
  }

  function handleClear() {
    const removed = clearTicked()
    if (removed.length === 0) return
    toast.show(`${removed.length} ticked ${removed.length === 1 ? 'item' : 'items'} cleared`, {
      action: { label: 'Undo', onClick: () => restoreItems(removed) },
    })
  }

  return (
    <div className="shopping-page">
      <header className="shopping-page-head">
        <h1 className="shopping-page-title">Shopping</h1>
        <p className="list-meta" role="status">
          {toBuy} to buy
        </p>
      </header>

      <form className="shopping-new" onSubmit={handleAdd}>
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onPaste={handlePaste}
          placeholder="Add an item – or paste a list"
          aria-label="New item"
          maxLength={200}
          disabled={!online}
        />
        <button type="submit" className="button-primary" disabled={!online || !cleanTitle(draft)}>
          Add
        </button>
      </form>

      {items.length === 0 && <p className="empty-note">{loading ? 'Loading…' : 'Nothing to buy.'}</p>}

      <ul className="shopping-items">
        {items.map((item) =>
          renaming === item.id ? (
            <li key={item.id}>
              <RenameField
                item={item}
                onDone={(title) => {
                  if (title && title !== item.title) renameItem(item, title)
                  setRenaming(null)
                }}
              />
            </li>
          ) : (
            <li key={item.id} onDoubleClick={() => online && setRenaming(item.id)}>
              <ShoppingItem item={item} onToggle={toggleItem} onRename={() => setRenaming(item.id)} />
            </li>
          ),
        )}
      </ul>

      {ticked > 0 && (
        <div className="shopping-footer">
          <button type="button" className="text-button" onClick={handleClear} disabled={!online}>
            Clear ticked
          </button>
        </div>
      )}
      <p className="shopping-keys">Click to tick · F2 or double-click to rename</p>
    </div>
  )
}

export default ShoppingPage
