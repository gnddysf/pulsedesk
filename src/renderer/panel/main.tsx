import '@fontsource-variable/instrument-sans/wght.css'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'

// Loaded before the first render so the UI never flashes placeholder values.
const [settings, system, status] = await Promise.all([
  window.pulse.getSettings(),
  window.pulse.getSystem(),
  window.pulse.getStatus(),
])
createRoot(document.getElementById('root')!).render(<App initial={{ settings, system, status }} />)
