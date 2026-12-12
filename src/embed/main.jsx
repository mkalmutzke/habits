import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/space-grotesk/500.css'
import '@fontsource/space-grotesk/600.css'
import '@fontsource/archivo/400.css'
import '@fontsource/archivo/500.css'
import '@fontsource/archivo/600.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import '../shared/styles/base.css'
import '../shared/styles/buttons.css'
import '../shared/styles/forms.css'
import ToastProvider from '../shared/ui/ToastProvider.jsx'
import EmbedApp from './EmbedApp.jsx'
import { pageFromLocation, partFromLocation } from './pages.js'
import './embed.css'

// Entry of embed.html – the pages Trilium shows (v4.1). The app (index.html)
// never loads this file: scripts/check-separation.mjs looks for this marker
// in the app's built files.
export const EMBED_ENTRY = 'habits-embed-entry-v4.1'
document.documentElement.dataset.entry = EMBED_ENTRY

const page = pageFromLocation(window.location.search)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ToastProvider>
      <EmbedApp page={page} part={partFromLocation(window.location.search, page)} />
    </ToastProvider>
  </StrictMode>,
)
