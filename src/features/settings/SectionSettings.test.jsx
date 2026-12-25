// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import SectionSettings from './SectionSettings.jsx'

const choice = (section, label) => within(screen.getByRole('group', { name: section })).getByRole('button', { name: label })

// v3.8 (owner): Settings → Sections and order; v4.3: off / icon / section for all
describe('SectionSettings', () => {
  it('shows today’s choices and saves new ones', async () => {
    const update = vi.fn()
    render(<SectionSettings settings={{}} update={update} />)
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
})
