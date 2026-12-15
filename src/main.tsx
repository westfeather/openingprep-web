import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './i18n'
import './index.css'
import App from './App.tsx'
import Privacy from './pages/Privacy.tsx'
import Credits from './pages/Credits.tsx'
import { initAnalytics } from './lib/analytics'

initAnalytics()

// Three pages, picked by the address: the app itself, /privacy and /credits
const path = window.location.pathname.replace(/\/+$/, '')
const Page = path === '/privacy' ? Privacy : path === '/credits' ? Credits : App

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
)
