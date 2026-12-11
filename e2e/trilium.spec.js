import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { createUser, openSettingsSection, openSignedIn, restAs } from './helpers.js'
import { localStack } from './local-stack.js'

// v4.0 (owner, design "Trilium sync"): Settings → Trilium sync – the server
// and token are saved, the token never comes back to the app, and an
// unreachable Trilium is explained instead of breaking anything.
test('v4.0 Trilium: save server and token, the token stays private, an unreachable server is explained', async ({ page }) => {
  const user = await createUser('trilium')
  await openSignedIn(page, user, '/#/settings')
  await openSettingsSection(page, 'Trilium sync')
  await expect(page.getByRole('button', { name: 'Sync with Trilium' })).toBeDisabled()

  // a server that isn't https is refused right away
  await page.getByLabel('Trilium server').fill('http://trilium.example.invalid')
  await page.getByLabel('ETAPI token').fill('test-token-one')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('alert')).toContainText('must start with https://')

  // saved; the check can't reach this server, so the reason shows
  await page.getByLabel('Trilium server').fill('trilium.example.invalid')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('token saved ✓')).toBeVisible()
  await expect(page.locator('.trilium-error')).toContainText('Trilium not reachable', { timeout: 20_000 })
  const [row] = (await restAs(user, 'trilium_connection?select=*')).body
  expect(row).toMatchObject({ server_url: 'https://trilium.example.invalid', has_token: true, enabled: false, root_note_id: null })
  expect(JSON.stringify(row)).not.toContain('test-token-one')

  // a root note can't be checked while Trilium is unreachable: nothing is stored
  await page.getByLabel('Root note').fill('https://trilium.example.invalid/#root/aB3dE5fG7hJ9')
  await page.getByRole('button', { name: 'Check and save' }).click()
  await expect(page.getByRole('alert')).toContainText('Trilium not reachable', { timeout: 20_000 })
  expect((await restAs(user, 'trilium_connection?select=root_note_id')).body[0].root_note_id).toBeNull()

  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`)).toEqual([])
})

// What trilium-sync does with server rights.
async function asServer(fn, args) {
  const stack = localStack()
  const response = await fetch(`${stack.url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: stack.admin, Authorization: `Bearer ${stack.admin}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  })
  if (!response.ok) throw new Error(`${fn}: ${response.status} ${await response.text()}`)
}
// after checking a root note in Trilium
const storeRootAsServer = (userId) => asServer('store_trilium_root', { for_user: userId, note_id: 'aB3dE5fG7hJ9', note_title: 'Todos' })

test('v4.0 Trilium part 2: Sync now with Trilium unreachable explains it and releases the run', async ({ page }) => {
  const user = await createUser('trilium-sync')
  await openSignedIn(page, user, '/#/settings')
  await openSettingsSection(page, 'Trilium sync')
  await page.getByLabel('Trilium server').fill('trilium.example.invalid')
  await page.getByLabel('ETAPI token').fill('test-token-one')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('token saved ✓')).toBeVisible()
  const [row] = (await restAs(user, 'trilium_connection?select=user_id')).body
  await storeRootAsServer(row.user_id)
  await page.reload()
  await openSettingsSection(page, 'Trilium sync')
  await expect(page.getByText('🗂 Todos')).toBeVisible()

  // on: the sync buttons appear; the first sync would write the whole tree
  await page.getByRole('button', { name: 'Sync with Trilium' }).click()
  await expect(page.locator('.trilium-block [role="status"]')).toHaveText('Your to-dos are written into Trilium at the next sync')
  await page.getByRole('button', { name: 'Sync now' }).click()
  await expect(page.locator('.trilium-error')).toContainText('Trilium not reachable', { timeout: 20_000 })
  const [after] = (await restAs(user, 'trilium_connection?select=*')).body
  expect(after).toMatchObject({ enabled: true, full_push_pending: true, run_started_at: null })

  // Resync everything asks first
  await page.getByRole('button', { name: 'Resync everything…' }).click()
  await expect(page.getByRole('alert')).toContainText('will be made to match the app exactly')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('button', { name: 'Sync now' })).toBeVisible()
})

test('v4.0 Trilium part 4: a sync that would delete many items waits for a confirm', async ({ page }) => {
  const user = await createUser('trilium-brake')
  await openSignedIn(page, user, '/#/settings')
  await openSettingsSection(page, 'Trilium sync')
  await page.getByLabel('Trilium server').fill('trilium.example.invalid')
  await page.getByLabel('ETAPI token').fill('test-token-one')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('token saved ✓')).toBeVisible()
  const [row] = (await restAs(user, 'trilium_connection?select=user_id')).body
  await storeRootAsServer(row.user_id)
  await page.reload()
  await openSettingsSection(page, 'Trilium sync')
  await page.getByRole('button', { name: 'Sync with Trilium' }).click()
  await expect(page.getByRole('button', { name: 'Sync now' })).toBeVisible()

  // a run found 34 deletions and stopped (what trilium-sync does then)
  await asServer('hold_trilium_run', { for_user: row.user_id, delete_count: 34 })
  await page.reload()
  await openSettingsSection(page, 'Trilium sync')
  await expect(page.getByRole('alert')).toContainText('The sync is waiting for you: it would delete 34 items')
  await expect(page.locator('.trilium-block [role="status"]')).toHaveText('Waiting for you: the sync would delete 34 items')

  // confirmed: the next run may delete (here it can't reach Trilium, so the deletions still wait)
  await page.getByRole('button', { name: 'Delete them and sync' }).click()
  await expect(page.locator('.trilium-error')).toContainText('Trilium not reachable', { timeout: 20_000 })
  const [after] = (await restAs(user, 'trilium_connection?select=*')).body
  expect(after).toMatchObject({ pending_deletes: 34, allow_deletes: true, run_started_at: null })
})

// v4.1 (owner, Step 44): Settings → Shopping list sync – it needs the Trilium
// connection; a note that can't be checked is explained and nothing is stored.
test('v4.1 shopping list sync: needs the connection, an unreachable note is explained', async ({ page }) => {
  const user = await createUser('trilium-shop')
  await openSignedIn(page, user, '/#/settings')
  await openSettingsSection(page, 'Shopping list sync')
  await expect(page.getByText(/Connect Trilium first/)).toBeVisible()

  await restAs(user, 'rpc/connect_trilium', { method: 'POST', body: JSON.stringify({ server: 'https://trilium.example.invalid', token: 'test-token-one' }) })
  await page.reload()
  await openSettingsSection(page, 'Shopping list sync')
  await expect(page.getByRole('button', { name: 'Sync shopping list' })).toBeDisabled()
  await page.getByLabel('Shopping note').fill('https://trilium.example.invalid/#root/sH0pL1st0001')
  await page.getByRole('button', { name: 'Check and save' }).click()
  await expect(page.getByRole('alert')).toContainText('Trilium not reachable', { timeout: 20_000 })
  expect((await restAs(user, 'trilium_shopping_sync?select=note_id')).body).toEqual([])

  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(axe.violations.map((violation) => `${violation.id}: ${violation.nodes.length}`)).toEqual([])
})
