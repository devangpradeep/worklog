import { createRoot } from 'react-dom/client'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/dm-sans/latin-700.css'
import './styles.css'
import Capture from './Capture'
import Dashboard from './Dashboard'
import Reminders from './Reminders'

const page = new URLSearchParams(window.location.search).get('window')
document.body.classList.toggle('is-capture', page === 'capture' || page === 'reminders')
createRoot(document.getElementById('root')!).render(
  page === 'capture' ? <Capture /> : page === 'reminders' ? <Reminders /> : <Dashboard />,
)
