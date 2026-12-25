import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { checkServer, savedCopyTime } from '../../shared/data/reachability.js'
import { whenText } from './issues.js'
import './issues.css'

// On top of every page while the device is online but the app's server
// doesn't answer (v4.3).
function ServerDownBox({ onDetails }) {
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const saved = savedCopyTime(queryClient)

  async function tryNow() {
    setBusy(true)
    await checkServer(queryClient)
    setBusy(false)
  }

  return (
    <div className="server-down" role="status">
      <strong>Can’t reach the app’s server</strong>
      <p>
        {saved ? `You’re seeing the copy saved ${whenText(saved).length === 5 ? 'at' : 'on'} ${whenText(saved)}. ` : ''}
        Changes are paused; the app tries again every 30 seconds.
      </p>
      <div className="issue-actions">
        <button type="button" className="button-outline" onClick={tryNow} disabled={busy} aria-busy={busy}>
          Try now
        </button>
        <button type="button" className="button-outline" onClick={onDetails}>
          Details
        </button>
      </div>
    </div>
  )
}

export default ServerDownBox
