import { useTable } from '../../shared/data/hooks.js'

// The small line above the title: "85 bookmarks", "6 unread".
function LinksLine({ view }) {
  return view === 'bookmarks' ? <BookmarksLine /> : <ReadingLine />
}

function BookmarksLine() {
  const count = useTable('bookmarks').rows.filter((row) => row.kind === 'link' && !row.deleted_at).length
  return `${count} ${count === 1 ? 'bookmark' : 'bookmarks'}`
}

function ReadingLine() {
  return `${useTable('reading_items').rows.filter((row) => !row.read_at && !row.deleted_at).length} unread`
}

export default LinksLine
