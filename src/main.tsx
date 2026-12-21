import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import '@fontsource/manrope/400.css'
import '@fontsource/manrope/500.css'
import '@fontsource/manrope/600.css'
import '@fontsource/manrope/700.css'
import '@fontsource/manrope/800.css'
import '@fontsource/manrope/cyrillic-400.css'
import '@fontsource/manrope/cyrillic-500.css'
import '@fontsource/manrope/cyrillic-600.css'
import '@fontsource/manrope/cyrillic-700.css'
import '@fontsource/manrope/cyrillic-800.css'
import '@fontsource/unbounded/500.css'
import '@fontsource/unbounded/700.css'
import '@fontsource/unbounded/900.css'
import '@fontsource/unbounded/cyrillic-500.css'
import '@fontsource/unbounded/cyrillic-700.css'
import '@fontsource/unbounded/cyrillic-900.css'
import './index.css'
import App from './App.tsx'
import { AppStoreProvider } from './store/AppStore.tsx'
import { PersonalStoreProvider } from './store/PersonalStore.tsx'

// GitHub Pages project sites are served from /<repo>/; keep the router in sync
// with the build base (GH_PAGES_BASE) so deep links and refreshes work.
const routerBasename = import.meta.env.BASE_URL.replace(/\/$/, '') || undefined

// Handle the GitHub Pages 404.html redirect: /<repo>/?/<route> → /<repo>/<route>
;(function restoreSpaRedirect() {
  const search = window.location.search
  if (search && search.startsWith('?/')) {
    const decoded = decodeURIComponent(search.slice(1))
    const url = routerBasename
      ? routerBasename + decoded + window.location.hash
      : decoded + window.location.hash
    window.history.replaceState(null, '', url)
  }
})()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={routerBasename}>
      <AppStoreProvider>
        <PersonalStoreProvider>
          <App />
        </PersonalStoreProvider>
      </AppStoreProvider>
    </BrowserRouter>
  </StrictMode>,
)
