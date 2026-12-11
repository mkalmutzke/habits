// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetSectionMemory } from '../../shared/hooks/useSectionOpen.js'
import ShoppingSyncSettings from './ShoppingSyncSettings.jsx'
import { shoppingStatusLine } from './trilium.js'

const connected = { user_id: 'u1', server_url: 'https://notes.example.com', has_token: true }
const withNote = { user_id: 'u1', note_id: 'sH0pL1st0001', note_title: 'Shopping list', enabled: false, last_error: null, notice: null, last_sync_at: null, last_change_count: 0 }

function setup(connection, sync) {
  const shopping = {
    sync,
    setNote: vi.fn(async () => ({ ok: true, title: 'Groceries' })),
    setEnabled: vi.fn(),
    syncNow: vi.fn(async () => ({ ok: true, changes: 2 })),
  }
  render(<ShoppingSyncSettings connection={connection} shopping={shopping} />)
  return shopping
}
const open = () => userEvent.click(screen.getByRole('button', { name: /^Shopping list sync/ }))

// v4.1 (owner, Step 44): Settings → Shopping list sync
describe('ShoppingSyncSettings', () => {
  beforeEach(resetSectionMemory)

  it('asks to connect Trilium first', async () => {
    setup(null, null)
    await open()
    expect(screen.getByText(/Connect Trilium first/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Shopping note')).not.toBeInTheDocument()
  })

  it('checks a pasted note link; the switch waits for the note', async () => {
    const shopping = setup(connected, null)
    await open()
    expect(screen.getByRole('button', { name: 'Sync shopping list' })).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Shopping note'), 'not a link')
    await userEvent.click(screen.getByRole('button', { name: 'Check and save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('isn’t a Trilium note link')
    expect(shopping.setNote).not.toHaveBeenCalled()

    await userEvent.clear(screen.getByLabelText('Shopping note'))
    await userEvent.type(screen.getByLabelText('Shopping note'), 'https://notes.example.com/#root/sH0pL1st0001')
    await userEvent.click(screen.getByRole('button', { name: 'Check and save' }))
    expect(shopping.setNote).toHaveBeenCalledWith('https://notes.example.com/#root/sH0pL1st0001')
    // the server's answer names the note – shown before the synced row arrives
    expect(await screen.findByText('Groceries')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Change…' })).toBeInTheDocument()
  })

  it('shows the note and warns before changing it', async () => {
    const shopping = setup(connected, withNote)
    await open()
    expect(screen.getByText('Shopping list')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Change…' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Your shopping list will be written into the new note. Lines already in it become new items.')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByLabelText('Shopping note')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Change…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Choose another note' }))
    expect(screen.getByLabelText('Shopping note')).toBeInTheDocument()
    expect(shopping.setNote).not.toHaveBeenCalled()
  })

  it('switches on; Sync now runs once it is on', async () => {
    const shopping = setup(connected, withNote)
    await open()
    expect(screen.queryByRole('button', { name: 'Sync now' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Sync shopping list' }))
    expect(shopping.setEnabled).toHaveBeenCalledWith(true)
  })

  it('syncs now', async () => {
    const shopping = setup(connected, { ...withNote, enabled: true })
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Sync now' }))
    expect(shopping.syncNow).toHaveBeenCalled()
  })
})

describe('shoppingStatusLine', () => {
  const now = new Date('2026-12-11T16:00:00')
  it('says what the sync is doing', () => {
    expect(shoppingStatusLine(null, null, now)).toBe('Connect Trilium first')
    expect(shoppingStatusLine(null, connected, now)).toBe('Pick the note first.')
    expect(shoppingStatusLine({ ...withNote, last_error: 'Shopping note not found' }, connected, now)).toBe('Shopping note not found')
    expect(shoppingStatusLine(withNote, connected, now)).toBe('Sync is off')
    expect(shoppingStatusLine({ ...withNote, enabled: true }, connected, now)).toBe('Waiting for the first sync')
    expect(shoppingStatusLine({ ...withNote, enabled: true, notice: 'The note was empty – it was written again from the app.' }, connected, now)).toBe(
      'The note was empty – it was written again from the app.',
    )
    expect(shoppingStatusLine({ ...withNote, enabled: true, last_sync_at: '2026-12-11T14:30:00', last_change_count: 2 }, connected, now)).toBe('Last synced today 14:30 – 2 changes.')
    expect(shoppingStatusLine({ ...withNote, enabled: true, last_sync_at: '2026-12-11T14:30:00', last_change_count: 1 }, connected, now)).toBe('Last synced today 14:30 – 1 change.')
  })
})
