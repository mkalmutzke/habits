import BriefsPage from './briefs/BriefsPage.jsx'
import HabitsPage from './habits/HabitsPage.jsx'
import ListsPage from './lists/ListsPage.jsx'
import Placeholder from './Placeholder.jsx'
import ShoppingPage from './shopping/ShoppingPage.jsx'
import StatsPage from './stats/StatsPage.jsx'
import TodosPage from './todos/TodosPage.jsx'

// Which component shows which page (see pages.js). A page without its own
// component yet shows a short placeholder.
const COMPONENTS = { todos: TodosPage, shopping: ShoppingPage, habits: HabitsPage, lists: ListsPage, briefs: BriefsPage, stats: StatsPage }

export function pageComponent(page) {
  return COMPONENTS[page] ?? Placeholder
}
