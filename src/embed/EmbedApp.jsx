import { createElement } from 'react'
import SignInScreen from '../features/account/SignInScreen.jsx'
import { useSession } from '../features/account/useSession.js'
import DataProvider from '../shared/data/DataProvider.jsx'
import { cacheKey } from '../shared/data/deviceCache.js'
import { isConfigured } from '../shared/data/supabaseClient.js'
import EmbedGate from './EmbedGate.jsx'
import { PAGES } from './pages.js'
import { pageComponent } from './registry.js'

// A page of the app shown inside Trilium (v4.1). Same sign-in and the same
// database rules as the app; nothing is loaded until the Trilium widgets are
// switched on (EmbedGate). Its own device copy, apart from the app's.
// v4.2: `part` – one part of a page (a subnote), or null.
function EmbedApp({ page, part = null }) {
  const { session, loading } = useSession()

  if (!page) return <UnknownPage />
  if (!isConfigured) {
    return (
      <section className="embed-message">
        <h1>Not set up</h1>
        <p>This copy of Habits has no database connection configured.</p>
      </section>
    )
  }
  if (loading) return <div className="boot" aria-busy="true" aria-label="Loading" />
  if (!session) return <SignInScreen />

  return (
    <DataProvider key={session.user.id} userId={session.user.id} cacheName={cacheKey(`embed:${session.user.id}`)}>
      <EmbedGate>
        <main className="embed-page">
          {createElement(pageComponent(page), { page, part, user: session.user })}
        </main>
      </EmbedGate>
    </DataProvider>
  )
}

function UnknownPage() {
  return (
    <section className="embed-message">
      <h1>Unknown page</h1>
      <p>
        This Trilium note points to a page Habits doesn’t have. Pages: {Object.keys(PAGES).map((name) => `?page=${name}`).join(', ')}. Import
        the widget package again from Settings → Trilium widgets.
      </p>
    </section>
  )
}

export default EmbedApp
