import { createContext } from 'react'

// v4.3: a problem with the data of a section – { text, tone, onDetails } or
// null. The card or window around the section shows it (CollapsibleSection:
// a dot next to the title and a line on top), whatever the section is.
export const SectionNoticeContext = createContext(null)
