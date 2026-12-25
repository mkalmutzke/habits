// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import CollapsibleSection from './CollapsibleSection.jsx'
import { useToast } from './toast.js'
import ToastProvider from './ToastProvider.jsx'

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function showModal() {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function close() {
    this.open = false
  }
})

function Shopping({ onUndo, onClose }) {
  const toast = useToast()
  return (
    <CollapsibleSection state={[false, () => {}]} title="Shopping" summary="2 to buy" onClose={onClose}>
      <button type="button" onClick={() => toast.show('Cleared', { action: { label: 'Undo', onClick: onUndo } })}>
        Clear
      </button>
    </CollapsibleSection>
  )
}

describe('a section as a window (v4.3)', () => {
  it('shows the content unfolded, and messages inside the window so Undo works', async () => {
    const onUndo = vi.fn()
    const onClose = vi.fn()
    const { rerender } = render(
      <ToastProvider>
        <Shopping onUndo={onUndo} onClose={onClose} />
      </ToastProvider>,
    )
    const dialog = screen.getByRole('dialog', { name: 'Shopping' })
    expect(dialog).toHaveTextContent('2 to buy')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Clear' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Undo' }))
    expect(onUndo).toHaveBeenCalledOnce()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Clear' }))
    // window closed: the message stays, now on the page
    rerender(<ToastProvider />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Cleared')
  })
})
