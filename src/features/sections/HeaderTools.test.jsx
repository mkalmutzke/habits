// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import HeaderTools from './HeaderTools.jsx'

// jsdom has <dialog> but no showModal/close
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function showModal() {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function close() {
    this.open = false
  }
})

const tools = ['Servers', 'Habits', 'Shopping', 'Calendar', 'Jobs', 'World'].map((label) => ({ id: label.toLowerCase(), icon: 'info', label, dot: label === 'World' }))

describe('HeaderTools (v4.3)', () => {
  it('shows five icons without a More button', () => {
    render(<HeaderTools tools={tools.slice(0, 5)} onOpen={vi.fn()} />)
    expect(screen.getAllByRole('button')).toHaveLength(5)
    expect(screen.queryByRole('button', { name: /^More/ })).not.toBeInTheDocument()
  })

  it('puts the rest behind More, which opens them', async () => {
    const onOpen = vi.fn()
    render(<HeaderTools tools={tools} onOpen={onOpen} />)
    // the dot of a hidden icon shows on More
    await userEvent.click(screen.getByRole('button', { name: 'More – new today' }))
    const more = screen.getByRole('dialog', { name: 'More' })
    expect(within(more).getAllByRole('listitem')).toHaveLength(2)
    await userEvent.click(within(more).getByRole('button', { name: /World/ }))
    expect(onOpen).toHaveBeenCalledWith('world')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
