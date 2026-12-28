import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { createUser, openSignedIn, restAs } from './helpers.js'

const shot = (page, name) => page.screenshot({ path: `test-results/screens/${test.info().project.name}-${name}.png`, fullPage: true })
const rest = (user, path, rows) => restAs(user, path, { method: 'POST', body: JSON.stringify(rows) })
const live = async (user, table) => (await restAs(user, `${table}?select=*&deleted_at=is.null&order=${table === 'bookmarks' ? 'position' : 'created_at'}`)).body

async function axeIsHappy(page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target).join(' ')}`)).toEqual([])
}

const choose = async (page, name) => {
  await page.getByRole('button', { name: /^Show: / }).click()
  await page.getByRole('list', { name: 'Show' }).getByRole('button', { name }).click()
}

// v4.4: Lists → Bookmarks
test('Bookmarks: the dropdown, add, folders, move, order, delete with undo, restore', async ({ page }) => {
  const user = await createUser('bookmarks')
  await openSignedIn(page, user, '/#/lists')
  await expect(page.getByRole('button', { name: 'New list' })).toBeVisible()
  await choose(page, 'Bookmarks')
  await expect(page.getByRole('button', { name: 'New list' })).toHaveCount(0)

  await page.getByRole('button', { name: 'New folder' }).click()
  await page.getByLabel('Name').fill('Travel')
  await page.getByRole('button', { name: 'Create folder' }).click()
  const add = async (address, name, folder) => {
    await page.getByRole('button', { name: 'Add bookmark' }).click()
    await page.getByLabel('Address').fill(address)
    await page.getByLabel('Name').fill(name)
    if (folder) await page.getByLabel('Folder').selectOption({ label: folder })
    await page.getByRole('button', { name: 'Add', exact: true }).click()
  }
  await add('sbb.ch', '', '\u2003Travel')
  await add('https://a.example/', 'First')
  await add('https://b.example/', 'Second')
  await expect(page.locator('.header-line')).toHaveText('3 bookmarks')
  await page.getByRole('button', { name: /^Travel/ }).click()
  await expect(page.getByRole('link', { name: /sbb\.ch/ })).toHaveAttribute('href', 'https://sbb.ch/')

  // not a web address: can't be added
  await page.getByRole('button', { name: 'Add bookmark' }).click()
  await page.getByLabel('Address').fill('javascript:alert(1)')
  await expect(page.getByText('This isn’t a web address.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Cancel' }).click()

  // one up, then into the folder
  await page.getByRole('button', { name: 'Edit Second' }).click()
  await page.getByRole('button', { name: 'Move up' }).click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect.poll(async () => (await live(user, 'bookmarks')).filter((row) => row.area).map((row) => row.title)).toEqual(['Travel', 'Second', 'First'])
  await page.getByRole('button', { name: 'Edit First' }).click()
  await page.getByLabel('Folder').selectOption({ label: '\u2003Travel' })
  await shot(page, 'bookmarks-edit')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('button', { name: 'Travel 2 bookmarks' })).toBeVisible()
  await shot(page, 'bookmarks')
  await axeIsHappy(page)

  // a folder goes with its contents and comes back with them
  await page.getByRole('button', { name: 'Edit Travel' }).click()
  await page.getByRole('button', { name: 'Delete folder' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect.poll(async () => (await live(user, 'bookmarks')).length).toBe(1)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(async () => (await live(user, 'bookmarks')).length).toBe(4)
  await page.getByRole('button', { name: 'Edit Second' }).click()
  await page.getByRole('button', { name: 'Delete bookmark' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: /^Recently deleted · 1/ }).click()
  await page.getByRole('button', { name: 'Restore Second' }).click()
  await expect.poll(async () => (await live(user, 'bookmarks')).length).toBe(4)

  // search, and the choice survives a reload
  await page.getByLabel('Search bookmarks').fill('sbb')
  await expect(page.getByText('1 found')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Show: Bookmarks' })).toBeVisible()
})

test('Bookmarks: a script saved as a bookmark is text, never a link; more than 1000 load', async ({ page }) => {
  const user = await createUser('many')
  await rest(user, 'bookmarks', [
    { area: 'bar', kind: 'link', title: 'Script', url: 'javascript:alert(1)', position: 0 },
    ...Array.from({ length: 1200 }, (_, index) => ({ area: 'other', kind: 'link', title: `Page ${index}`, url: `https://p${index}.example/`, position: index })),
  ])
  await openSignedIn(page, user, '/#/lists')
  await choose(page, 'Bookmarks')
  await expect(page.getByText('Script', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: /Script/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Other bookmarks 1200 bookmarks' })).toBeVisible()
})

// v4.4: Lists → Reading list
test('Reading list: add, read, rename, delete, an address only once, live from another device', async ({ page }) => {
  const user = await createUser('reading')
  await openSignedIn(page, user, '/#/lists')
  await choose(page, 'Reading list')
  await expect(page.getByText('Nothing to read.')).toBeVisible()
  const add = async (address, name) => {
    await page.getByRole('button', { name: 'Add a link' }).click()
    await page.getByLabel('Address').fill(address)
    await page.getByLabel('Name').fill(name)
    await page.getByRole('button', { name: 'Add', exact: true }).click()
  }
  await add('a.example/apple', 'How to prune an old apple tree')
  await add('https://a.example/apple', 'Again')
  await expect(page.getByText('Already on your reading list')).toBeVisible()
  await rest(user, 'reading_items', { url: 'https://b.example/', title: 'From another device' })
  await expect(page.getByRole('link', { name: /From another device/ })).toBeVisible()
  await expect(page.locator('.header-line')).toHaveText('2 unread')
  await shot(page, 'reading')
  await axeIsHappy(page)

  await page.getByRole('button', { name: 'From another device: read' }).click()
  await expect(page.getByRole('button', { name: 'Unread 1' })).toBeVisible()
  await page.getByRole('button', { name: 'Read 1', exact: true }).click()
  await page.getByRole('button', { name: 'Edit From another device' }).click()
  await page.getByLabel('Name').fill('Renamed')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('button', { name: 'Edit Renamed' }).click()
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Nothing read yet.')).toBeVisible()
  // adding a deleted page again brings the same row back
  await add('b.example', 'Back')
  await expect.poll(async () => (await live(user, 'reading_items')).map((row) => row.title).sort()).toEqual(['Back', 'How to prune an old apple tree'])
})

test('Share → Habits: the save window, once, for bookmarks or the reading list', async ({ page }) => {
  const user = await createUser('share')
  await openSignedIn(page, user, `/?${new URLSearchParams({ share_text: 'Apple trees https://a.example/apple' })}`)
  const dialog = page.getByRole('dialog', { name: 'Save this page' })
  await expect(dialog.getByRole('radio', { name: 'Bookmarks' })).toBeChecked()
  await expect(dialog.getByLabel('Folder')).toBeVisible()
  await shot(page, 'share')
  await dialog.getByText('Reading list').click()
  await expect(dialog.getByLabel('Folder')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect.poll(async () => (await live(user, 'reading_items')).map((row) => [row.title, row.url])).toEqual([['Apple trees', 'https://a.example/apple']])
  await page.reload()
  await expect(page.getByRole('button', { name: /^Show: / })).toBeVisible()
  await expect(dialog).toHaveCount(0)
})

// v4.4: Trilium → Lists, also as narrow as a phone
test('Trilium: Lists with both parts, a subnote with one, nothing wider than a phone on any page', async ({ page }) => {
  const user = await createUser('embed-lists')
  await rest(user, 'user_settings?on_conflict=user_id', { user_id: user.id, trilium_widgets: true })
  await rest(user, 'bookmarks', { area: 'bar', kind: 'link', title: 'SBB timetable with quite a long name to be cut off', url: 'https://sbb.ch/', position: 1 })
  await rest(user, 'reading_items', { url: 'https://a.example/', title: 'Apple' })
  await rest(user, 'habits', { name: 'Walk', emoji: '🐕', position: 1 })
  await rest(user, 'todo_tasks', { title: 'Call the bank about the card', position: 1 })
  await openSignedIn(page, user, '/embed.html?page=lists&part=reading')
  await expect(page.getByRole('heading', { name: 'Reading list' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Bookmarks' })).toHaveCount(0)
  for (const name of ['lists', 'todos', 'shopping', 'habits', 'briefs', 'stats']) {
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto(`/embed.html?page=${name}`)
    await page.locator('.embed-page > *').first().waitFor()
    await page.waitForLoadState('networkidle')
    await shot(page, `trilium-phone-${name}`)
    expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(360)
  }
  // To-Do on a phone: one column at a time, with a way back
  await page.goto('/embed.html?page=todos')
  await expect(page.getByRole('heading', { name: 'All', exact: true })).toBeHidden()
  await page.getByRole('link', { name: 'History' }).click()
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible()
  await page.getByRole('link', { name: 'Lists' }).click()
  await page.getByRole('link', { name: 'All tasks' }).click()
  await page.getByRole('link', { name: /Call the bank/ }).click()
  await expect(page.getByLabel('Task title')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'All', exact: true })).toBeHidden()
  await page.setViewportSize({ width: 1200, height: 800 })
  await page.goto('/embed.html?page=lists')
  await expect(page.getByRole('link', { name: /Apple/ })).toBeVisible()
  await shot(page, 'trilium-lists')
  await axeIsHappy(page)
})
