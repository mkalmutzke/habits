// The pages Trilium can show (v4.1; v4.2: Habits, Briefs, Stats). Each one is a Web View note in the
// widget package (trilium-widget/widgets.json) pointing at
// /embed.html?page=<name>.
export const PAGES = {
  todos: { title: 'To-Do' },
  shopping: { title: 'Shopping' },
  // v4.2
  habits: { title: 'Habits' },
  // v4.4: bookmarks and reading list
  lists: { title: 'Lists', parts: ['bookmarks', 'reading'] },
  // v4.2: a parent note shows every part, a subnote one part (?part=…)
  briefs: { title: 'Briefs', parts: ['world', 'jobs', 'ibkr'] },
  stats: { title: 'Stats', parts: ['garmin', 'servers'] },
}

// The briefs in the order of their subnotes and tabs.
export const BRIEF_PARTS = PAGES.briefs.parts

// The page named in the address (?page=todos), or null if it is missing or
// not one of ours.
export function pageFromLocation(search) {
  const page = new URLSearchParams(search).get('page')
  return page && Object.hasOwn(PAGES, page) ? page : null
}

// v4.2: the part of a page named in the address (?page=briefs&part=world), or
// null for the whole page (also for a part the page doesn't have).
export function partFromLocation(search, page) {
  const part = new URLSearchParams(search).get('part')
  return part && PAGES[page]?.parts?.includes(part) ? part : null
}
