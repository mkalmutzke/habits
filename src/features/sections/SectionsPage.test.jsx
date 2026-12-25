// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import SectionsPage from './SectionsPage.jsx'

vi.mock('./SectionContent.jsx', () => ({ default: ({ id }) => <section>{id}</section> }))

describe('SectionsPage – arranging (v4.3)', () => {
  it('has the button at the end of the page', async () => {
    const onArrange = vi.fn()
    render(<SectionsPage page="dawn" data={{ settings: {} }} onArrange={onArrange} />)
    await userEvent.click(screen.getByRole('button', { name: 'Arrange sections' }))
    expect(onArrange).toHaveBeenCalledOnce()
  })

  it('saves a new order from the keyboard and says what happened', async () => {
    const user = userEvent.setup()
    const update = vi.fn()
    render(<SectionsPage page="today" data={{ settings: {} }} update={update} arranging />)
    expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual(['IBKR', 'Habits', 'Shopping', 'ToDo’s'])
    screen.getByRole('button', { name: 'Move ToDo’s' }).focus()
    await user.keyboard(' {ArrowUp}{ArrowUp} ')
    // the save builds on the newest settings
    expect(update).toHaveBeenCalledOnce()
    expect(update.mock.calls[0][0]({}).section_order).toEqual(['ibkr', 'todos', 'garmin', 'habits', 'shopping', 'calendar', 'due'])
    expect(screen.getByText('ToDo’s dropped at position 2 of 4.')).toBeInTheDocument()
  })
})
