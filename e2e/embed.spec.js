import { execFileSync } from 'node:child_process'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { createUser, openSettingsSection, openSignedIn, restAs } from './helpers.js'
import { localStack } from './local-stack.js'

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
  // (v4.4: a narrow note starts with the lists)
  await expect(page.getByRole('navigation', { name: 'Lists', exact: true })).toBeVisible({ timeout: 15_000 })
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
  await expect(widget.getByRole('navigation', { name: 'Lists', exact: true })).toBeVisible()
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
  await expect(page.getByRole('navigation', { name: 'Lists', exact: true })).toBeVisible()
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

// v4.2: a 1×1 PNG for the picture tests
const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

// drops (or pastes) a picture the way Trilium's frame gets it from the desktop
function sendPicture(page, how, selector) {
  return page.evaluate(
    ([base64, kind, target]) => {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
      const transfer = new DataTransfer()
      transfer.items.add(new File([bytes], 'dog.png', { type: 'image/png' }))
      const element = target ? document.querySelector(target) : document.body
      const event =
        kind === 'drop'
          ? new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true })
          : new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true })
      element.dispatchEvent(event)
    },
    [PNG_BASE64, how, selector],
  )
}

test('v4.2 Habits page: the grid, a habit’s details, a picture dropped and pasted, the edit window', async ({ page }) => {
  const user = await createUser('embed-habits')
  await setSwitch(user, true)
  await restAs(user, 'habits', {
    method: 'POST',
    body: JSON.stringify([
      { user_id: user.id, name: 'Walk', emoji: '🐕', position: 1 },
      { user_id: user.id, name: 'Read', emoji: '✨', position: 2 },
    ]),
  })
  await openSignedIn(page, user, '/embed.html?page=habits')

  // the first habit is selected; its details sit next to the grid
  const details = page.getByRole('article', { name: 'Walk – details' })
  await expect(details).toBeVisible()
  await expect(details.getByText('No picture yet – choose one, or drop or paste it here.')).toBeVisible()
  await expect(details.getByText('None', { exact: true })).toBeVisible()

  // ticking works as in the app
  await page.getByRole('button', { name: /^Walk, \w+ \d+ \w+: not done/ }).last().click()
  await expect.poll(async () => (await restAs(user, 'habit_completions?select=day')).body.length).toBe(1)
  await expect(details.getByText('1 day done')).toBeVisible()

  // a dropped picture is saved for the selected habit
  await sendPicture(page, 'drop', '.habit-details .habit-picture')
  await expect(details.getByRole('img', { name: 'Picture of Walk' })).toBeVisible()
  const first = (await restAs(user, 'habits?select=picture_path&name=eq.Walk')).body[0].picture_path
  expect(first).toMatch(new RegExp(`^${user.id}/.+\\.webp$`))

  // pasted anywhere on the page: replaces it
  await sendPicture(page, 'paste')
  await expect.poll(async () => (await restAs(user, 'habits?select=picture_path&name=eq.Walk')).body[0].picture_path).not.toBe(first)
  await shot(page, 'embed-habits')
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`)).toEqual([])

  // another habit's name shows its details
  await page.getByRole('button', { name: 'Read – details' }).click()
  await expect(page.getByRole('article', { name: 'Read – details' })).toBeVisible()

  // "Edit habit…" opens the app's window (the picture stays in the panel)
  await page.getByRole('button', { name: 'Edit habit…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit habit' })
  await dialog.getByLabel('Habit name').fill('Read 10 pages')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('article', { name: 'Read 10 pages – details' })).toBeVisible()
  expect((await restAs(user, 'habits?select=name&order=position')).body).toEqual([{ name: 'Walk' }, { name: 'Read 10 pages' }])
})

// v4.2: a brief as brief-ingest stores it. Only the server writes briefs, and
// only for the owner account – so the test writes it straight into the local
// test database (its Docker container).
// the browser's day, not the database's (UTC): they differ after midnight
const TODAY = "(now() at time zone 'Europe/Zurich')::date"
function storeBrief(user, kind, headline) {
  const content = JSON.stringify({ sections: [{ heading: 'Top', items: [{ headline, url: 'https://example.com/a', source: 'Example' }] }] })
  const sql = `insert into public.briefs (user_id, kind, for_day, content) values ('${user.id}', '${kind}', ${TODAY}, $json$${content}$json$::jsonb)`
  execFileSync('docker', ['exec', 'supabase_db_habit-tracker', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q', '-c', sql])
}

test('v4.2 Briefs page: tabs, opening marks a brief as seen, a subnote shows one brief, a brief switched off says so', async ({ page }) => {
  const user = await createUser('embed-briefs')
  await setSwitch(user, true)
  storeBrief(user, 'world', 'Something happened in the world')
  storeBrief(user, 'jobs', 'A new job programme')
  await openSignedIn(page, user, '/embed.html?page=briefs')

  // the tabs in the order of the subnotes; the first one is open – and seen
  const tabs = page.getByRole('tablist', { name: 'Briefs' }).getByRole('tab')
  await expect(tabs).toHaveText(['World news', /^Canada jobs brief/, 'Morning brief'])
  await expect(page.getByRole('heading', { name: 'World news', level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: /Something happened in the world/ })).toHaveAttribute('href', 'https://example.com/a')
  await expect.poll(async () => (await restAs(user, 'briefs?select=seen_on&kind=eq.world')).body[0].seen_on).not.toBeNull()
  // the jobs brief is still new (amber dot) until its tab is opened
  expect((await restAs(user, 'briefs?select=seen_on&kind=eq.jobs')).body[0].seen_on).toBeNull()
  await expect(tabs.nth(1)).toContainText('(new)')
  await tabs.nth(1).click()
  await expect(page.getByRole('link', { name: /A new job programme/ })).toBeVisible()
  await expect.poll(async () => (await restAs(user, 'briefs?select=seen_on&kind=eq.jobs')).body[0].seen_on).not.toBeNull()
  await shot(page, 'embed-briefs')
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`)).toEqual([])

  // a subnote: one brief, no tabs
  await page.goto('/embed.html?page=briefs&part=ibkr')
  await expect(page.getByRole('heading', { name: 'Morning brief', level: 1 })).toBeVisible()
  await expect(page.getByText(/No brief yet/)).toBeVisible()
  await expect(page.getByRole('tablist')).toHaveCount(0)

  // switched off in the app's Settings → the subnote says so; the tab goes
  await restAs(user, 'user_settings?on_conflict=user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({ user_id: user.id, brief_ibkr_on: false }),
  })
  await expect(page.getByRole('heading', { name: 'Morning brief – switched off in the app' })).toBeVisible({ timeout: 15_000 })
  await page.goto('/embed.html?page=briefs')
  await expect(page.getByRole('tablist', { name: 'Briefs' }).getByRole('tab')).toHaveCount(2)
})

test('v4.2 Stats page: Garmin and Servers side by side, a subnote shows one, a part switched off says so', async ({ page }) => {
  const user = await createUser('embed-stats')
  await setSwitch(user, true)
  // server health on (it starts off in the app), one server that reported
  await restAs(user, 'user_settings?on_conflict=user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({ user_id: user.id, server_display: 'icon' }),
  })
  const added = await restAs(user, 'rpc/add_server', { method: 'POST', body: JSON.stringify({ server_name: 'web-1', server_provider: 'netcup' }) })
  const report = await fetch(`${localStack().url}/functions/v1/server-ingest`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${added.body.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ cpu: 12, load1: 0.3, load5: 0.2, load15: 0.1, memory_used_mb: 2048, memory_total_mb: 8192, disk_used_gb: 40, disk_total_gb: 160, uptime_s: 90_000 }),
  })
  expect(report.ok).toBe(true)
  // a Garmin day as garmin-sync stores it (the server writes these – straight into the local test database)
  execFileSync('docker', ['exec', 'supabase_db_habit-tracker', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q', '-c',
    `insert into public.garmin_days (user_id, day, steps, resting_hr) values ('${user.id}', ${TODAY}, 8421, 52)`])

  await openSignedIn(page, user, '/embed.html?page=stats')
  await expect(page.getByRole('heading', { name: 'Garmin', level: 2 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Servers', level: 2 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'web-1' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Refresh' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Period' })).toBeVisible()
  await shot(page, 'embed-stats')
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`)).toEqual([])

  // a subnote: only Garmin
  await page.goto('/embed.html?page=stats&part=garmin')
  await expect(page.getByRole('heading', { name: 'Garmin', level: 2 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Servers', level: 2 })).toHaveCount(0)

  // Garmin switched off in Settings → Sections and order: the subnote says so, the page keeps the servers
  await restAs(user, 'user_settings?on_conflict=user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({ user_id: user.id, garmin_display: 'off' }),
  })
  await expect(page.getByRole('heading', { name: 'Garmin – switched off in the app' })).toBeVisible({ timeout: 15_000 })
  await page.goto('/embed.html?page=stats')
  await expect(page.getByRole('heading', { name: 'Servers', level: 2 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Garmin', level: 2 })).toHaveCount(0)
})
