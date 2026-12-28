// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import BrowserExtensionSettings from './BrowserExtensionSettings.jsx'

it('Settings → Browser extension: the download, four steps and where the folder goes', () => {
  render(<BrowserExtensionSettings />)
  expect(screen.getByRole('link', { name: 'Download habits-brave-extension.zip' })).toHaveAttribute('href', '/extension/habits-brave-extension.zip')
  expect(screen.getAllByRole('listitem')).toHaveLength(4)
  expect(screen.getByText('C:\\Users\\<your name>\\Habits')).toBeVisible()
  expect(screen.getByText('~/Habits')).toBeVisible()
  expect(screen.getByText(/Brave for Android has no extensions/)).toBeVisible()
})
