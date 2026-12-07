import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { createUser, openSettingsSection, openSignedIn, restAs } from './helpers.js'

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
