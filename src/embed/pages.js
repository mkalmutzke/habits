// The pages Trilium can show (v4.1; v4.2: Habits). Each one is a Web View note in the
// widget package (trilium-widget/widgets.json) pointing at
// /embed.html?page=<name>.
export const PAGES = {
  todos: { title: 'To-Do' },
  shopping: { title: 'Shopping' },
  // v4.2
  habits: { title: 'Habits' },
}

// The page named in the address (?page=todos), or null if it is missing or
// not one of ours.
export function pageFromLocation(search) {
  const page = new URLSearchParams(search).get('page')
  return page && Object.hasOwn(PAGES, page) ? page : null
}
