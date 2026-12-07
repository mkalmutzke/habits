// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetSectionMemory } from '../../shared/hooks/useSectionOpen.js'
import TriliumSettings from './TriliumSettings.jsx'
import { statusLine } from './trilium.js'

const connected = { user_id: 'u1', server_url: 'https://notes.example.com', has_token: true, root_note_id: 'aB3dE5fG7hJ9', root_note_title: 'Todos', enabled: false, last_error: null, last_sync_at: null, last_change_count: 0 }

function setup(connection) {
  const trilium = {
    connection,
    connect: vi.fn(async () => {}),
    test: vi.fn(async () => ({ ok: true })),
    setRoot: vi.fn(async () => ({ ok: true, title: 'New todos' })),
    setEnabled: vi.fn(),
    syncNow: vi.fn(async () => ({ ok: true, changes: 3, finished: true })),
    resyncAll: vi.fn(async () => ({ ok: true, changes: 14, finished: true })),
    confirmDeletes: vi.fn(async () => ({ ok: true, changes: 30, finished: true })),
  }
  render(<TriliumSettings trilium={trilium} />)
  return trilium
}
const open = () => userEvent.click(screen.getByRole('button', { name: /^Trilium sync/ }))

// v4.0 (owner, design "Trilium sync"): Settings → Trilium sync
describe('TriliumSettings', () => {
  beforeEach(resetSectionMemory)

  it('saves the server and token, then checks the connection', async () => {
    const trilium = setup(null)
    await open()
    expect(screen.getByRole('button', { name: 'Sync with Trilium' })).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Trilium server'), 'http://notes.example.com')
    await userEvent.type(screen.getByLabelText('ETAPI token'), 'test-token-one')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('must start with https://')
    expect(trilium.connect).not.toHaveBeenCalled()

    await userEvent.clear(screen.getByLabelText('Trilium server'))
    await userEvent.type(screen.getByLabelText('Trilium server'), 'notes.example.com/')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(trilium.connect).toHaveBeenCalledWith({ server: 'https://notes.example.com', token: 'test-token-one' })
    expect(trilium.test).toHaveBeenCalled()
  })

  it('warns before changing the root note; Cancel keeps it', async () => {
    const trilium = setup(connected)
    await open()
    expect(screen.getByText('🗂 Todos')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Change…' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Your whole to-do tree will be written from the app into the new note.')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('🗂 Todos')).toBeInTheDocument()
    expect(trilium.setRoot).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Change…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Choose a new root note' }))
    await userEvent.type(screen.getByLabelText('Root note'), 'not a link')
    await userEvent.click(screen.getByRole('button', { name: 'Check and save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('isn’t a Trilium note link')
    expect(trilium.setRoot).not.toHaveBeenCalled()

    await userEvent.clear(screen.getByLabelText('Root note'))
    await userEvent.type(screen.getByLabelText('Root note'), 'https://notes.example.com/#root/aB3dE5fG7hJ9/kL1mN3pQ5rS7')
    await userEvent.click(screen.getByRole('button', { name: 'Check and save' }))
    expect(trilium.setRoot).toHaveBeenCalledWith('https://notes.example.com/#root/aB3dE5fG7hJ9/kL1mN3pQ5rS7')
  })

  it('shows Trilium’s answer when the root note can’t be used', async () => {
    const trilium = setup({ ...connected, root_note_id: null, root_note_title: null })
    trilium.setRoot.mockResolvedValueOnce({ ok: false, message: 'Root note not found in Trilium – check the link, or choose another note.' })
    await open()
    await userEvent.type(screen.getByLabelText('Root note'), 'kL1mN3pQ5rS7')
    await userEvent.click(screen.getByRole('button', { name: 'Check and save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Root note not found')
  })

  it('switches the sync on once a root note is set', async () => {
    const trilium = setup(connected)
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Sync with Trilium' }))
    expect(trilium.setEnabled).toHaveBeenCalledWith(true)
  })
})

describe('TriliumSettings – syncing (part 2)', () => {
  beforeEach(resetSectionMemory)

  it('has no sync buttons while the sync is off', async () => {
    setup(connected)
    await open()
    expect(screen.queryByRole('button', { name: 'Sync now' })).not.toBeInTheDocument()
  })

  it('Sync now writes the to-dos into Trilium', async () => {
    const trilium = setup({ ...connected, enabled: true })
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Sync now' }))
    expect(trilium.syncNow).toHaveBeenCalledTimes(1)
  })

  it('Resync everything warns first; Cancel does nothing', async () => {
    const trilium = setup({ ...connected, enabled: true })
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Resync everything…' }))
    expect(screen.getByRole('alert')).toHaveTextContent('The Trilium tree under “Todos” will be made to match the app exactly.')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(trilium.resyncAll).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Resync everything…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Resync everything' }))
    expect(trilium.resyncAll).toHaveBeenCalledTimes(1)
  })
})

describe('TriliumSettings – safety brake (part 4)', () => {
  beforeEach(resetSectionMemory)

  it('shows waiting deletions; nothing is deleted until confirmed', async () => {
    const trilium = setup({ ...connected, enabled: true, pending_deletes: 34 })
    await open()
    expect(screen.getByRole('alert')).toHaveTextContent('The sync is waiting for you: it would delete 34 items')
    expect(trilium.confirmDeletes).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Delete them and sync' }))
    expect(trilium.confirmDeletes).toHaveBeenCalledTimes(1)
  })

  it('has no confirm button when nothing waits', async () => {
    setup({ ...connected, enabled: true, pending_deletes: 0 })
    await open()
    expect(screen.queryByRole('button', { name: 'Delete them and sync' })).not.toBeInTheDocument()
  })
})

describe('statusLine', () => {
  const now = new Date(2026, 11, 7, 14, 30)
  it('says what is missing, then the last sync', () => {
    expect(statusLine(null)).toBe('Not connected yet')
    expect(statusLine({ ...connected, root_note_id: null })).toBe('Choose the root note for your to-dos')
    expect(statusLine(connected)).toBe('Sync is off')
    expect(statusLine({ ...connected, enabled: true })).toBe('Waiting for the first sync')
    expect(statusLine({ ...connected, enabled: true, last_sync_at: new Date(2026, 11, 7, 14, 5).toISOString(), last_change_count: 3 }, now)).toBe('Last synced today 14:05 · 3 changes')
    expect(statusLine({ ...connected, enabled: true, last_error: 'Trilium not reachable' })).toBe('Trilium not reachable')
    expect(statusLine({ ...connected, enabled: true, full_push_pending: true, push_remaining: 0 })).toBe('Your to-dos are written into Trilium at the next sync')
    expect(statusLine({ ...connected, enabled: true, pending_deletes: 34 })).toBe('Waiting for you: the sync would delete 34 items')
    expect(statusLine({ ...connected, enabled: true, full_push_pending: true, push_remaining: 120 })).toBe('Writing your to-dos into Trilium – 120 left, continues at the next sync')
  })
})
