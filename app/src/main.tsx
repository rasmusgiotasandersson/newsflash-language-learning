import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Local development only: lets this window run translation-benchmark jobs (see src/bench/agent.ts).
if (__CLAUDE_CODE__) void import('./bench/agent').then((m) => m.start())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
