// What the Lists page can show (v4.4): the to-do lists as before, the
// bookmarks or the reading list.
export const LISTS_VIEWS = [
  { id: 'todos', name: 'ToDo’s', icon: 'list' },
  { id: 'bookmarks', name: 'Bookmarks', icon: 'bookmark' },
  { id: 'reading', name: 'Reading list', icon: 'book' },
]

export const listsView = (id) => (LISTS_VIEWS.some((view) => view.id === id) ? id : 'todos')
