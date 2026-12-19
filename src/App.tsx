import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import { Loader2 } from 'lucide-react'
import { useStudent } from './context/StudentContext'
import Login from './pages/Login'
import Onboarding from './pages/Onboarding'
import Dashboard from './pages/Dashboard'
import Module from './pages/Module'
import Tutor from './pages/Tutor'
import OldExams from './pages/OldExams'
import Quiz from './pages/Quiz'
import Settings from './pages/Settings'
import Meldingen from './pages/Meldingen'
import Progression from './pages/Progression'
import LeaderboardPage from './pages/Leaderboard'
import BattleSelect from './pages/BattleSelect'
import BattleInvites from './pages/BattleInvites'
import BattleWait from './pages/BattleWait'
import BattlePlay from './pages/BattlePlay'
import ContentStudio from './pages/ContentStudio'
import AdminStudents from './pages/AdminStudents'
import AdminStudentDetail from './pages/AdminStudentDetail'
import AdminStudentModule from './pages/AdminStudentModule'
import FloatingChat from './components/FloatingChat'
import SiteFooter from './components/SiteFooter'

/** Scrolls to the hash anchor after each navigation, overriding browser scroll restoration. */
function ScrollToHash(): null {
  const location = useLocation()
  useEffect(() => {
    if (location.hash) {
      const el = document.getElementById(location.hash.slice(1))
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [location])
  return null
}

function ProtectedRoute({ children }: { children: React.ReactNode }): JSX.Element {
  const { isAuthenticated, isOnboarded } = useStudent()
  if (!isAuthenticated) return <Navigate to="/" replace />
  if (!isOnboarded) return <Navigate to="/onboarding" replace />
  return <>{children}</>
}

function AdminRoute({ children }: { children: React.ReactNode }): JSX.Element {
  const { isAuthenticated, isOnboarded, isAdmin, sessionReady } = useStudent()
  if (!sessionReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-navy-900 text-navy-400">
        <Loader2 className="w-8 h-8 animate-spin text-gold" aria-hidden />
      </div>
    )
  }
  if (!isAuthenticated) return <Navigate to="/" replace />
  if (!isOnboarded) return <Navigate to="/onboarding" replace />
  if (!isAdmin) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

function App(): JSX.Element {
  const { isAuthenticated, isOnboarded } = useStudent()

  return (
    <BrowserRouter>
      <ScrollToHash />
      <Routes>
        <Route
          path="/"
          element={
            !isAuthenticated
              ? <Login />
              : <Navigate to={isOnboarded ? '/dashboard' : '/onboarding'} replace />
          }
        />
        <Route
          path="/onboarding"
          element={
            !isAuthenticated
              ? <Navigate to="/" replace />
              : isOnboarded
              ? <Navigate to="/dashboard" replace />
              : <Onboarding />
          }
        />
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/module/:id" element={<ProtectedRoute><Module /></ProtectedRoute>} />
        <Route path="/tutor" element={<ProtectedRoute><Tutor /></ProtectedRoute>} />
        <Route path="/oude-tentamens" element={<ProtectedRoute><OldExams /></ProtectedRoute>} />
        <Route path="/quiz/:id" element={<ProtectedRoute><Quiz /></ProtectedRoute>} />
        <Route path="/battle/uitnodigingen" element={<ProtectedRoute><BattleInvites /></ProtectedRoute>} />
        <Route path="/battle/wacht/:invitationId" element={<ProtectedRoute><BattleWait /></ProtectedRoute>} />
        <Route path="/battle/speel/:sessionId" element={<ProtectedRoute><BattlePlay /></ProtectedRoute>} />
        <Route path="/battle/:battleMode" element={<ProtectedRoute><BattleSelect /></ProtectedRoute>} />
        <Route path="/progressie" element={<ProtectedRoute><Progression /></ProtectedRoute>} />
        <Route path="/ranglijst" element={<ProtectedRoute><LeaderboardPage /></ProtectedRoute>} />
        <Route path="/meldingen" element={<ProtectedRoute><Meldingen /></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
        <Route path="/content" element={<AdminRoute><ContentStudio /></AdminRoute>} />
        <Route path="/content/:moduleId" element={<AdminRoute><ContentStudio /></AdminRoute>} />
        <Route path="/admin/students" element={<AdminRoute><AdminStudents /></AdminRoute>} />
        <Route path="/admin/students/:studentId/modules/:moduleId" element={<AdminRoute><AdminStudentModule /></AdminRoute>} />
        <Route path="/admin/students/:id" element={<AdminRoute><AdminStudentDetail /></AdminRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <SiteFooter />
      <FloatingChat />
    </BrowserRouter>
  )
}

export default App
