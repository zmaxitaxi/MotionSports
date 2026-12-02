import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArcadeApp } from './app/ArcadeApp'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ArcadeApp />
  </StrictMode>,
)
