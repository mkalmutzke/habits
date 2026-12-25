import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { createUser, openSettingsSection, openSignedIn, restAs, sessionFor } from './helpers.js'
import { localStack } from './local-stack.js'

// Test plan v3 TS-H (habit week grid on What's up?), v2 TS-H/TS-O (cloud,
// offline) and TS-S5 (isolation).

const shot = (page, name) =>
  page.screenshot({ path: `test-results/screens/${test.info().project.name}-${name}.png`, fullPage: true })

// The day buttons of a habit's row (4 since v3.1), oldest first – the last one is today.
const dayButtons = (page, name) => page.getByRole('button', { name: new RegExp(`^${name}, \\w+ \\d+ \\w+: (done|not done|on a break)`) })
const todayButton = (page, name) => dayButtons(page, name).last()

// The section starts folded every time the app opens (owner, mockup review).
// v3.8: waits for the card first – right after a reload it isn't there yet,
// and checking too early left it folded (the drag test failed that way).
async function showHabits(page) {
  const header = page.getByRole('button', { name: /^Habits/ })
  await expect(header).toBeVisible()
  if ((await header.getAttribute('aria-expanded')) === 'false') await header.click()
}

async function addHabit(page, name) {
  // the welcome card's button, or the small ＋ once there are habits
  const add = page.getByRole('button', { name: /^(Add your first habit|Add a habit)$/ }).first()
  await expect(add).toBeVisible()
  await add.click()
  await page.getByRole('dialog').getByLabel('Habit name').fill(name)
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(todayButton(page, name)).toBeVisible()
}

test('TS-H1/H2 the grid shows 4 days (v3.1); ticking today and a past day is saved', async ({ page }) => {
  const user = await createUser('habit')
  await openSignedIn(page, user)
  await addHabit(page, 'Drink water')
  await expect(dayButtons(page, 'Drink water')).toHaveCount(4)

  await todayButton(page, 'Drink water').click()
  await expect(todayButton(page, 'Drink water')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('1 of 1 today')).toBeVisible()
  await dayButtons(page, 'Drink water').first().click()
  await expect(dayButtons(page, 'Drink water').first()).toHaveAttribute('aria-pressed', 'true')

  // straight from the database, like another device would read it
  await expect.poll(async () => (await restAs(user, 'habit_completions?select=day')).body.length).toBe(2)
  const habits = await restAs(user, 'habits?select=name,emoji')
  expect(habits.body).toEqual([{ name: 'Drink water', emoji: '🐕' }])

  // the open grid passes the accessibility rules (TS-Q1)
  await page.waitForTimeout(800)
  await page.screenshot({ path: `test-results/screens/${test.info().project.name}-habit-grid.png` })
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`)).toEqual([])

  // v3.8 (owner): tap again = a break (kept as a row with status "break"),
  // tap once more = cleared
  const past = dayButtons(page, 'Drink water').first()
  await past.click()
  await expect(past).toHaveAttribute('aria-pressed', 'mixed')
  await expect(past).toHaveAccessibleName(/: on a break – tap to clear$/)
  await expect
    .poll(async () => (await restAs(user, 'habit_completions?select=day,status&order=day')).body.map((row) => row.status))
    .toEqual(['break', 'done'])
  await past.click()
  await expect(past).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(async () => (await restAs(user, 'habit_completions?select=day')).body.length).toBe(1)

  // fresh start: folded, and still ticked when opened
  await page.reload()
  await expect(page.getByRole('button', { name: /^Habits/, expanded: false })).toHaveAttribute('aria-expanded', 'false')
  await showHabits(page)
  await expect(todayButton(page, 'Drink water')).toHaveAttribute('aria-pressed', 'true')
})

test('v3.8 breaks: a break today counts in “x of y”; the monthly limit in Settings turns break into clear', async ({ page }) => {
  const user = await createUser('breaks')
  await openSignedIn(page, user)
  await addHabit(page, 'Gym')
  await todayButton(page, 'Gym').click()
  await todayButton(page, 'Gym').click()
  await expect(todayButton(page, 'Gym')).toHaveAttribute('aria-pressed', 'mixed')
  await expect(page.getByText('1 of 1 today · 1 on a break')).toBeVisible()
  await todayButton(page, 'Gym').click()
  await expect(page.getByText('0 of 1 today')).toBeVisible()

  // Settings → Habit breaks: 1 per month
  await page.goto('/#/settings')
  await openSettingsSection(page, 'Habit breaks')
  await page.getByLabel(/Breaks per habit and month/).selectOption('1')
  await expect.poll(async () => (await restAs(user, 'user_settings?select=habit_break_limit')).body[0]?.habit_break_limit).toBe(1)

  // the one break of this month is used on the 1st (written straight to the
  // database); then a done day today: a second tap clears it
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Zurich' })
  test.skip(today.endsWith('-01'), 'no other day of this month before today')
  const [gym] = (await restAs(user, 'habits?select=id')).body
  await restAs(user, 'habit_completions', { method: 'POST', body: JSON.stringify({ habit_id: gym.id, day: `${today.slice(0, 7)}-01`, status: 'break' }) })
  await page.goto('/#/today')
  await showHabits(page)
  await todayButton(page, 'Gym').click()
  await expect(todayButton(page, 'Gym')).toHaveAccessibleName(/: done – tap to clear$/)
  await todayButton(page, 'Gym').click()
  await expect(todayButton(page, 'Gym')).toHaveAttribute('aria-pressed', 'false')
})

test('v3.8 month view: the calendar icon opens this and last month; days show done and breaks; readable', async ({ page }) => {
  const user = await createUser('months')
  await openSignedIn(page, user)
  await addHabit(page, 'Walk')
  await todayButton(page, 'Walk').click()
  await expect(page.getByText('1 of 1 today')).toBeVisible()

  await page.getByRole('button', { name: 'Habit months' }).click()
  const window = page.getByRole('dialog', { name: 'Habit months' })
  await expect(window.getByRole('region')).toHaveCount(2)
  await expect(window.getByRole('button', { name: /: all done, 1 of 1 done$/ })).toHaveCount(1)
  await expect(window.getByRole('heading', { level: 3 }).first()).toContainText('1 complete')
  await page.waitForTimeout(400)
  await shot(page, 'habit-months')
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`)).toEqual([])
  await window.getByRole('button', { name: 'Close' }).click()
  await expect(window).toHaveCount(0)
})

test('TS-H5 starts folded; folded shows only the count, no icons', async ({ page }) => {
  const user = await createUser('fold')
  await openSignedIn(page, user)
  await addHabit(page, 'Gym')
  await page.getByRole('button', { name: /^Habits/, expanded: true }).click()
  await expect(dayButtons(page, 'Gym')).toHaveCount(0)
  await expect(page.getByText('0 of 1 today')).toBeVisible()
  await expect(page.locator('.habit-section').getByText('🐕')).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: /^Habits/, expanded: false })).toBeVisible()
})

test('TS-H7 the dialog offers the four icons; rename and delete a habit', async ({ page }) => {
  const user = await createUser('edit')
  await openSignedIn(page, user)
  await page.getByRole('button', { name: 'Add your first habit' }).click()
  const icons = page.getByRole('dialog').getByRole('group', { name: 'Icon' }).getByRole('button')
  await expect(icons).toHaveText(['🐕Dog', '🏃Sport', '💊Medication', '✨Other'])
  await icons.nth(2).click()
  await page.getByRole('dialog').getByLabel('Habit name').fill('Read')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(todayButton(page, 'Read')).toBeVisible()
  expect((await restAs(user, 'habits?select=emoji')).body).toEqual([{ emoji: '💊' }])

  await page.getByRole('button', { name: 'Read – edit' }).click()
  await page.getByRole('dialog').getByLabel('Habit name').fill('Read 10 pages')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(todayButton(page, 'Read 10 pages')).toBeVisible()

  await page.getByRole('button', { name: 'Read 10 pages – edit' }).click()
  await page.getByRole('button', { name: 'Delete habit' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Add your first habit' })).toBeVisible()
  await expect.poll(async () => (await restAs(user, 'habits?select=id')).body.length).toBe(0)
})

test('TS-H8 a change on one device appears live on the other', async ({ browser }) => {
  const user = await createUser('live')
  const phone = await (await browser.newContext()).newPage()
  const laptop = await (await browser.newContext()).newPage()
  await openSignedIn(phone, user)
  await openSignedIn(laptop, user)
  await expect(laptop.getByRole('button', { name: 'Add your first habit' })).toBeVisible()

  await addHabit(phone, 'Meditate')
  // no reload on the laptop – the change arrives through Realtime
  await expect(laptop.getByRole('button', { name: /^Habits/, expanded: false })).toBeVisible({ timeout: 10_000 })
  await showHabits(laptop)
  await todayButton(laptop, 'Meditate').click()
  await expect(todayButton(phone, 'Meditate')).toHaveAttribute('aria-pressed', 'true', { timeout: 10_000 })
})

// (Starting the app while offline needs the service worker – TS-O3 in pwa.spec.js.)
test('TS-H9 offline: everything visible, changes switched off', async ({ page, context }) => {
  const user = await createUser('offline')
  await openSignedIn(page, user)
  await addHabit(page, 'Stretch')

  await context.setOffline(true)
  await expect(page.getByText('Offline – you can look at everything')).toBeVisible()
  await expect(todayButton(page, 'Stretch')).toBeVisible()
  await expect(todayButton(page, 'Stretch')).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Add a habit' })).toBeDisabled()

  await context.setOffline(false)
  await expect(page.getByText('Offline – you can look at everything')).toBeHidden()
  await expect(todayButton(page, 'Stretch')).toBeEnabled()
})

test('TS-S5 another user sees none of my habits, also not live', async ({ browser }) => {
  const me = await createUser('me')
  const other = await createUser('other')
  const myPage = await (await browser.newContext()).newPage()
  const otherPage = await (await browser.newContext()).newPage()
  await openSignedIn(myPage, me)
  await openSignedIn(otherPage, other)
  await addHabit(myPage, 'Secret habit')

  await otherPage.waitForTimeout(2000)
  await expect(otherPage.getByText('Secret habit')).toHaveCount(0)
  expect((await restAs(other, 'habits?select=id')).body).toEqual([])
})

// v3.3 (test plan TS-O): reorder habits by dragging the grip
const habitNames = (page) => page.locator('.wg-row:not(.wg-head) .wg-name')

async function dragGrip(page, fromName, toName) {
  const from = await page.getByRole('button', { name: `Move ${fromName}` }).boundingBox()
  const to = await page.getByRole('button', { name: `Move ${toName}` }).boundingBox()
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + 4, { steps: 12 })
  await page.mouse.up()
}

test('TS-O6/O7/O10 v3.3: drag a habit to the top – saved with one change, the same after reload', async ({ page }) => {
  const user = await createUser('order')
  await openSignedIn(page, user)
  for (const name of ['Walk', 'Read', 'Stretch']) await addHabit(page, name)
  await showHabits(page)
  await expect(habitNames(page)).toHaveText([/Walk/, /Read/, /Stretch/])
  const before = (await restAs(user, 'habits?select=name,position&order=position')).body

  await dragGrip(page, 'Stretch', 'Walk')
  await expect(habitNames(page)).toHaveText([/Stretch/, /Walk/, /Read/])
  await expect.poll(async () => (await restAs(user, 'habits?select=name&order=position')).body.map((row) => row.name)).toEqual(['Stretch', 'Walk', 'Read'])
  // only the moved habit got a new position (TS-O10)
  const after = (await restAs(user, 'habits?select=name,position&order=position')).body
  const changed = after.filter((row) => before.find((old) => old.name === row.name).position !== row.position)
  expect(changed.map((row) => row.name)).toEqual(['Stretch'])

  await page.reload()
  await showHabits(page)
  await expect(habitNames(page)).toHaveText([/Stretch/, /Walk/, /Read/])
  // v3.5: habits are no longer on the Week page (the Garmin card took their place)
})

test('TS-O8/O9 v3.3: the new order arrives live on the other device; dragging ticks nothing', async ({ browser }) => {
  const user = await createUser('order-live')
  const phone = await (await browser.newContext()).newPage()
  const laptop = await (await browser.newContext()).newPage()
  await openSignedIn(phone, user)
  for (const name of ['Walk', 'Read']) await addHabit(phone, name)
  await openSignedIn(laptop, user)
  await expect(laptop.getByRole('button', { name: /^Habits 0 of 2 today/, expanded: false })).toBeVisible()
  await showHabits(phone)
  await showHabits(laptop)

  await dragGrip(phone, 'Read', 'Walk')
  await expect(habitNames(laptop)).toHaveText([/Read/, /Walk/], { timeout: 10_000 })
  expect((await restAs(user, 'habit_completions?select=day')).body).toEqual([])
})

test('TS-O11 v3.3: with reduce motion, reordering still works', async ({ browser }) => {
  const user = await createUser('order-calm')
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage()
  await openSignedIn(page, user)
  for (const name of ['Walk', 'Read']) await addHabit(page, name)
  await showHabits(page)
  // drag Walk below Read: drop at the bottom edge of Read's row
  const last = await page.getByRole('button', { name: 'Move Read' }).boundingBox()
  const grip = await page.getByRole('button', { name: 'Move Walk' }).boundingBox()
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
  await page.mouse.down()
  await page.mouse.move(last.x + last.width / 2, last.y + last.height, { steps: 12 })
  await page.mouse.up()
  await expect(habitNames(page)).toHaveText([/Read/, /Walk/])
})

// v4.2: a 1×1 PNG – enough for the browser to read, shrink and save as WebP
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

test('v4.2 a habit gets a picture: shrunk to WebP, in the owner’s folder, removed again', async ({ page }) => {
  const user = await createUser('picture')
  await openSignedIn(page, user)
  await addHabit(page, 'Walk the dog')
  await page.getByRole('button', { name: 'Walk the dog – edit' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit habit' })
  await expect(dialog.getByText('No picture yet.')).toBeVisible()

  await dialog.getByLabel('Choose a picture').setInputFiles({ name: 'dog.png', mimeType: 'image/png', buffer: PNG })
  await expect(dialog.getByRole('img', { name: 'Picture of Walk the dog' })).toBeVisible()
  const [habit] = (await restAs(user, 'habits?select=picture_path')).body
  expect(habit.picture_path).toMatch(new RegExp(`^${user.id}/[0-9a-f-]+-[0-9a-z]+\\.webp$`))
  // the link the app shows is a signed one (the bucket is private)
  expect(await dialog.getByRole('img', { name: 'Picture of Walk the dog' }).getAttribute('src')).toContain('/storage/v1/object/sign/habit-pictures/')

  // full screen and back
  await dialog.getByRole('button', { name: 'Show the picture of Walk the dog full screen' }).click()
  await expect(page.getByRole('dialog', { name: 'Walk the dog' })).toBeVisible()
  await page.getByRole('dialog', { name: 'Walk the dog' }).getByRole('button', { name: 'Close', exact: true }).click()

  // a second picture replaces the first; the old file is deleted
  await dialog.getByLabel('Choose a picture').setInputFiles({ name: 'dog2.png', mimeType: 'image/png', buffer: PNG })
  await expect.poll(async () => (await restAs(user, 'habits?select=picture_path')).body[0].picture_path).not.toBe(habit.picture_path)
  await expect.poll(() => pictureFiles(user)).toHaveLength(1)

  await dialog.getByRole('button', { name: 'Remove' }).click()
  await expect(dialog.getByText('No picture yet.')).toBeVisible()
  expect((await restAs(user, 'habits?select=picture_path')).body).toEqual([{ picture_path: null }])
  await expect.poll(() => pictureFiles(user)).toHaveLength(0)
})

// the files in the user's picture folder, as the user sees them
async function pictureFiles(user) {
  const stack = localStack()
  const session = await sessionFor(user)
  const response = await fetch(`${stack.url}/storage/v1/object/list/habit-pictures`, {
    method: 'POST',
    headers: { apikey: stack.publishable, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefix: user.id }),
  })
  if (!response.ok) throw new Error(`list failed: ${response.status}`)
  return response.json()
}
