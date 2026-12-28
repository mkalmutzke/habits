import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { chromium, expect, test } from '@playwright/test'
import { createUser, latestCode, restAs, openSignedIn } from './helpers.js'

// v4.4: the browser extension in real browsers – each with its own profile,
// like two Braves – syncing through the local database. Extensions need the
// full Chromium, not the small headless one the other tests use.
const EXTENSION = resolve('dist-extension')
const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium' // cloud container
const open = []

async function newBrowser() {
  const profile = mkdtempSync(join(tmpdir(), 'habits-brave-'))
  const context = await chromium.launchPersistentContext(profile, {
    ...(existsSync(LOCAL_CHROMIUM) ? { executablePath: LOCAL_CHROMIUM } : { channel: 'chromium' }),
    headless: true,
    viewport: { width: 1100, height: 800 },
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
  })
  open.push({ context, profile })
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))
  const id = new URL(worker.url()).host
  // the setup page opens by itself after installing
  await expect.poll(() => context.pages().some((page) => page.url().endsWith('/setup.html'))).toBe(true)
  const page = context.pages().find((one) => one.url().endsWith('/setup.html'))
  return { context, page, worker, address: (file) => `chrome-extension://${id}/${file}` }
}

test.afterEach(async () => {
  for (const { context, profile } of open.splice(0)) {
    await context.close()
    rmSync(profile, { recursive: true, force: true })
  }
})

const shot = (page, name) => page.screenshot({ path: `test-results/screens/extension-${name}.png`, fullPage: true })

async function axeIsHappy(page) {
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target).join(' ')}`)).toEqual([])
}

async function signIn({ page }, user) {
  const after = Date.now()
  await page.getByLabel('Email address').fill(user.email)
  await page.getByRole('button', { name: 'Send code' }).click()
  await page.getByLabel('Code from the email').fill(await latestCode(user.email, { after }))
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByLabel('Code from the email')).toHaveCount(0)
}

async function startSync({ page }) {
  await page.getByLabel('I turned off Reading list').click()
  await page.getByRole('button', { name: 'Compare this Brave with Habits' }).click()
  await expect(page.getByRole('heading', { name: 'Ready for the first sync' })).toBeVisible()
  await shot(page, 'first-sync')
  await page.getByRole('button', { name: 'Start sync' }).click()
  await expect(page.getByRole('heading', { name: 'This Brave is in sync' })).toBeVisible()
}

const syncNow = ({ page }) => page.evaluate(() => chrome.runtime.sendMessage({ action: 'syncNow' }))

// "bar/Travel/SBB" for every bookmark, in order
const bookmarksOf = ({ page }) =>
  page.evaluate(async () => {
    const [root] = await chrome.bookmarks.getTree()
    const walk = (nodes, prefix) => nodes.flatMap((node) => [`${prefix}/${node.title}`, ...walk(node.children ?? [], `${prefix}/${node.title}`)])
    return root.children.flatMap((area) => walk(area.children, { 1: 'bar', 2: 'other', 3: 'mobile' }[area.id]))
  })
const readingOf = ({ page }) => page.evaluate(async () => (await chrome.readingList.query({})).map(({ title, hasBeenRead }) => `${title}${hasBeenRead ? ' (read)' : ''}`).sort())
const inBrave = ({ page }, work, value) => page.evaluate(work, value)
const living = async (user, table) => (await restAs(user, `${table}?select=*&deleted_at=is.null&order=created_at`)).body
const browsersOf = async (user) => (await restAs(user, 'link_browsers?select=*')).body

test('extension: two browsers sync bookmarks and reading list through Habits', async () => {
  test.setTimeout(120_000)
  const user = await createUser('extension')
  const [a, b] = [await newBrowser(), await newBrowser()]
  await inBrave(a, async () => {
    const folder = await chrome.bookmarks.create({ parentId: '1', title: 'Travel' })
    await chrome.bookmarks.create({ parentId: folder.id, title: 'SBB', url: 'https://sbb.example/' })
    await chrome.bookmarks.create({ parentId: '1', title: 'News', url: 'https://news.example/' })
    await chrome.readingList.addEntry({ url: 'https://long.example/', title: 'Long read', hasBeenRead: false })
  })
  await inBrave(b, () => chrome.bookmarks.create({ parentId: '1', title: 'News', url: 'https://news.example/' }))
  await inBrave(b, () => chrome.bookmarks.create({ parentId: '2', title: 'Only in B', url: 'https://b.example/' }))

  await axeIsHappy(a.page)
  await signIn(a, user)
  await shot(a.page, 'setup')
  await axeIsHappy(a.page)
  // the warning is on: nothing is synced yet, the red badge shows
  expect(await inBrave(a, () => chrome.action.getBadgeText({}))).toBe('!')
  expect(await living(user, 'bookmarks')).toEqual([])
  await startSync(a)
  expect(await inBrave(a, () => chrome.action.getBadgeText({}))).toBe('')
  await signIn(b, user)
  await startSync(b)
  await syncNow(a)
  const all = ['bar/Travel', 'bar/Travel/SBB', 'bar/News', 'other/Only in B']
  expect(await bookmarksOf(a)).toEqual(all)
  expect(await bookmarksOf(b)).toEqual(all)
  expect(await readingOf(b)).toEqual(['Long read'])
  expect(await living(user, 'bookmarks')).toHaveLength(4)

  // changed in A: arrives by itself in Habits, then in B
  await inBrave(a, async () => {
    const [news] = await chrome.bookmarks.search({ title: 'News' })
    const [travel] = await chrome.bookmarks.search({ title: 'Travel' })
    const [sbb] = await chrome.bookmarks.search({ title: 'SBB' })
    await chrome.bookmarks.update(news.id, { title: 'News today' })
    await chrome.bookmarks.move(news.id, { parentId: travel.id, index: 0 })
    await chrome.bookmarks.remove(sbb.id)
    await chrome.readingList.updateEntry({ url: 'https://long.example/', hasBeenRead: true })
  })
  await expect.poll(async () => (await living(user, 'bookmarks')).map((row) => row.title).sort()).toEqual(['News today', 'Only in B', 'Travel'])
  await expect.poll(async () => (await living(user, 'reading_items'))[0].read_at).not.toBeNull()
  await syncNow(b)
  expect(await bookmarksOf(b)).toEqual(['bar/Travel', 'bar/Travel/News today', 'other/Only in B'])
  expect(await readingOf(b)).toEqual(['Long read (read)'])

  // changed in the app: arrives in both
  const [row] = (await living(user, 'bookmarks')).filter((one) => one.title === 'Only in B')
  await restAs(user, `bookmarks?id=eq.${row.id}`, { method: 'PATCH', body: JSON.stringify({ title: 'Renamed in the app', area: 'bar', position: -1 }) })
  await restAs(user, 'reading_items', { method: 'POST', body: JSON.stringify({ url: 'https://phone.example/', title: 'From the phone' }) })
  for (const browser of [a, b]) {
    await syncNow(browser)
    expect(await bookmarksOf(browser)).toEqual(['bar/Renamed in the app', 'bar/Travel', 'bar/Travel/News today'])
    expect(await readingOf(browser)).toEqual(['From the phone', 'Long read (read)'])
  }

  // nothing changed: nothing is written
  const revision = async () => (await restAs(user, 'link_revisions?select=revision')).body[0].revision
  const before = await revision()
  await syncNow(a)
  await syncNow(b)
  expect(await revision()).toBe(before)
})

test('extension: the brake stops a big deletion; keep brings it back, delete goes on', async () => {
  test.setTimeout(120_000)
  const user = await createUser('extension-brake')
  const a = await newBrowser()
  await inBrave(a, async () => {
    const folder = await chrome.bookmarks.create({ parentId: '1', title: 'Many' })
    for (let index = 1; index <= 24; index++) await chrome.bookmarks.create({ parentId: folder.id, title: `Link ${index}`, url: `https://${index}.example/` })
    await chrome.bookmarks.create({ parentId: '1', title: 'Stays', url: 'https://stays.example/' })
  })
  await signIn(a, user)
  await startSync(a)
  const removeMany = () =>
    inBrave(a, async () => {
      const [many] = await chrome.bookmarks.search({ title: 'Many' })
      await chrome.bookmarks.removeTree(many.id)
    })
  const popup = await a.context.newPage()
  await popup.setViewportSize({ width: 380, height: 700 })

  await removeMany()
  await popup.goto(a.address('popup.html'))
  await expect(popup.getByRole('heading', { name: '25 bookmarks would be deleted' })).toBeVisible()
  expect(await living(user, 'bookmarks')).toHaveLength(26)
  await shot(popup, 'brake')
  await axeIsHappy(popup)
  await popup.getByRole('button', { name: 'Keep them and restore them here' }).click()
  await expect.poll(() => bookmarksOf(a)).toHaveLength(26)
  expect(await living(user, 'bookmarks')).toHaveLength(26)

  await removeMany()
  await popup.getByRole('button', { name: 'Delete all 25 in Habits' }).click()
  await expect.poll(async () => (await living(user, 'bookmarks')).map((row) => row.title)).toEqual(['Stays'])
})

test('extension: save a page, undo, import, export to Brave and to a file', async () => {
  test.setTimeout(120_000)
  const user = await createUser('extension-save')
  await restAs(user, 'bookmarks', { method: 'POST', body: JSON.stringify({ area: 'bar', kind: 'folder', title: 'Recipes', position: 1 }) })
  const a = await newBrowser()
  await signIn(a, user)
  const saveTab = await a.context.newPage()
  await saveTab.setViewportSize({ width: 380, height: 600 })
  // The window asks for the current tab; a test can't open it as a real
  // popup, so it is told which page that is.
  await saveTab.addInitScript(() => {
    chrome.tabs.query = async () => [{ url: 'https://soup.example/recipe', title: 'Pumpkin soup' }]
  })
  await saveTab.goto(a.address('popup.html'))
  await expect(saveTab.getByRole('region', { name: 'Turn off Brave Sync' })).toBeVisible()
  await shot(saveTab, 'warning')
  await axeIsHappy(saveTab)
  await saveTab.getByRole('button', { name: 'Save this page' }).click()
  await expect(saveTab.getByRole('radio', { name: 'Bookmarks' })).toBeChecked()
  await saveTab.getByLabel('Folder').selectOption({ label: '\u2003Recipes' })
  await shot(saveTab, 'save')
  await axeIsHappy(saveTab)
  await saveTab.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(saveTab.getByText('Saved to your bookmarks')).toBeVisible()
  const [folder, soup] = await living(user, 'bookmarks')
  expect(soup).toMatchObject({ title: 'Pumpkin soup', parent_id: folder.id })
  await saveTab.getByRole('button', { name: 'Undo' }).click()
  await expect(saveTab.getByRole('button', { name: 'Save', exact: true })).toBeVisible()
  expect(await living(user, 'bookmarks')).toHaveLength(1)
  await saveTab.getByText('Reading list').click()
  await saveTab.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(saveTab.getByText('Saved to your reading list')).toBeVisible()
  expect(await living(user, 'reading_items')).toMatchObject([{ url: 'https://soup.example/recipe', title: 'Pumpkin soup' }])

  // import: into Habits; Brave stays as it is – twice doesn't double anything
  await inBrave(a, () => chrome.bookmarks.create({ parentId: '1', title: 'Mine', url: 'https://mine.example/' }))
  await saveTab.getByRole('button', { name: 'Settings' }).click()
  const importButton = saveTab.getByRole('button', { name: 'Import bookmarks and reading list' })
  await importButton.click()
  await expect(saveTab.getByText('Added to Habits: 1 bookmark and 0 reading list items.')).toBeVisible()
  await importButton.click()
  await expect(saveTab.getByText('Added to Habits: 0 bookmarks and 0 reading list items.')).toBeVisible()
  expect(await bookmarksOf(a)).toEqual(['bar/Mine'])

  // export: Brave gets everything; what only Brave has is asked about
  await inBrave(a, () => chrome.bookmarks.create({ parentId: '2', title: 'Extra', url: 'https://extra.example/' }))
  await saveTab.getByRole('button', { name: 'Update this Brave' }).click()
  await expect(saveTab.getByRole('heading', { name: '1 item only in this Brave' })).toBeVisible()
  expect(await bookmarksOf(a)).toEqual(['bar/Recipes', 'bar/Mine', 'other/Extra'])
  expect(await readingOf(a)).toEqual(['Pumpkin soup'])
  await saveTab.getByRole('button', { name: 'Remove 1 from this Brave' }).click()
  await expect.poll(() => bookmarksOf(a)).toEqual(['bar/Recipes', 'bar/Mine'])
  expect(await living(user, 'bookmarks')).toHaveLength(2)
  await shot(saveTab, 'settings')
  await axeIsHappy(saveTab)

  const [download] = await Promise.all([saveTab.waitForEvent('download'), saveTab.getByRole('button', { name: 'Save bookmarks file' }).click()])
  const text = readFileSync(await download.path(), 'utf8')
  expect(text).toContain('<A HREF="https://mine.example/">Mine</A>')
  expect(text).toContain('Reading list</H3>')

  await saveTab.getByRole('button', { name: 'Settings' }).click()
  await saveTab.getByRole('button', { name: 'Sign out' }).click()
  await expect(saveTab.getByLabel('Email address')).toBeVisible()
})

// Chromium here has no Brave Sync, so the extension is told that it is on.
const turnOnBraveSync = ({ worker }) =>
  worker.evaluate(() => {
    const read = chrome.bookmarks.getTree.bind(chrome.bookmarks)
    chrome.bookmarks.getTree = async () => {
      const [root] = await read()
      return [{ ...root, children: root.children.map((area) => ({ ...area, syncing: true })) }]
    }
  })

test('extension: one bridge syncs with Brave Sync on; two bridges pause and warn', async ({ page: app }) => {
  test.setTimeout(120_000)
  const user = await createUser('extension-bridge')
  const [a, b] = [await newBrowser(), await newBrowser()]
  for (const browser of [a, b]) await turnOnBraveSync(browser)
  await inBrave(a, () => chrome.bookmarks.create({ parentId: '2', title: 'From the phone', url: 'https://phone.example/' }))
  await signIn(a, user)

  // Brave Sync is on: warning, or make this one the bridge
  await a.page.getByRole('button', { name: 'Use this Brave as the bridge' }).click()
  await a.page.getByRole('button', { name: 'Compare this Brave with Habits' }).click()
  await a.page.getByRole('button', { name: 'Start sync' }).click()
  await expect(a.page.getByRole('heading', { name: 'This Brave is the bridge' })).toBeVisible()
  await shot(a.page, 'bridge')
  await axeIsHappy(a.page)
  expect(await living(user, 'bookmarks')).toMatchObject([{ title: 'From the phone', area: 'other' }])
  expect(await inBrave(a, () => chrome.action.getBadgeText({}))).toBe('')

  // the other Brave gets everything through it and doesn't sync itself
  await signIn(b, user)
  await expect(b.page.getByText(/^Synced through/)).toBeVisible()
  await shot(b.page, 'via-bridge')
  await axeIsHappy(b.page)

  // in the app: rename it, make the second one a bridge, too → warning
  await openSignedIn(app, user, '/#/settings/browser')
  const rows = app.getByRole('region', { name: 'Your browsers' }).getByRole('group')
  await expect(rows).toHaveCount(2)
  const name = rows.first().getByRole('textbox')
  await name.fill('Home PC')
  await name.press('Enter')
  await expect(app.getByRole('group', { name: 'Home PC' })).toBeVisible()
  await expect(app.getByText(/^Synced through “Home PC”/)).toBeVisible()
  await expect(app.getByRole('alert')).toHaveCount(0)
  await shot(app, 'app-bridge')
  await axeIsHappy(app)
  await rows.last().getByRole('button', { name: 'Bridge' }).click()
  await expect(app.getByRole('alert')).toContainText('Two bridges')
  await shot(app, 'app-two-bridges')
  await axeIsHappy(app)
  await expect.poll(async () => (await browsersOf(user)).filter((row) => row.bridge)).toHaveLength(2)

  // both pause: a change stays where it is
  await inBrave(a, () => chrome.bookmarks.create({ parentId: '1', title: 'Later', url: 'https://later.example/' }))
  await syncNow(a)
  expect(await living(user, 'bookmarks')).toHaveLength(1)
  expect(await inBrave(a, () => chrome.action.getBadgeText({}))).toBe('!')
  const popup = await a.context.newPage()
  await popup.setViewportSize({ width: 380, height: 700 })
  await popup.goto(a.address('popup.html'))
  await expect(popup.getByRole('region', { name: 'Two bridges' })).toContainText('This Brave (“Home PC”)')
  await shot(popup, 'two-bridges')
  await axeIsHappy(popup)

  // one of them stops: the other goes on by itself
  await b.page.reload()
  await b.page.getByRole('button', { name: 'This Brave is not the bridge' }).click()
  await expect(b.page.getByText('Synced through “Home PC”')).toBeVisible()
  await expect(app.getByRole('alert')).toHaveCount(0)
  await syncNow(a)
  await expect.poll(async () => (await living(user, 'bookmarks')).map((row) => row.title).sort()).toEqual(['From the phone', 'Later'])
})
