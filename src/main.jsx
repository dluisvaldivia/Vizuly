import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { getInitialLook, setLook } from './controllers/lookController.js'
import { getInitialTheme, setTheme } from './controllers/themeController.js'

// Before the first render, so the page never flashes the wrong colours.
setTheme(getInitialTheme())
setLook(getInitialLook())

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
