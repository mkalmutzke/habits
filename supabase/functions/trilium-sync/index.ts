// trilium-sync (v4.0): the link between the to-dos and the owner's Trilium
// notes (design "Trilium sync", Step 33).
//   { action: 'test' }                 can Trilium be reached with the saved token?
//   { action: 'set-root', note: '…' }  check a pasted note link or ID and store it
//                                      as the root of the to-do tree
//   { action: 'sync' }                 sync both ways: Trilium's changes into the
//                                      app, then the app's tree into Trilium (part 3);
//                                      Resync everything only writes into Trilium
// Called by the signed-in app only (the scheduler comes in part 4). Logs only
// counts and short reasons – never the token or note contents.
import { db, userFromToken } from '../_shared/admin.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { noteIdFromInput, triliumClient, TriliumError, triliumErrorText } from '../_shared/trilium.js'
import { syncRun } from '../_shared/triliumSync.js'

// Edge Functions may run 150 seconds: a run stops writing after 100 and the
// next one continues
const RUN_BUDGET_MS = 100_000

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

type Job = { user_id: string; server_url: string; token: string; root_note_id: string | null; full_push_pending: boolean; push_mode: string }
type Links = { links: unknown[]; removed: string[] }

// the database side of a run (see _shared/triliumSync.js)
const appOf = (userId: string) => ({
  load: () => db.rpc('trilium_todo_tree', { for_user: userId }),
  links: async () => (await db.rpc('trilium_links_of', { for_user: userId })) ?? [],
  apply: (ops: unknown[]) => db.rpc('apply_trilium_changes', { for_user: userId, changes: ops }),
  saveLinks: ({ links, removed }: Links) => db.rpc('store_trilium_links', { for_user: userId, links, removed }),
})

async function sync(job: Job) {
  const userId = job.user_id
  if (!job.root_note_id) return json({ error: 'Choose the root note first.' }, 400)
  if ((await db.rpc('claim_trilium_run', { for_user: userId })) !== true) {
    return json({ error: 'A sync is already running – try again in a moment.' }, 409)
  }
  const deadline = Date.now() + RUN_BUDGET_MS
  try {
    const trilium = triliumClient({ server: job.server_url, token: job.token })
    const mode = job.full_push_pending && job.push_mode === 'resync' ? 'resync' : 'root'
    const result = await syncRun({ trilium, rootNoteId: job.root_note_id, app: appOf(userId), mode, deadline })
    await db.rpc('finish_trilium_run', { for_user: userId, sync_error: null, change_count: result.changes, push_done: result.finished, remaining: result.remaining })
    console.log(`trilium-sync: ${result.changes} changes (${result.fromTrilium} from Trilium), ${result.finished ? 'finished' : `${result.remaining} left`}`)
    return json({ ok: true, changes: result.changes, finished: result.finished, remaining: result.remaining })
  } catch (error) {
    const text = triliumErrorText(error)
    console.error(`trilium-sync: sync failed: ${error instanceof TriliumError ? error.code : error instanceof Error ? error.message.slice(0, 120) : 'error'}`)
    await db.rpc('finish_trilium_run', { for_user: userId, sync_error: text, change_count: null, push_done: false, remaining: null }).catch(() => {})
    return json({ error: text }, 502)
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })

  const user = await userFromToken((req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')).catch(() => null)
  if (!user) return json({ error: 'Unauthorized' }, 401)

  const body = await req.json().catch(() => ({}))
  const action = typeof body?.action === 'string' ? body.action : ''
  if (!['test', 'set-root', 'sync'].includes(action)) return json({ error: 'Unknown action' }, 400)

  const [job] = ((await db.rpc('trilium_jobs', { only_user: user.id })) ?? []) as Job[]
  if (!job) return json({ error: 'Save the Trilium server and token first.' }, 400)
  if (action === 'sync') return sync(job)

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
    await db.rpc('store_trilium_root', { for_user: user.id, note_id: noteId, note_title: title })
    console.log('trilium-sync: root note stored')
    return json({ ok: true, title })
  } catch (error) {
    const text = triliumErrorText(error)
    console.error(`trilium-sync: ${action} failed: ${error instanceof TriliumError ? error.code : 'error'}`)
    await db.rpc('store_trilium_status', { for_user: user.id, sync_error: text, change_count: null }).catch(() => {})
    return json({ error: text }, 502)
  }
})
