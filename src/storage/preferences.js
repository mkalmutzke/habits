import { readItem, writeItem } from './localStore.js'

// Small per-device settings (how the screen looks here – not data, so they
// are not stored in the cloud).
const TODO_SOURCE_KEY = 'habits.whatsup.todo-source'

// Which tasks the ToDo's section on What's up? shows (design v3 §2.3).
export function loadTodoSource() {
  return readItem(TODO_SOURCE_KEY) ?? 'all'
}

export function saveTodoSource(source) {
  writeItem(TODO_SOURCE_KEY, source)
}

// v4.4: what the Lists page shows on this device (features/links/listsViews.js).
const LISTS_VIEW_KEY = 'habits.lists.view'

export function loadListsView() {
  return readItem(LISTS_VIEW_KEY)
}

export function saveListsView(view) {
  writeItem(LISTS_VIEW_KEY, view)
}
