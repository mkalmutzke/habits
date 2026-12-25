import { whenText, lastedText, SERVICES, statusRows } from './issues.js'
import { StatusRow } from './IssuesWindow.jsx'
import '../../shared/ui/SectionNotice.css'
import './issues.css'

// Settings → Status and errors (v4.3, owner): every connection of the app and
// the error log of the last 30 days. `lastOk`: when each one last worked.
function StatusSettings({ issues, lastOk }) {
  const { open, fixed } = issues
  const log = [...open, ...fixed].sort((a, b) => b.issue.started_at.localeCompare(a.issue.started_at))
  return (
    <>
      <section className="settings-section" aria-label="Everything the app depends on">
        <h2 className="section-label">Everything the app depends on</h2>
        <ul className="status-rows">
          {statusRows(open, lastOk).map((row) => (
            <StatusRow key={row.id} {...row} />
          ))}
        </ul>
      </section>
      <section className="settings-section" aria-label="Error log, last 30 days">
        <h2 className="section-label">Error log, last 30 days</h2>
        {log.length === 0 ? (
          <p className="settings-hint">Nothing went wrong.</p>
        ) : (
          <ul className="status-rows">
            {log.map(({ issue, name, tone }) => (
              <StatusRow
                key={issue.id}
                tone={issue.resolved_at ? 'ok' : tone}
                name={name}
                text={`${whenText(issue.started_at)} · ${issue.resolved_at ? `fixed after ${lastedText(issue.started_at, issue.resolved_at)}` : 'not fixed yet'}${name.startsWith(SERVICES[issue.service].replace(/s$/, '')) ? '' : ` · ${SERVICES[issue.service]}`}`}
                code={issue.code}
              />
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

export default StatusSettings
