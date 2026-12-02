import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { SprintApp } from './sports/sprint/SprintApp'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SprintApp />
  </StrictMode>,
)
