// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import TriliumWidgetsSettings from './TriliumWidgetsSettings.jsx'
import { lastUsedText } from './triliumWidgets.js'

function open(settings, update = vi.fn()) {
  render(<TriliumWidgetsSettings settings={{ trilium_widgets: false, trilium_last_seen_at: null, ...settings }} update={update} />)
  return update
}

// the section remembers "open" for the visit, also between tests
async function unfold(user) {
  const header = screen.getByRole('button', { name: /^Trilium widgets/ })
  if (header.getAttribute('aria-expanded') === 'false') await user.click(header)
}

describe('Settings → Trilium widgets', () => {
  it('off: only the switch and what it means, no guide', async () => {
    const user = userEvent.setup()
    const update = open({})
    await unfold(user)
    expect(screen.getByText(/While this is off, the Trilium pages of the app show only “switched off” and load nothing\./)).toBeVisible()
    expect(screen.queryByRole('link', { name: /habits-trilium-widgets\.zip/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Use the Trilium widgets' }))
    expect(update).toHaveBeenCalledWith({ trilium_widgets: true })
  })

  it('on: status, the four steps, the download and the allowed address', async () => {
    const user = userEvent.setup()
    const update = open({ trilium_widgets: true })
    await unfold(user)
    expect(screen.getByRole('status')).toHaveTextContent('Not used from Trilium yet')
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
    const link = screen.getByRole('link', { name: 'Download habits-trilium-widgets.zip' })
    expect(link).toHaveAttribute('href', '/trilium/habits-trilium-widgets.zip')
    expect(link).toHaveAttribute('download')
    expect(screen.getByText(/the code from the email/)).toBeVisible()
    expect(screen.getByText('notes.mkalmutzke.com')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Use the Trilium widgets' }))
    expect(update).toHaveBeenCalledWith({ trilium_widgets: false })
  })
})

describe('lastUsedText', () => {
  const now = new Date('2026-12-12T10:00:00Z')
  it.each([
    [null, 'Not used from Trilium yet'],
    ['2026-12-12T09:59:40Z', 'Connected · last used from Trilium just now'],
    ['2026-12-12T09:57:00Z', 'Connected · last used from Trilium 3 min ago'],
    ['2026-12-12T07:00:00Z', 'Connected · last used from Trilium 3 h ago'],
    ['2026-12-10T10:00:00Z', 'Connected · last used from Trilium 2 days ago'],
  ])('%s → %s', (seen, text) => {
    expect(lastUsedText(seen, now)).toBe(text)
  })
})
