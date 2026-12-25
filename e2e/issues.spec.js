import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { createUser, openSignedIn, restAs, sessionFor } from './helpers.js'
import { localStack } from './local-stack.js'

const shot = (page, name) => page.screenshot({ path: `test-results/screens/${test.info().project.name}-${name}.png` })
const noViolations = async (page) => {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target).join(' ')}`)).toEqual([])
}

// v4.3 (owner): what stops working is said in the app
test('v4.3 a calendar that can’t be read: pop-up, triangle, window, card, status page – and gone when fixed', async ({ page }) => {
  const user = await createUser('issues')
  await openSignedIn(page, user, '/#/dawn')
  await expect(page.getByText(/No calendar yet/)).toBeVisible()
  const triangle = page.getByRole('button', { name: /^Problems/ })
  await expect(triangle).toHaveCount(0)

  // a calendar at an address that doesn't exist; the real sync tries to read it
  const added = await restAs(user, 'rpc/add_calendar', { method: 'POST', body: JSON.stringify({ cal_name: 'Work', cal_color: 'sky', cal_address: 'https://calendar.invalid/basic.ics' }) })
  expect(added.status).toBe(200)
  const stack = localStack()
  const session = await sessionFor(user)
  await fetch(`${stack.url}/functions/v1/calendar-sync`, { method: 'POST', headers: { apikey: stack.publishable, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }, body: '{}' })

  // one pop-up, and the triangle with a number
  const popUp = page.locator('.toast', { hasText: 'Calendar “Work” can’t be read' })
  await expect(popUp).toBeVisible()
  await expect(triangle).toHaveAccessibleName('Problems – 1 problem')
  await expect(triangle).toHaveText('1')
  await shot(page, 'issue-popup')
  await popUp.getByRole('button', { name: 'Show' }).click()
  const window = page.getByRole('dialog', { name: '1 problem' })
  await expect(window.getByText(/^calendar-sync · not readable · since \d\d:\d\d$/)).toBeVisible()
  await page.waitForTimeout(400)
  await noViolations(page)
  await shot(page, 'issue-window')

  // "Got it": the number goes, the triangle stays
  await window.getByRole('button', { name: 'Got it' }).click()
  await expect(window.getByRole('button', { name: 'Got it' })).toHaveCount(0)
  await window.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(triangle).toHaveText('')
  await expect.poll(async () => (await restAs(user, 'sync_issues?select=seen_at')).body[0].seen_at).not.toBeNull()

  // the card says it too
  await expect(page.locator('.calendar-section .notice-line')).toContainText('“Work” couldn’t be read.')
  await shot(page, 'issue-card')

  // Settings: on top of the start page, on the calendar's row, and the full list
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('button', { name: '1 problem: Calendar “Work”' })).toBeVisible()
  await shot(page, 'issue-settings')
  await page.goto('/#/settings/status')
  await expect(page.getByRole('region', { name: 'Everything the app depends on' }).getByRole('listitem')).toHaveCount(8)
  await expect(page.getByRole('region', { name: /^Error log/ })).toContainText('not fixed yet')
  await noViolations(page)
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-issue-status.png`, fullPage: true })

  // switched off: nothing is broken any more, and the log keeps it
  await restAs(user, `calendar_sources?id=eq.${added.body}`, { method: 'PATCH', body: JSON.stringify({ enabled: false }) })
  await expect(page.getByRole('region', { name: /^Error log/ })).toContainText('fixed after 1 min')
  await page.goto('/#/dawn')
  await expect(page.getByRole('heading', { level: 1, name: 'Dawn' })).toBeVisible()
  await expect(triangle).toHaveCount(0)
})

test('v4.3 the app’s server doesn’t answer: the saved copy stays, changes wait, and it comes back', async ({ page }) => {
  const user = await createUser('down')
  await restAs(user, 'habits', { method: 'POST', body: JSON.stringify({ name: 'Read', emoji: '📚', position: 1 }) })
  await openSignedIn(page, user, '/#/today')
  await expect(page.getByRole('button', { name: /^Habits/ })).toContainText('0 of 1')
  // the copy on the device is written a moment after loading
  await page.waitForTimeout(1500)

  await page.route('**/rest/v1/**', (route) => route.fulfill({ status: 503, body: 'busy' }))
  await page.reload()
  const box = page.locator('.server-down')
  await expect(box).toBeVisible({ timeout: 20_000 })
  await expect(box).toContainText(/copy saved at \d\d:\d\d/)
  await expect(page.locator('.offline-banner')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Habits/ })).toContainText('0 of 1')
  await page.getByRole('button', { name: /^Habits/ }).click()
  await expect(page.getByRole('button', { name: 'Add a habit' }).first()).toBeDisabled()
  // the opened section has finished fading in
  await page.waitForTimeout(400)
  await noViolations(page)
  await shot(page, 'issue-server')
  await box.getByRole('button', { name: 'Details' }).click()
  await expect(page.getByRole('dialog').getByText(/^supabase · 503 · since/)).toBeVisible()
  await page.keyboard.press('Escape')

  await page.unroute('**/rest/v1/**')
  await box.getByRole('button', { name: 'Try now' }).click()
  await expect(box).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Problems/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Add a habit' }).first()).toBeEnabled()
})
