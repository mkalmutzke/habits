// The connection to Habits (v4.4): sign-in by email code, both lists in one
// answer, all changes in one go. Only the background script uses this, so two
// windows never renew the sign-in at the same time.
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

const storage = {
  getItem: async (key) => (await chrome.storage.local.get(key))[key] ?? null,
  setItem: (key, value) => chrome.storage.local.set({ [key]: value }),
  removeItem: (key) => chrome.storage.local.remove(key),
}

const supabase = createClient(url, publishableKey, {
  auth: { storage, storageKey: 'habits-session', persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
})

export class OfflineError extends Error {}
export class ChangedError extends Error {}
export class SignedOutError extends Error {}

function check({ data, error, status }) {
  if (!error) return data
  if (status === 409 || error.code === 'PT409') throw new ChangedError(error.message)
  if (status === 401) throw new SignedOutError(error.message)
  if (!status || status >= 500) throw new OfflineError(error.message)
  throw new Error(error.message)
}

// The signed-in user or null. Not being able to renew the sign-in because
// there is no connection is not the same as being signed out.
export async function currentUser() {
  const { data, error } = await supabase.auth.getSession()
  if (data.session) return { id: data.session.user.id, email: data.session.user.email }
  if (error && (error.name === 'AuthRetryableFetchError' || !error.status || error.status >= 500)) throw new OfflineError(error.message)
  return null
}

export async function sendCode(email) {
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
  // for an unknown address the answer looks the same, as in the app
  if (error && !/signups? not allowed|otp_disabled|not found|private/i.test(`${error.code} ${error.message}`)) throw friendly(error)
}

export async function verifyCode(email, code) {
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' })
  if (error) throw friendly(error)
}

function friendly(error) {
  const text = `${error.code ?? ''} ${error.message ?? ''}`
  if (/fetch|network/i.test(text)) return new Error('No connection to Habits. Please try again.')
  if (/rate|too many|429/i.test(text)) return new Error('Too many attempts. Please wait a few minutes.')
  if (/expired|invalid|otp/i.test(text)) return new Error('This code is wrong or has expired. Ask for a new one.')
  return new Error('Something went wrong. Please try again.')
}

export const signOut = () => supabase.auth.signOut({ scope: 'local' })

// Both lists. Anything that isn't a complete answer is an error – it must
// never look like "everything was deleted".
export async function loadLists() {
  const data = check(await supabase.rpc('link_snapshot'))
  if (typeof data?.revision !== 'number' || !Array.isArray(data.bookmarks) || !Array.isArray(data.reading)) throw new OfflineError('Incomplete answer')
  return {
    revision: data.revision,
    bookmarks: data.bookmarks.map(({ parent_id: folder, area, ...row }) => ({ ...row, parent: folder ?? area })),
    reading: data.reading,
  }
}

// "I'm here": Habits lists this browser and answers whether it is the bridge.
export async function checkIn({ id, name, braveSync, syncOn }) {
  const answer = check(await supabase.rpc('link_check_in', { browser_id: id, browser_name: name, uses_brave_sync: braveSync, is_syncing: syncOn }))
  return { name: answer.name, bridge: answer.bridge, others: answer.other_bridges, revision: answer.revision }
}

export const changeBrowser = async (id, values) => check(await supabase.from('link_browsers').update(values).eq('id', id))
export const forgetBrowser = async (id) => check(await supabase.from('link_browsers').delete().eq('id', id))

export async function applyChanges(revision, changes) {
  return check(await supabase.rpc('apply_link_changes', { expected_revision: revision, changes }))
}
