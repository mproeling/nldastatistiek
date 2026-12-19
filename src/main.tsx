import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { StudentProvider } from './context/StudentContext'
import { LearningContentProvider } from './context/LearningContentContext'
import { AtonChatProvider } from './context/AtonChatContext'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StudentProvider>
      <LearningContentProvider>
        <AtonChatProvider>
          <App />
        </AtonChatProvider>
      </LearningContentProvider>
    </StudentProvider>
  </StrictMode>,
)
