// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import SettingsMenu from './SettingsMenu.jsx'
import { SETTINGS_PAGES } from './settingsPages.js'

const states = Object.fromEntries(Object.keys(SETTINGS_PAGES).map((id) => [id, { text: `${id} state`, problem: id === 'calendars' }]))

// v4.3 (owner): the start page of Settings
describe('SettingsMenu', () => {
  it('shows a row per topic with its state, and marks the open one', () => {
    render(<SettingsMenu states={states} current="habits" />)
    expect(screen.getAllByRole('link')).toHaveLength(Object.keys(SETTINGS_PAGES).length)
    const habits = screen.getByRole('link', { name: /^Habits/ })
    expect(habits).toHaveAttribute('href', '#/settings/habits')
    expect(habits).toHaveAttribute('aria-current', 'page')
    expect(screen.getByText('calendars state')).toHaveClass('is-problem')
  })

  it('says what is broken, on top', async () => {
    const onOpen = vi.fn()
    render(<SettingsMenu states={states} problem={{ text: '1 problem: Garmin', onOpen }} />)
    await userEvent.click(screen.getByRole('button', { name: '1 problem: Garmin' }))
    expect(onOpen).toHaveBeenCalled()
  })

  it('searches while typing', async () => {
    render(<SettingsMenu states={states} />)
    await userEvent.type(screen.getByLabelText('Find a setting'), 'quiet')
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['#/settings/reminders'])
    await userEvent.type(screen.getByLabelText('Find a setting'), 'xx')
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.getByText('No setting with that name.')).toBeVisible()
  })
})
