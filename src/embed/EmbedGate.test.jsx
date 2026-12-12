// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import EmbedGate from './EmbedGate.jsx'

function setup(check) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <EmbedGate check={check}>
        <p>the page</p>
      </EmbedGate>
    </QueryClientProvider>,
  )
  return client
}

describe('EmbedGate', () => {
  it('switched off → the off copy, never the page', async () => {
    setup(vi.fn().mockResolvedValue(false))
    expect(await screen.findByText('Trilium widgets are switched off')).toBeVisible()
    expect(screen.getByText(/Settings → Trilium widgets\. Nothing from your account is loaded here until then\./)).toBeVisible()
    expect(screen.queryByText('the page')).toBeNull()
  })

  it('switched on → the page', async () => {
    setup(vi.fn().mockResolvedValue(true))
    expect(await screen.findByText('the page')).toBeVisible()
  })

  it('switched off while open → the page goes away at the next check (focus)', async () => {
    const check = vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false)
    const client = setup(check)
    client.setQueryData(['todo_tasks'], [{ id: 1 }])
    expect(await screen.findByText('the page')).toBeVisible()
    await act(async () => {
      window.dispatchEvent(new Event('focus'))
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
    })
    expect(await screen.findByText('Trilium widgets are switched off')).toBeVisible()
    expect(screen.queryByText('the page')).toBeNull()
    // what was loaded while on doesn't stay behind
    expect(client.getQueryData(['todo_tasks'])).toBeUndefined()
  })

  it('a settings change re-checks (realtime invalidates user_settings)', async () => {
    const check = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true)
    const client = setup(check)
    expect(await screen.findByText('Trilium widgets are switched off')).toBeVisible()
    await act(() => client.invalidateQueries({ queryKey: ['user_settings'] }))
    expect(await screen.findByText('the page')).toBeVisible()
  })

  it('first check fails → a message and Try again, no page', async () => {
    setup(vi.fn().mockRejectedValue(new Error('offline')))
    expect(await screen.findByText(/Can’t reach Habits/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible()
    expect(screen.queryByText('the page')).toBeNull()
  })
})
