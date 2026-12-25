import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { createUser, openSettingsSection, openSignedIn, restAs } from './helpers.js'

// v3.8 (owner): Settings → Modules – IBKR on/off, Garmin off / icon / section.
const settingsRow = async (user) => (await restAs(user, 'user_settings?select=ibkr_display,garmin_display')).body[0]

test('v3.8 modules: Garmin as a card on What’s up?, IBKR hidden, then Garmin off', async ({ page }) => {
  const user = await createUser('modules')
  await openSignedIn(page, user)
  // as before: the IBKR card and the Garmin icon
  await expect(page.locator('.card-section-title').first()).toHaveText('IBKR')
  await expect(page.getByRole('button', { name: 'Garmin' })).toBeVisible()

  await page.goto('/#/settings')
  await openSettingsSection(page, 'Modules')
  await page.getByRole('group', { name: 'Garmin' }).getByRole('button', { name: 'Section' }).click()
  await page.getByRole('group', { name: 'IBKR' }).getByRole('button', { name: 'Off' }).click()
  await expect.poll(() => settingsRow(user)).toEqual({ ibkr_display: 'off', garmin_display: 'section' })
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`)).toEqual([])

  // What's up?: Garmin is the first card, no IBKR card, no Garmin icon
  await page.goto('/#/today')
  await expect(page.locator('.card-section-title')).toHaveText(['Garmin', 'Habits', 'Shopping', 'ToDo’s'])
  await expect(page.getByRole('button', { name: 'Garmin', exact: true })).toHaveCount(0)
  const card = page.getByRole('button', { name: /^Garmin/ })
  await expect(card).toHaveAttribute('aria-expanded', 'false')
  await card.click()
  await expect(page.getByText(/No data from Garmin yet/)).toBeVisible()
  // with the IBKR card hidden, the IBKR brief's icon is in the header
  await expect(page.getByRole('button', { name: /^Morning brief/ })).toBeVisible()

  // Garmin off: gone everywhere
  // (the section is still open: Settings remembers it for this visit)
  await page.goto('/#/settings')
  await page.getByRole('group', { name: 'Garmin' }).getByRole('button', { name: 'Off' }).click()
  await expect.poll(async () => (await settingsRow(user)).garmin_display).toBe('off')
  await page.goto('/#/today')
  await expect(page.locator('.card-section-title')).toHaveText(['Habits', 'Shopping', 'ToDo’s'])
  await expect(page.getByRole('button', { name: /Garmin/ })).toHaveCount(0)
})

// v4.3 (owner): IBKR, Habits, Calendar, Shopping and ToDo's as icons, like Garmin
test('v4.3 sections as icons: the windows work like the cards, and the rest is behind More', async ({ page }) => {
  const user = await createUser('icons')
  await openSignedIn(page, user, '/#/settings')
  await openSettingsSection(page, 'Modules')
  for (const name of ['IBKR', 'Habits', 'Shopping', 'ToDo’s', 'Calendar']) {
    await page.getByRole('group', { name }).getByRole('button', { name: 'Icon' }).click()
    await expect(page.getByRole('group', { name }).getByRole('button', { name: 'Icon' })).toHaveAttribute('aria-pressed', 'true')
  }
  await page.goto('/#/today')
  await expect(page.getByText('Every section of this page is off or an icon.')).toBeVisible()
  // 6 sections and 3 briefs: four icons, More, and the gear
  await expect(page.locator('.header-tools > *')).toHaveCount(6)
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-icons.png` })

  // Shopping: add, tick, clear – and Undo works inside the window
  await page.getByRole('button', { name: 'Shopping' }).click()
  const shopping = page.getByRole('dialog', { name: 'Shopping' })
  await shopping.getByRole('button', { name: 'Add an item' }).click()
  await shopping.getByLabel('New item').fill('Oat milk')
  await shopping.getByLabel('New item').press('Enter')
  await shopping.getByRole('button', { name: 'Oat milk' }).click()
  await shopping.getByRole('button', { name: 'Clear ticked' }).click()
  await expect(shopping.getByRole('button', { name: 'Oat milk' })).toHaveCount(0)
  await shopping.getByRole('button', { name: 'Undo' }).click()
  await expect(shopping.getByRole('button', { name: 'Oat milk' })).toBeVisible()
  // Esc in the field closes the field, not the window
  await shopping.getByRole('button', { name: 'Add an item' }).click()
  await shopping.getByLabel('New item').press('Escape')
  await expect(shopping.getByLabel('New item')).toHaveCount(0)
  await expect(shopping).toBeVisible()
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`)).toEqual([])
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-icon-shopping.png` })
  await shopping.getByRole('button', { name: 'Close', exact: true }).click()

  // Habits: a habit added in the window, in a second window on top
  await page.getByRole('button', { name: 'Habits' }).click()
  const habits = page.getByRole('dialog', { name: 'Habits' })
  await habits.getByRole('button', { name: 'Add a habit' }).first().click()
  await expect(page.getByRole('dialog')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-icon-habits.png` })
  await habits.getByRole('button', { name: 'Close', exact: true }).click()

  // More lists the others; ToDo's opens from there or from the header
  await page.getByRole('button', { name: /^More/ }).click()
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-more.png` })
  await page.getByRole('dialog', { name: 'More' }).getByRole('button', { name: /^Calendar/ }).click()
  const calendar = page.getByRole('dialog', { name: 'Calendar' })
  await expect(calendar.getByText(/No calendar yet/)).toBeVisible()
  // to Settings and back: no window is left open
  await calendar.getByRole('link', { name: /Settings/ }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
