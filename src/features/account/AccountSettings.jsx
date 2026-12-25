import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useOnline } from '../../shared/data/hooks.js'
import { supabase } from '../../shared/data/supabaseClient.js'
import ConfirmDelete from '../../shared/ui/ConfirmDelete.jsx'
import { disablePush } from '../notifications/pushDevice.js'
import ChangeEmail from './ChangeEmail.jsx'
import { signOut } from './useSession.js'

// Settings → Account and data: change the email, sign out, delete the account.
function AccountSettings({ user }) {
  const queryClient = useQueryClient()
  const online = useOnline()
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)

  // Signing out also removes this device's read-only copy.
  async function handleSignOut() {
    setBusy('sign-out')
    try {
      // this device stops receiving this account's reminders
      await disablePush().catch(() => {})
      await signOut()
    } finally {
      // the sign-in screen then removes this device's saved copy
      queryClient.clear()
    }
  }

  async function handleDeleteAccount() {
    setBusy('delete')
    setError(null)
    const { error: rpcError } = await supabase.rpc('delete_my_account')
    if (rpcError) {
      setError('Couldn’t delete the account – please try again.')
      setBusy(null)
      return
    }
    queryClient.clear()
    await signOut()
  }

  return (
    <>
      <div className="settings-card padded">
        <p className="signed-in">
          <span className="status-dot" aria-hidden="true" />
          Signed in as <strong>{user.email}</strong>
        </p>
        <ChangeEmail currentEmail={user.email} />
        <p className="settings-hint">
          You stay signed in on this device until you sign out. Habits and to-dos are saved in the
          cloud and update live on all your devices; without a connection you can still look at
          them.
        </p>
        <div className="settings-actions">
          <button
            type="button"
            className="button-ghost"
            onClick={handleSignOut}
            disabled={busy !== null}
            aria-busy={busy === 'sign-out'}
          >
            {busy === 'sign-out' && <span className="spinner" aria-hidden="true" />}
            Sign out
          </button>
        </div>
      </div>

      <div className="settings-card padded">
        <ConfirmDelete
          label="Delete my account"
          question="Delete your account with all habits, to-dos and settings? This can’t be undone."
          keepLabel="Keep my account"
          confirmLabel="Delete everything"
          onConfirm={handleDeleteAccount}
          disabled={!online}
          confirmDisabled={busy !== null || !online}
          busy={busy === 'delete'}
        />
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </>
  )
}

export default AccountSettings
