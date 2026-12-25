// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { describeIssue } from './issues.js'
import IssuesWindow from './IssuesWindow.jsx'

// jsdom has <dialog> but no showModal/close
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function showModal() {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function close() {
    this.open = false
  }
})

const row = (more) => ({ id: 'g', service: 'garmin', target: '', label: '', code: '401', message: '', tries: 2, started_at: '2026-12-25T07:07:00Z', resolved_at: null, ...more })
const item = (more, seen = false) => ({ ...describeIssue(row(more), {}), seen })

describe('IssuesWindow (v4.3)', () => {
  it('shows a problem with what can be done', async () => {
    const markSeen = vi.fn()
    const onRetry = vi.fn().mockResolvedValue({ ok: false, message: 'no' })
    render(<IssuesWindow issues={{ open: [item()], fixed: [], markSeen }} onRetry={onRetry} onClose={vi.fn()} />)
    const card = within(screen.getByRole('dialog', { name: '1 problem' })).getByRole('listitem', { name: 'Garmin has stopped updating' })
    await userEvent.click(within(card).getByRole('button', { name: 'How to renew' }))
    expect(within(card).getByText(/GARMIN_API_KEY/)).toBeVisible()
    await userEvent.click(within(card).getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledOnce()
    await userEvent.click(within(card).getByRole('button', { name: 'Got it' }))
    expect(markSeen).toHaveBeenCalledWith(expect.objectContaining({ title: 'Garmin has stopped updating' }))
  })

  it('“Got it” is gone once seen; what fixed itself is listed', () => {
    const fixed = [item({ id: 'f', service: 'ibkr', code: '503', resolved_at: '2026-12-25T09:07:00Z' })]
    render(<IssuesWindow issues={{ open: [item({}, true)], fixed, markSeen: vi.fn() }} onRetry={vi.fn()} onClose={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Got it' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Fixed itself' })).getByText(/failed for 2 h$/)).toBeVisible()
  })

  it('nothing broken', () => {
    render(<IssuesWindow issues={{ open: [], fixed: [], markSeen: vi.fn() }} onRetry={vi.fn()} onClose={vi.fn()} />)
    expect(screen.getByText('Everything is working.')).toBeVisible()
  })
})
