// Notes the result of a sync run for the error notifier (v4.3): no error =
// it worked. Returns whether that was stored; the function puts it in its
// answer as `reported`, so the 5-minute check (private.check_syncs) doesn't
// count the same run twice. Never throws: a sync must not fail because of it.
import { db } from './admin.ts'
import { errorCode, errorLine } from './syncReport.js'

export async function reportSync(service: 'calendars' | 'garmin' | 'ibkr', error?: unknown): Promise<boolean> {
  const failed = error === undefined ? {} : { failed_code: errorCode(error), failed_message: errorLine(error) }
  try {
    await db.rpc('report_sync', { sync_service: service, ...failed })
    return true
  } catch (cause) {
    console.error(`${service}: the result could not be noted: ${cause instanceof Error ? cause.message.slice(0, 120) : 'error'}`)
    return false
  }
}
