import { useEffect, useRef, useState } from 'react'
import { BriefBody } from '../../features/briefs/BriefWindow.jsx'
import { briefDate, briefTitle, isNew, isOn } from '../../features/briefs/briefs.js'
import '../../features/briefs/briefs.css'
import { useBriefs } from '../../features/briefs/useBriefs.js'
import { useSettings } from '../../features/settings/useSettings.js'
import { useToday } from '../../shared/hooks/useToday.js'
import ViewTabs from '../../shared/ui/ViewTabs.jsx'
import SwitchedOff from '../SwitchedOff.jsx'
import { BRIEF_PARTS } from '../pages.js'
import './briefsPage.css'

// The Briefs page in Trilium (v4.2, design "Briefs"): the app's daily briefs
// – the same content and links. The "Briefs" note shows them as tabs; a
// subnote (`part`) shows one brief full width. Opening a brief marks it as
// seen, so the amber dot goes away on the phone too. The brief settings stay
// in the app; a brief switched off there says so here.
function BriefsPage({ user, part }) {
  const today = useToday()
  const { settings } = useSettings(user.id)
  const briefs = useBriefs()
  const shown = BRIEF_PARTS.filter((kind) => isOn(settings, kind))
  const [picked, setPicked] = useState(null)
  const kind = part ?? (shown.includes(picked) ? picked : shown[0])

  if (part && !isOn(settings, part)) return <SwitchedOff title={briefTitle(settings, part)} where="Settings → Daily briefs" />
  if (!kind) return <SwitchedOff title="Daily briefs" where="Settings → Daily briefs" />

  return (
    <div className="briefs-page">
      {!part && shown.length > 1 && (
        <ViewTabs
          label="Briefs"
          idPrefix="brief"
          controls="brief-panel"
          value={kind}
          onChange={setPicked}
          options={shown.map((id) => ({ id, label: <TabLabel title={briefTitle(settings, id)} dot={isNew(briefs.byKind[id], today)} /> }))}
        />
      )}
      <BriefPanel key={kind} kind={kind} title={briefTitle(settings, kind)} brief={briefs.byKind[kind]} loading={briefs.loading} today={today} onSeen={briefs.markSeen} />
    </div>
  )
}

function TabLabel({ title, dot }) {
  return (
    <>
      {title}
      {dot && (
        <>
          <span className="brief-tab-dot" aria-hidden="true" />
          <span className="visually-hidden"> (new)</span>
        </>
      )}
    </>
  )
}

function BriefPanel({ kind, title, brief, loading, today, onSeen }) {
  // seen as soon as it is shown – asked once per brief and day: each save
  // gives `onSeen` a new identity, so it can't decide when to ask again
  const asked = useRef(null)
  const latestOnSeen = useRef(onSeen)
  useEffect(() => {
    latestOnSeen.current = onSeen
  })
  const briefId = brief?.id ?? null
  const seen = brief?.seen_on === today
  useEffect(() => {
    const key = `${briefId}:${today}`
    if (!briefId || seen || asked.current === key) return
    asked.current = key
    latestOnSeen.current(kind, today)
  }, [briefId, seen, kind, today])

  return (
    <section id="brief-panel" className={`brief-panel brief-${kind}`} aria-labelledby="brief-panel-title">
      <header className="brief-panel-head">
        <h1 id="brief-panel-title">{title}</h1>
        {brief && <p className="brief-panel-date">{briefDate(brief, today)}</p>}
      </header>
      {loading && !brief ? <p className="loading-line">Loading…</p> : <BriefBody kind={kind} brief={brief} today={today} />}
    </section>
  )
}

export default BriefsPage
