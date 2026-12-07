// trilium-sync (v4.0): the link between the to-dos and the owner's Trilium
// notes (design "Trilium sync", Step 33). This first step only connects:
//   { action: 'test' }                 can Trilium be reached with the saved token?
//   { action: 'set-root', note: '…' }  check a pasted note link or ID and store it
//                                      as the root of the to-do tree
// Syncing the to-dos follows in the next steps. Called by the signed-in app
// only. Logs only short reasons – never the token or note contents.
import { db, userFromToken } from '../_shared/admin.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { noteIdFromInput, triliumClient, TriliumError, triliumErrorText } from '../_shared/trilium.js'

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

type Job = { user_id: string; server_url: string; token: string; root_note_id: string | null }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })

  const user = await userFromToken((req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')).catch(() => null)
  if (!user) return json({ error: 'Unauthorized' }, 401)

  const body = await req.json().catch(() => ({}))
  const action = typeof body?.action === 'string' ? body.action : ''
  if (action !== 'test' && action !== 'set-root') return json({ error: 'Unknown action' }, 400)

  const [job] = ((await db.rpc('trilium_jobs', { only_user: user.id })) ?? []) as Job[]
  if (!job) return json({ error: 'Save the Trilium server and token first.' }, 400)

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
