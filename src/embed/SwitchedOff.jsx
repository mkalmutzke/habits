// v4.2: a part of the app that is switched off in the app's Settings (a brief,
// Garmin, server health) says so in Trilium instead of showing nothing.
function SwitchedOff({ title, where }) {
  return (
    <section className="embed-message">
      <h1>{title} – switched off in the app</h1>
      <p>Switch it on in the Habits app under {where} to see it here.</p>
    </section>
  )
}

export default SwitchedOff
