// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import BrowserExtensionSettings from './BrowserExtensionSettings.jsx'

const browser = (name, more = {}) => ({ id: name, name, bridge: false, brave_sync: true, sync_on: true, last_seen_at: new Date().toISOString(), ...more })
const model = (browsers) => ({ browsers, editBrowser: vi.fn(), removeBrowser: vi.fn() })
beforeEach(() => vi.clearAllMocks())

it('Settings → Browser extension: the download, the steps and where the folder goes', () => {
  render(<BrowserExtensionSettings model={model([])} />)
  expect(screen.getByRole('link', { name: 'Download habits-brave-extension.zip' })).toHaveAttribute('href', '/extension/habits-brave-extension.zip')
  expect(within(screen.getByRole('region', { name: 'Install it' })).getAllByRole('listitem')).toHaveLength(4)
  expect(screen.getByText('C:\\Users\\<your name>\\Habits')).toBeVisible()
  expect(screen.getByText('~/Habits')).toBeVisible()
  expect(screen.getByText(/Brave for Android has no extensions/)).toBeVisible()
  expect(within(screen.getByRole('region', { name: 'On the phone, too: the bridge' })).getAllByRole('listitem')).toHaveLength(5)
  expect(screen.getByText(/None yet/)).toBeVisible()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('names a browser and makes it the bridge', async () => {
  const data = model([browser('Brave on Windows')])
  render(<BrowserExtensionSettings model={data} />)
  const name = screen.getByLabelText('Name of browser Brave on Windows')
  await userEvent.clear(name)
  await userEvent.type(name, 'Home PC{Enter}')
  expect(data.editBrowser).toHaveBeenCalledWith('Brave on Windows', { name: 'Home PC' })
  await userEvent.click(screen.getByRole('button', { name: 'Bridge' }))
  expect(data.editBrowser).toHaveBeenCalledWith('Brave on Windows', { bridge: true })
})

it('warns as long as two browsers are the bridge', () => {
  const { rerender } = render(<BrowserExtensionSettings model={model([browser('Home PC', { bridge: true }), browser('Laptop', { bridge: true })])} />)
  expect(screen.getByRole('alert')).toHaveTextContent('“Home PC” and “Laptop” are set up as the bridge')
  expect(screen.getAllByText(/Paused: two bridges/)).toHaveLength(2)
  rerender(<BrowserExtensionSettings model={model([browser('Home PC', { bridge: true }), browser('Laptop')])} />)
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByText(/Synced through “Home PC”/)).toBeVisible()
})
