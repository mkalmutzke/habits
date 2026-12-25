// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetSectionMemory } from '../../shared/hooks/useSectionOpen.js'
import ModuleSettings from './ModuleSettings.jsx'

const choice = (section, label) => within(screen.getByRole('group', { name: section })).getByRole('button', { name: label })

// v3.8 (owner): Settings → Modules; v4.3: off / icon / section for all
describe('ModuleSettings', () => {
  beforeEach(resetSectionMemory)

  it('shows today’s choices and saves new ones', async () => {
    const update = vi.fn()
    render(<ModuleSettings settings={{}} update={update} />)
    await userEvent.click(screen.getByRole('button', { name: /^Modules/ }))
    expect(choice('Garmin', 'Icon')).toHaveAttribute('aria-pressed', 'true')
    for (const [name, column] of [
      ['IBKR', 'ibkr_display'],
      ['Habits', 'habits_display'],
      ['Shopping', 'shopping_display'],
      ['ToDo’s', 'todos_display'],
      ['Calendar', 'calendar_display'],
    ]) {
      expect(choice(name, 'Section')).toHaveAttribute('aria-pressed', 'true')
      await userEvent.click(choice(name, 'Icon'))
      expect(update).toHaveBeenLastCalledWith({ [column]: 'icon' })
      await userEvent.click(choice(name, 'Off'))
      expect(update).toHaveBeenLastCalledWith({ [column]: 'off' })
    }
    expect(screen.queryByRole('group', { name: 'Due & overdue' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Server health' }))
    expect(update).toHaveBeenLastCalledWith({ server_display: 'icon' })
  })

  it('counts what is shown', () => {
    render(<ModuleSettings settings={{ ibkr_display: 'off', garmin_display: 'off', calendar_display: 'icon' }} update={vi.fn()} />)
    expect(screen.getByRole('button', { name: /^Modules/ })).toHaveTextContent('5 of 7 shown')
  })
})
