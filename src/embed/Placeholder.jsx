import { PAGES } from './pages.js'

function Placeholder({ page }) {
  return (
    <section className="embed-message">
      <h1>{PAGES[page].title}</h1>
      <p>This page is on its way.</p>
    </section>
  )
}

export default Placeholder
