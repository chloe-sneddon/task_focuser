import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { applyAccent, savedAccent } from './lib/accent.js'
import { applyTheme, savedTheme } from './lib/theme.js'

// Before the first render, so the page never flashes the default colours.
applyAccent(savedAccent())
applyTheme(savedTheme())

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
