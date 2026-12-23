import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { getInitialLook, setLook } from './controllers/lookController.js'
import { getInitialTheme, setTheme } from './controllers/themeController.js'
import { voiceAvailable, voiceToken } from './controllers/syncController.js'
import { setVoiceAccess } from './speech/voiceAccess.ts'

// Before the first render, so the page never flashes the wrong colours.
setTheme(getInitialTheme())
setLook(getInitialLook())

setVoiceAccess({ available: voiceAvailable, token: voiceToken })

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
