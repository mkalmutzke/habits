// trilium-sync (v4.0): the link between the to-dos and the owner's Trilium
// notes (design "Trilium sync", Step 33).
//   { action: 'test' }                 can Trilium be reached with the saved token?
//   { action: 'set-root', note: '…' }  check a pasted note link or ID and store it
//                                      as the root of the to-do tree
//   { action: 'sync' }                 sync both ways: Trilium's changes into the
//                                      app, then the app's tree into Trilium (part 3);
//                                      Resync everything only writes into Trilium
//   { action: 'scheduled' }            the database scheduler (every minute, only when
//                                      a sync is due): runs every due user's sync (part 4)
// v4.1 – the shopping list as one note with checkboxes (Step 44):
//   { action: 'shopping-note', note }  check a pasted note link or ID and store it
//   { action: 'shopping-sync' }        sync the shopping list both ways now
//   { action: 'shopping-scheduled' }   the scheduler: every due user's shopping sync
// A run that would delete more than 20 items waits for the owner's Confirm in
// Settings (safety brake). Logs only counts and short reasons – never the
// token or note contents.
import { db, userFromToken } from '../_shared/admin.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { noteIdFromInput, triliumClient, TriliumError, triliumErrorText } from '../_shared/trilium.js'
import { syncRun, TriliumBrake } from '../_shared/triliumSync.js'
import { SHOPPING_NOTICES, shoppingErrorText, shoppingRun } from '../_shared/shoppingSync.js'

// Edge Functions may run 150 seconds: a run stops writing after 100 and the
// next one continues
const RUN_BUDGET_MS = 100_000

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

type Job = { user_id: string; server_url: string; token: string; root_note_id: string | null; full_push_pending: boolean; push_mode: string; allow_deletes: boolean }
type Links = { links: unknown[]; removed: string[] }

// the database side of a run (see _shared/triliumSync.js)
const appOf = (userId: string) => ({
  load: () => db.rpc('trilium_todo_tree', { for_user: userId }),
  links: async () => (await db.rpc('trilium_links_of', { for_user: userId })) ?? [],
  apply: (ops: unknown[]) => db.rpc('apply_trilium_changes', { for_user: userId, changes: ops }),
  saveLinks: ({ links, removed }: Links) => db.rpc('store_trilium_links', { for_user: userId, links, removed }),
})

type Outcome = { status: number; body: Record<string, unknown> }

// One user's run. deadline: when this run has to stop writing.
async function sync(job: Job, deadline: number): Promise<Outcome> {
  const userId = job.user_id
  if (!job.root_note_id) return { status: 400, body: { error: 'Choose the root note first.' } }
  if ((await db.rpc('claim_trilium_run', { for_user: userId })) !== true) {
    return { status: 409, body: { error: 'A sync is already running – try again in a moment.' } }
  }
  try {
    const trilium = triliumClient({ server: job.server_url, token: job.token })
    const mode = job.full_push_pending && job.push_mode === 'resync' ? 'resync' : 'root'
    const result = await syncRun({ trilium, rootNoteId: job.root_note_id, app: appOf(userId), mode, deadline, allowDeletes: job.allow_deletes })
    await db.rpc('finish_trilium_run', { for_user: userId, sync_error: null, change_count: result.changes, push_done: result.finished, remaining: result.remaining })
    console.log(`trilium-sync: ${result.changes} changes (${result.fromTrilium} from Trilium), ${result.finished ? 'finished' : `${result.remaining} left`}`)
    return { status: 200, body: { ok: true, changes: result.changes, finished: result.finished, remaining: result.remaining } }
  } catch (error) {
    if (error instanceof TriliumBrake) {
      await db.rpc('hold_trilium_run', { for_user: userId, delete_count: error.count })
      console.log(`trilium-sync: held – ${error.count} deletions wait for a confirm`)
      return { status: 200, body: { ok: true, held: error.count, changes: 0, finished: true } }
    }
    const text = triliumErrorText(error)
    console.error(`trilium-sync: sync failed: ${error instanceof TriliumError ? error.code : error instanceof Error ? error.message.slice(0, 120) : 'error'}`)
    await db.rpc('finish_trilium_run', { for_user: userId, sync_error: text, change_count: null, push_done: false, remaining: null }).catch(() => {})
    return { status: 502, body: { error: text } }
  }
}

// The scheduler: every due user, one after the other, within one budget.
async function syncDue() {
  const started = Date.now()
  const jobs = ((await db.rpc('trilium_jobs_due', {})) ?? []) as Job[]
  let done = 0
  for (const job of jobs) {
    const left = RUN_BUDGET_MS - (Date.now() - started)
    if (left < 15_000) break // the rest at the next minute
    await sync(job, Date.now() + left)
    done++
  }
  console.log(`trilium-sync: scheduled – ${done} of ${jobs.length} due`)
  return json({ ok: true, done, due: jobs.length })
}

type ShoppingJob = { user_id: string; server_url: string; token: string; note_id: string | null; enabled: boolean; base: unknown }

// One user's shopping list sync (v4.1).
async function syncShopping(job: ShoppingJob): Promise<Outcome> {
  const userId = job.user_id
  if (!job.note_id) return { status: 400, body: { error: 'Pick the note first.' } }
  if ((await db.rpc('claim_shopping_run', { for_user: userId })) !== true) {
    return { status: 409, body: { error: 'A sync is already running – try again in a moment.' } }
  }
  try {
    const trilium = triliumClient({ server: job.server_url, token: job.token })
    const app = {
      load: async () => (await db.rpc('shopping_items_of', { for_user: userId })) ?? [],
      apply: (ops: unknown[]) => db.rpc('apply_shopping_changes', { for_user: userId, changes: ops }),
    }
    const result = await shoppingRun({ trilium, noteId: job.note_id, app, base: job.base ?? null })
    const notice = result.notice ? SHOPPING_NOTICES[result.notice as keyof typeof SHOPPING_NOTICES] ?? null : null
    await db.rpc('finish_shopping_run', { for_user: userId, sync_error: null, change_count: result.changes, new_base: result.base, run_notice: notice })
    console.log(`trilium-sync: shopping – ${result.changes} changes${result.notice ? ` (${result.notice})` : ''}`)
    return { status: 200, body: { ok: true, changes: result.changes, notice } }
  } catch (error) {
    const text = shoppingErrorText(error)
    console.error(`trilium-sync: shopping sync failed: ${error instanceof TriliumError ? error.code : error instanceof Error ? error.message.slice(0, 120) : 'error'}`)
    await db.rpc('finish_shopping_run', { for_user: userId, sync_error: text, change_count: null, new_base: null, run_notice: null }).catch(() => {})
    return { status: 502, body: { error: text } }
  }
}

// The scheduler's shopping syncs: every due user, within one budget.
async function shoppingDue() {
  const started = Date.now()
  const jobs = ((await db.rpc('shopping_jobs_due', {})) ?? []) as ShoppingJob[]
  let done = 0
  for (const job of jobs) {
    if (Date.now() - started > RUN_BUDGET_MS - 15_000) break // the rest at the next minute
    await syncShopping(job)
    done++
  }
  console.log(`trilium-sync: shopping scheduled – ${done} of ${jobs.length} due`)
  return json({ ok: true, done, due: jobs.length })
}

// The scheduler (its token is in the database's Vault) or a signed-in user.
async function caller(token: string): Promise<{ kind: 'scheduler' } | { kind: 'app'; userId: string } | null> {
  if (!token) return null
  try {
    if ((await db.rpc('check_cron_token', { token })) === true) return { kind: 'scheduler' }
  } catch {
    // not the scheduler's token
  }
  const user = await userFromToken(token).catch(() => null)
  return user ? { kind: 'app', userId: user.id } : null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })

  const who = await caller((req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, ''))
  if (!who) return json({ error: 'Unauthorized' }, 401)

  const body = await req.json().catch(() => ({}))
  const action = typeof body?.action === 'string' ? body.action : ''
  if (who.kind === 'scheduler') {
    if (action === 'scheduled') return syncDue()
    if (action === 'shopping-scheduled') return shoppingDue()
    return json({ error: 'Unknown action' }, 400)
  }
  if (!['test', 'set-root', 'sync', 'shopping-note', 'shopping-sync'].includes(action)) return json({ error: 'Unknown action' }, 400)
  const user = { id: who.userId }

  if (action === 'shopping-sync') {
    const [shoppingJob] = ((await db.rpc('shopping_jobs', { only_user: user.id })) ?? []) as ShoppingJob[]
    if (!shoppingJob) return json({ error: 'Pick the note first.' }, 400)
    const outcome = await syncShopping(shoppingJob)
    return json(outcome.body, outcome.status)
  }

  const [job] = ((await db.rpc('trilium_jobs', { only_user: user.id })) ?? []) as Job[]
  if (!job) return json({ error: 'Save the Trilium server and token first.' }, 400)
  if (action === 'sync') {
    const outcome = await sync(job, Date.now() + RUN_BUDGET_MS)
    return json(outcome.body, outcome.status)
  }

  try {
    const trilium = triliumClient({ server: job.server_url, token: job.token })
    if (action === 'test') {
      const info = await trilium.appInfo()
      await db.rpc('store_trilium_status', { for_user: user.id, sync_error: null, change_count: null })
      return json({ ok: true, version: typeof info?.appVersion === 'string' ? info.appVersion.slice(0, 20) : null })
    }

    const noteId = noteIdFromInput(typeof body.note === 'string' ? body.note : '')
    if (!noteId) return json({ error: 'That isn’t a Trilium note link or ID. In Trilium: right-click the note → Copy note link.' }, 400)
    const note = await trilium.getNote(noteId)
    const title = typeof note?.title === 'string' ? note.title : noteId
    if (action === 'shopping-note') {
      if ((note?.type ?? 'text') !== 'text') return json({ error: shoppingErrorText(new TriliumError('not-text')) }, 400)
      await db.rpc('store_shopping_note', { for_user: user.id, note_id: noteId, note_title: title })
      console.log('trilium-sync: shopping note stored')
      return json({ ok: true, title })
    }
    await db.rpc('store_trilium_root', { for_user: user.id, note_id: noteId, note_title: title })
    console.log('trilium-sync: root note stored')
    return json({ ok: true, title })
  } catch (error) {
    console.error(`trilium-sync: ${action} failed: ${error instanceof TriliumError ? error.code : 'error'}`)
    // a shopping note that can't be checked is only explained in the form
    if (action === 'shopping-note') return json({ error: shoppingErrorText(error) }, 502)
    const text = triliumErrorText(error)
    await db.rpc('store_trilium_status', { for_user: user.id, sync_error: text, change_count: null }).catch(() => {})
    return json({ error: text }, 502)
  }
})
