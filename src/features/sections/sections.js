// Which sections the app shows, and how (Settings → Modules).
// Plain helpers, no React. v3.8 (owner): Garmin off / icon / section.
// v4.3 (owner): the same choice for IBKR, Habits, Calendar, Shopping and
// ToDo's. The defaults are what the app showed before.

export const DISPLAY_CHOICES = [
  { id: 'off', label: 'Off' },
  { id: 'icon', label: 'Icon' },
  { id: 'section', label: 'Section' },
]

// Every section: its name, its icon, the page it belongs to, and the column
// in user_settings with the choice. `due` has no column: it always shows.
export const SECTIONS = {
  ibkr: { name: 'IBKR', icon: 'chart', page: 'today', column: 'ibkr_display', start: 'section' },
  garmin: { name: 'Garmin', icon: 'run', page: 'today', column: 'garmin_display', start: 'icon' },
  habits: { name: 'Habits', icon: 'habit', page: 'today', column: 'habits_display', start: 'section' },
  shopping: { name: 'Shopping', icon: 'cart', page: 'today', column: 'shopping_display', start: 'section' },
  todos: { name: 'ToDo’s', icon: 'todos', page: 'today', column: 'todos_display', start: 'section' },
  calendar: { name: 'Calendar', icon: 'calendar', page: 'dawn', column: 'calendar_display', start: 'section' },
  due: { name: 'Due & overdue', icon: 'alarm', page: 'dawn', column: null, start: 'section' },
}

// 'off' | 'icon' | 'section' – anything unknown counts as the start value
export function sectionDisplay(settings, id) {
  const { column, start } = SECTIONS[id]
  const value = column ? settings?.[column] : start
  return DISPLAY_CHOICES.some((choice) => choice.id === value) ? value : start
}

// The sections of a page ('today' or 'dawn'), in their order.
export const pageSections = (page) => Object.keys(SECTIONS).filter((id) => SECTIONS[id].page === page)

// The sections shown as cards on a page.
export const shownSections = (settings, page) => pageSections(page).filter((id) => sectionDisplay(settings, id) === 'section')

// The sections shown as icons in the header (of both pages).
export const iconSections = (settings) => [...pageSections('today'), ...pageSections('dawn')].filter((id) => sectionDisplay(settings, id) === 'icon')

// v3.8: the server health icon in the header (off to start with).
export const serverShown = (settings) => settings?.server_display === 'icon'

// v4.3: a phone's header has room for this many buttons before the gear.
// With more, the last place becomes "More", which lists the rest.
export const HEADER_ROOM = 5
export function splitTools(tools, room = HEADER_ROOM) {
  if (tools.length <= room) return { shown: tools, more: [] }
  return { shown: tools.slice(0, room - 1), more: tools.slice(room - 1) }
}
