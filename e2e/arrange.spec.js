import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { createUser, openSignedIn, restAs } from './helpers.js'

// v4.3 (owner): drag the sections of What's up? and Dawn into an own order.
const shot = (page, name) => page.screenshot({ path: `test-results/screens/${test.info().project.name}-${name}.png` })
const cards = (page) => page.locator('.card-section-title')
const headerHeight = (page) => page.locator('.app-header').evaluate((header) => header.getBoundingClientRect().height)

async function drag(page, fromName, toName) {
  const from = await page.getByRole('button', { name: `Move ${fromName}` }).boundingBox()
  const to = await page.getByRole('button', { name: `Move ${toName}` }).boundingBox()
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + 4, { steps: 12 })
  await shot(page, 'arrange-dragging')
  await page.mouse.up()
}

test('v4.3 arrange: drag ToDo’s to the top, the same after reload and on another device; Dawn by keyboard', async ({ page, browser }) => {
  const user = await createUser('arrange')
  await openSignedIn(page, user)
  await expect(cards(page)).toHaveText(['IBKR', 'Habits', 'Shopping', 'ToDo’s'])
  const other = await (await browser.newContext()).newPage()
  await openSignedIn(other, user)
  await expect(cards(other)).toHaveText(['IBKR', 'Habits', 'Shopping', 'ToDo’s'])
  const height = await headerHeight(page)

  await page.getByRole('button', { name: 'Arrange sections' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Arrange' })).toBeVisible()
  expect(await headerHeight(page)).toBe(height)
  await shot(page, 'arrange')
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`)).toEqual([])
  await drag(page, 'ToDo’s', 'IBKR')
  await expect(page.locator('.section-line-name')).toHaveText(['ToDo’s', 'IBKR', 'Habits', 'Shopping'])
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(cards(page)).toHaveText(['ToDo’s', 'IBKR', 'Habits', 'Shopping'])
  await expect(cards(other)).toHaveText(['ToDo’s', 'IBKR', 'Habits', 'Shopping'], { timeout: 10_000 })
  await expect.poll(async () => (await restAs(user, 'user_settings?select=section_order')).body[0].section_order[0]).toBe('todos')
  await page.reload()
  await expect(cards(page)).toHaveText(['ToDo’s', 'IBKR', 'Habits', 'Shopping'])

  // Dawn, with the keyboard; the other page keeps its order
  await page.getByRole('tab', { name: 'Dawn' }).click()
  await page.getByRole('button', { name: 'Arrange sections' }).click()
  await page.getByRole('button', { name: 'Move Calendar' }).press('Space')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  await expect(page.locator('.section-line-name')).toHaveText(['Due & overdue', 'Calendar'])
  // changing the page ends arranging
  await page.getByRole('tab', { name: 'What’s up?' }).click()
  await expect(cards(page)).toHaveText(['ToDo’s', 'IBKR', 'Habits', 'Shopping'])
  await page.getByRole('tab', { name: 'Dawn' }).click()
  await expect(cards(page)).toHaveText(['Due & overdue', 'Calendar'])
})
