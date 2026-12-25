import CalendarSection from '../calendar/CalendarSection.jsx'
import DueSection from '../dawn/DueSection.jsx'
import GarminSection from '../garmin/GarminSection.jsx'
import GarminWindow from '../garmin/GarminWindow.jsx'
import HabitSection from '../habits/HabitSection.jsx'
import PortfolioSection from '../portfolio/PortfolioSection.jsx'
import ShoppingList from '../shopping/ShoppingList.jsx'
import TodoSection from '../whatsup/TodoSection.jsx'
import { SectionNoticeContext } from '../../shared/ui/sectionNotice.js'

// One section by its id (see sections.js) – as a card on its page or, with
// `onClose`, as the window behind its header icon (v4.3). `data` holds what
// the app has loaded.
// v4.3: `data.notices[id]` – its data doesn't come in; the card says so.
function SectionContent(props) {
  return (
    <SectionNoticeContext.Provider value={props.data.notices?.[props.id] ?? null}>
      <Section {...props} />
    </SectionNoticeContext.Provider>
  )
}

function Section({ id, data, onClose = null }) {
  const { today, settings, reminderText } = data
  switch (id) {
    case 'ibkr':
      return <PortfolioSection portfolio={data.portfolio} today={today} briefButton={onClose ? null : data.briefButton} onClose={onClose} />
    case 'garmin':
      return onClose ? <GarminWindow garmin={data.garmin} today={today} onClose={onClose} /> : <GarminSection garmin={data.garmin} today={today} />
    case 'habits':
      return <HabitSection page="whatsup" habits={data.habits} today={today} settings={settings} pushOnThisDevice={data.pushOnThisDevice} onClose={onClose} />
    case 'shopping':
      return <ShoppingList shopping={data.shopping} onClose={onClose} />
    case 'todos':
      return <TodoSection todos={data.todos} today={today} reminderText={reminderText} showDeleted={settings?.show_deleted_tasks ?? true} onClose={onClose} />
    case 'calendar':
      return <CalendarSection calendars={data.calendars} today={today} onClose={onClose} />
    case 'due':
      return <DueSection todos={data.todos} today={today} reminderText={reminderText} />
    default:
      return null
  }
}

export default SectionContent
