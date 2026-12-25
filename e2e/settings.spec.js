import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { createUser, openSignedIn } from './helpers.js'

const shot = (page, name) => page.screenshot({ path: `test-results/screens/${test.info().project.name}-${name}.png`, fullPage: true })

// v4.3 (owner): Settings has a start page with search, and a page per topic
test('v4.3 settings: search, open a page, back to the list', async ({ page }) => {
  await openSignedIn(page, await createUser('settings-menu'), '/#/settings')
  const menu = page.getByRole('navigation', { name: 'Settings' })
  await expect(menu.getByRole('link', { name: 'Sections and order 7 of 7 shown' })).toBeVisible()
  await expect(menu.getByRole('link')).toHaveCount(10)
  await page.waitForTimeout(400)
  await shot(page, 'settings-start')

  await page.getByLabel('Find a setting').fill('quiet')
  await expect(menu.getByRole('link')).toHaveCount(1)
  await menu.getByRole('link', { name: /^Reminders/ }).click()
  await expect(page).toHaveURL(/#\/settings\/reminders$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Reminders' })).toBeVisible()
  await expect(menu).toHaveCount(0)
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()

  for (const id of ['sections', 'habits', 'calendars', 'account', 'info']) {
    await page.goto(`/#/settings/${id}`)
    await expect(page.locator('.settings-page')).toBeVisible()
    await shot(page, `settings-${id}`)
  }
})

test('v4.3 settings on a computer: the list stays next to the open page', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 900 })
  await openSignedIn(page, await createUser('settings-wide'), '/#/settings')
  const menu = page.getByRole('navigation', { name: 'Settings' })
  await expect(page.getByRole('heading', { name: 'Sections and order' })).toBeVisible()
  await expect(menu.getByRole('link', { name: /^Sections and order/ })).toHaveAttribute('aria-current', 'page')
  await menu.getByRole('link', { name: /^To-dos/ }).click()
  await expect(page.getByRole('heading', { name: 'To-dos' })).toBeVisible()
  await expect(menu).toBeVisible()
  await page.goto('/#/settings')
  await page.waitForTimeout(400)
  await shot(page, 'settings-wide')
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`)).toEqual([])
})
