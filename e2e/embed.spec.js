import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { createUser, openSignedIn, restAs } from './helpers.js'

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
  await expect(page.getByRole('heading', { name: 'To-Do' })).toBeVisible({ timeout: 15_000 })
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
