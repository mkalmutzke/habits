import BookmarksView from '../../features/links/BookmarksView.jsx'
import ReadingView from '../../features/links/ReadingView.jsx'
import '../../features/todos/todos.css'
import './listsPage.css'

const PARTS = {
  bookmarks: { title: 'Bookmarks', View: BookmarksView },
  reading: { title: 'Reading list', View: ReadingView },
}

// The Lists page in Trilium (v4.4): bookmarks and reading list side by side,
// one under the other on a narrow note or phone; a subnote shows one of them.
function ListsPage({ user, part }) {
  const names = part ? [part] : Object.keys(PARTS)
  return (
    <div className={names.length > 1 ? 'lists-desk' : 'lists-desk single'}>
      {names.map((name) => {
        const { title, View } = PARTS[name]
        return (
          <section key={name} aria-labelledby={`lists-${name}`}>
            <h2 id={`lists-${name}`}>{title}</h2>
            <View userId={user.id} />
          </section>
        )
      })}
    </div>
  )
}

export default ListsPage
