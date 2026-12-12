import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { createUser, openSettingsSection, openSignedIn, restAs } from './helpers.js'

const shot = (page, name) =>
  page.screenshot({ path: `test-results/screens/${test.info().project.name}-${name}.png`, fullPage: true })

// v4.1: the pages Trilium shows (embed.html). Same sign-in as the app;
// nothing from the account is loaded until Settings → Trilium widgets is on.
const setSwitch = (user, on) =>
  restAs(user, 'user_settings?on_conflict=user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({ user_id: user.id, trilium_widgets: on }),
  })

test('signed out: the sign-in form inside the embed page', async ({ page }) => {
  await page.goto('/embed.html?page=todos')
  await expect(page.getByLabel('Email address')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Send code' })).toBeVisible()
})

test('switched off: only the off message, no data asked for; on: the page', async ({ page }) => {
  const user = await createUser('embed')
  const dataRequests = []
  page.on('request', (request) => {
    if (/\/rest\/v1\/(todo_|shopping_|habit)/.test(request.url())) dataRequests.push(request.url())
  })

  await openSignedIn(page, user, '/embed.html?page=todos')
  await expect(page.getByRole('heading', { name: 'Trilium widgets are switched off' })).toBeVisible()
  await expect(page.getByText(/Settings → Trilium widgets\. Nothing from your account is loaded here until then\./)).toBeVisible()
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`)).toEqual([])
  expect(dataRequests).toEqual([])
  // nothing recorded as "last used" while off
  expect((await restAs(user, 'user_settings?select=trilium_last_seen_at')).body[0]?.trilium_last_seen_at ?? null).toBeNull()

  // switched on (e.g. on the phone) → the open page follows without a reload
  expect((await setSwitch(user, true)).status).toBeLessThan(300)
  await expect(page.getByRole('heading', { name: 'All', exact: true })).toBeVisible({ timeout: 15_000 })
  await expect.poll(async () => (await restAs(user, 'user_settings?select=trilium_last_seen_at')).body[0].trilium_last_seen_at).not.toBeNull()

  // switched off again → the page goes away
  await setSwitch(user, false)
  await expect(page.getByRole('heading', { name: 'Trilium widgets are switched off' })).toBeVisible({ timeout: 15_000 })
})

test('unknown or missing page: says so', async ({ page }) => {
  await page.goto('/embed.html?page=settings')
  await expect(page.getByRole('heading', { name: 'Unknown page' })).toBeVisible()
  await page.goto('/embed.html')
  await expect(page.getByRole('heading', { name: 'Unknown page' })).toBeVisible()
})

test('Settings → Trilium widgets: switch on, the guide and download, then “Connected”', async ({ page, context }) => {
  const user = await createUser('embed-settings')
  await openSignedIn(page, user, '/#/settings')
  await openSettingsSection(page, 'Trilium widgets')
  await expect(page.getByText(/While this is off, the Trilium pages of the app show only/)).toBeVisible()
  await page.getByRole('button', { name: 'Use the Trilium widgets' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Not used from Trilium yet' })).toBeVisible()
  const download = page.getByRole('link', { name: 'Download habits-trilium-widgets.zip' })
  const response = await page.request.get(await download.getAttribute('href'))
  expect(response.status()).toBe(200)
  expect((await response.body()).subarray(0, 2).toString()).toBe('PK')
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`)).toEqual([])

  // a Trilium page opens (same browser = already signed in) → Settings says "Connected"
  const widget = await context.newPage()
  await widget.goto('/embed.html?page=todos')
  await expect(widget.getByRole('heading', { name: 'All', exact: true })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: /^Connected · last used from Trilium/ })).toBeVisible({ timeout: 15_000 })
})

test('the embed page checks the switch a few times, not in a loop', async ({ page }) => {
  const user = await createUser('embed-calm')
  await setSwitch(user, true)
  let checks = 0
  page.on('request', (request) => {
    if (request.url().includes('/rpc/trilium_widgets_check')) checks += 1
  })
  await openSignedIn(page, user, '/embed.html?page=todos')
  await expect(page.getByRole('heading', { name: 'All', exact: true })).toBeVisible()
  await page.waitForTimeout(4000)
  expect(checks).toBeLessThanOrEqual(4)
})

test.describe('To-Do page in a wide Trilium note', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('add, star, details with due date, tick off, find it in History, reopen it', async ({ page }) => {
    const user = await createUser('embed-todos')
    await setSwitch(user, true)
    await openSignedIn(page, user, '/embed.html?page=todos')

    const lists = page.getByRole('navigation', { name: 'Lists' })
    const middle = page.getByRole('region', { name: 'Tasks' })
    const detail = page.getByRole('region', { name: 'Task details' })
    await expect(middle.getByRole('heading', { name: 'All' })).toBeVisible()
    await expect(detail.getByText('Pick a task to see its details.')).toBeVisible()

    await middle.getByLabel('Add a task to All').fill('Write the yearly review')
    await middle.getByLabel('Add a task to All').press('Enter')
    await middle.getByRole('button', { name: 'Mark important: Write the yearly review' }).click()
    await expect(lists.getByRole('link', { name: /Important\s*1/ })).toBeVisible()

    // details open on the right, the list stays in the middle
    await middle.getByRole('link', { name: /Write the yearly review/ }).click()
    await expect(detail.getByLabel('Task title')).toHaveValue('Write the yearly review')
    await expect(middle.getByRole('heading', { name: 'All' })).toBeVisible()
    await detail.getByLabel('Add due date').fill('2026-12-31')
    await expect.poll(async () => (await restAs(user, 'todo_tasks?select=due_date,important')).body).toEqual([{ due_date: '2026-12-31', important: true }])
    await shot(page, 'embed-todos')
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`)).toEqual([])

    // ticked off → in History under Today
    await middle.getByRole('button', { name: 'Mark done: Write the yearly review' }).click()
    await lists.getByRole('link', { name: 'History' }).click()
    const history = page.getByRole('region', { name: 'History' })
    await expect(history.getByRole('heading', { name: /^Today/ })).toBeVisible()
    await expect(history.getByRole('link', { name: /Write the yearly review/ })).toBeVisible()
    await shot(page, 'embed-history')

    // reopened from History → open again, gone from History
    await history.getByRole('button', { name: 'Mark not done: Write the yearly review' }).click()
    await expect(history.getByText('Nothing done yet.')).toBeVisible()
    await expect.poll(async () => (await restAs(user, 'todo_tasks?select=completed_at')).body).toEqual([{ completed_at: null }])
  })
})

test('Shopping page: Enter adds and keeps the field, a pasted list, tick, clear ticked, undo', async ({ page }) => {
  const user = await createUser('embed-shopping')
  await setSwitch(user, true)
  await openSignedIn(page, user, '/embed.html?page=shopping')
  await expect(page.getByRole('heading', { name: 'Shopping' })).toBeVisible()
  const field = page.getByLabel('New item')

  await field.fill('Oat milk')
  await field.press('Enter')
  await field.fill('Coffee')
  await field.press('Enter')
  await expect(field).toBeFocused()
  await expect(field).toHaveValue('')

  // a pasted list: one item per line, blank lines left out
  await field.focus()
  await page.evaluate(() => {
    const data = new DataTransfer()
    data.setData('text/plain', 'Apples\n\n  Bread  \r\nButter\n')
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  })
  await expect(page.getByText('3 items added')).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'to buy' })).toHaveText('5 to buy')
  await expect.poll(async () => (await restAs(user, 'shopping_items?select=title&order=position')).body.map((row) => row.title))
    .toEqual(['Oat milk', 'Coffee', 'Apples', 'Bread', 'Butter'])
  await shot(page, 'embed-shopping')
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`)).toEqual([])

  // tick, clear ticked, undo
  await page.getByRole('button', { name: 'Coffee' }).click()
  await expect(page.getByRole('button', { name: 'Coffee' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Clear ticked' }).click()
  await expect(page.getByRole('button', { name: 'Coffee' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: 'Coffee' })).toBeVisible()
  await expect.poll(async () => (await restAs(user, 'shopping_items?select=title')).body.length).toBe(5)

  // double click renames
  await page.getByRole('button', { name: 'Bread' }).dblclick()
  await page.getByLabel('Rename Bread').fill('Rye bread')
  await page.getByLabel('Rename Bread').press('Enter')
  await expect(page.getByRole('button', { name: 'Rye bread' })).toBeVisible()
})
