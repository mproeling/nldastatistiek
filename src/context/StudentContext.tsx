import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react'
import type { Student, UserRole, QuizChatQuestionSnapshot } from '../types'
import { NL_LANDMACHT_RANK_COUNT } from '../data/nl_landmacht_ranks'

interface StudentContextType {
  student: Student | null
  progress: Record<string, { score: number; completed: boolean; xp_pending_claim: number }>
  aiSettings: {
    instructions: string
    hintMode: 'hints' | 'direct'
    responseStyle: string
    useMath: boolean
    useEmoji: boolean
  }
  theme: string
  setTheme: (theme: string) => void
  register: (email: string, password: string, name: string) => Promise<string | null>
  login: (email: string, password: string) => Promise<string | null>
  completeOnboarding: (profile: Partial<Student>) => Promise<void>
  logout: () => void
  updateProgress: (moduleKey: string, score: number) => Promise<Record<string, unknown> | undefined>
  claimModuleXp: (moduleKey: string) => Promise<boolean>
  claimLearningHistoryXp: (index: number) => Promise<boolean>
  setAiSettings: (settings: typeof DEFAULT_AI_SETTINGS) => void
  /** Haalt het profiel opnieuw op van de server (o.a. learning_history). */
  refresh_profile: () => Promise<void>
  isAuthenticated: boolean
  isOnboarded: boolean
  isAdmin: boolean
  /** True wanneer een eventuele `/api/auth/me`-controle is afgerond (geen wacht op rol meer). */
  sessionReady: boolean
  currentFlashcard: { front: string; back: string } | null
  setCurrentFlashcard: (card: { front: string; back: string } | null) => void
  /** Alleen tijdens oefentoets: huidige vraag voor Aton (FloatingChat). */
  currentQuizChatContext: QuizChatQuestionSnapshot | null
  setCurrentQuizChatContext: (ctx: QuizChatQuestionSnapshot | null) => void
}

const StudentContext = createContext<StudentContextType | null>(null)

const DEFAULT_PROGRESS: Record<string, { score: number; completed: boolean; xp_pending_claim: number }> = {}

const DEFAULT_AI_SETTINGS = {
  instructions: 'Leg alles zo eenvoudig mogelijk uit. Gebruik korte zinnen en concrete voorbeelden.',
  hintMode: 'hints' as const,
  responseStyle: 'encouraging',
  useMath: true,
  useEmoji: false,
}

// Maps the API user object to the Student type used in the frontend.
function map_user_to_student(user: Record<string, unknown>): Student {
  const role: UserRole = user.role === 'admin' ? 'admin' : 'student'
  const lvl = user.level != null ? Number(user.level) : 1
  const xp_total = user.xp_total != null ? Number(user.xp_total) : 0

  return {
    id: String(user.id),
    email: user.email as string,
    name: user.name as string,
    role,
    level:
      Number.isFinite(lvl) && lvl >= 1
        ? Math.min(NL_LANDMACHT_RANK_COUNT, Math.floor(lvl))
        : 1,
    xpTotal: Number.isFinite(xp_total) && xp_total >= 0 ? Math.floor(xp_total) : 0,
    learningStyle: (user.learning_style as Student['learningStyle']) || 'visual',
    explanationMode: (user.explanation_mode as 'hints' | 'direct') || 'hints',
    hintMode: (user.explanation_mode as 'hints' | 'direct') || 'hints',
    studyTimePerDay: (user.study_time_per_day as number) || 30,
    timePerDay: String(user.study_time_per_day || 30),
    difficultTopics: (user.difficult_topics as string[]) || [],
    learningHistory: Array.isArray(user.learning_history) ? user.learning_history : [],
    isAuthenticated: true,
    isOnboarded: (user.onboarded as boolean) || false,
    onboarded: (user.onboarded as boolean) || false,
  } as Student
}

export function StudentProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState(() => localStorage.getItem('dsce_theme') || 'dark')

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('dsce_theme', theme)
  }, [theme])

  const setTheme = (t: string) => setThemeState(t)

  const [student, setStudent] = useState<Student | null>(null)
  const [session_ready, set_session_ready] = useState(() => !localStorage.getItem('dsce_token'))
  const [progress, setProgress] = useState<
    Record<string, { score: number; completed: boolean; xp_pending_claim: number }>
  >(DEFAULT_PROGRESS)
  const [currentFlashcard, setCurrentFlashcard] = useState<{ front: string; back: string } | null>(null)
  const [currentQuizChatContext, setCurrentQuizChatContext] = useState<QuizChatQuestionSnapshot | null>(null)

  const [aiSettings, setAiSettings] = useState(() => {
    try {
      const a = localStorage.getItem('dsce_ai_settings')
      return a ? JSON.parse(a) : DEFAULT_AI_SETTINGS
    } catch { return DEFAULT_AI_SETTINGS }
  })

  const get_token = () => localStorage.getItem('dsce_token')

  // Fetches all progress records for the current user and merges them into state.
  async function load_progress(token: string) {
    try {
      const res = await fetch('/api/progress', { headers: { Authorization: `Bearer ${token}` } })
      if (!res.ok) return
      const rows: {
        module_key?: string
        module_id?: number
        score: number
        completed: boolean
        xp_pending_claim?: number
      }[] = await res.json()
      const map: Record<string, { score: number; completed: boolean; xp_pending_claim: number }> = {}
      rows.forEach(r => {
        const k = r.module_key != null ? String(r.module_key) : String(r.module_id)
        map[k] = {
          score: r.score,
          completed: r.completed,
          xp_pending_claim: Number(r.xp_pending_claim) || 0,
        }
      })
      setProgress(map)
    } catch { /* ignore */ }
  }

  // On mount, verify stored token and restore the session.
  useEffect(() => {
    const token = get_token()
    if (!token) return

    fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => res.ok ? res.json() : Promise.reject())
      .then(user => {
        setStudent(map_user_to_student(user))
        load_progress(token)
      })
      .catch(() => localStorage.removeItem('dsce_token'))
      .finally(() => {
        set_session_ready(true)
      })
  }, [])

  const refresh_profile = useCallback(async () => {
    const token = get_token()
    if (!token) return
    try {
      const res = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
      if (!res.ok) return
      const user = await res.json()
      setStudent(map_user_to_student(user))
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    localStorage.setItem('dsce_ai_settings', JSON.stringify(aiSettings))
  }, [aiSettings])

  // Registers a new account. Returns an error string on failure, null on success.
  const register = async (email: string, password: string, name: string): Promise<string | null> => {
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name }),
      })
      const data = await res.json()
      if (!res.ok) return data.error || 'Registreren mislukt'

      localStorage.setItem('dsce_token', data.token)
      setStudent(map_user_to_student(data.user))
      set_session_ready(true)
      await load_progress(data.token)
      return null
    } catch {
      return 'Kon geen verbinding maken met de server'
    }
  }

  // Logs in with email and password. Returns an error string on failure, null on success.
  const login = async (email: string, password: string): Promise<string | null> => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await res.json()
      if (!res.ok) return data.error || 'Inloggen mislukt'

      localStorage.setItem('dsce_token', data.token)
      setStudent(map_user_to_student(data.user))
      set_session_ready(true)
      await load_progress(data.token)
      return null
    } catch {
      return 'Kon geen verbinding maken met de server'
    }
  }

  // Saves onboarding profile data to the API and updates local state.
  const completeOnboarding = async (profile: Partial<Student>): Promise<void> => {
    const token = localStorage.getItem('dsce_token')

    const body = {
      learning_style: profile.learningStyle,
      explanation_mode: profile.explanationMode || profile.hintMode,
      study_time_per_day: profile.studyTimePerDay || Number(profile.timePerDay),
      difficult_topics: profile.difficultTopics,
      onboarded: true,
    }

    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      })
      if (res.ok) {
        const user = await res.json()
        setStudent(map_user_to_student(user))
        return
      }
    } catch { /* fall through to local update */ }

    // Fallback: update local state only if API call fails
    setStudent(prev =>
      prev ? { ...prev, ...profile, onboarded: true, role: prev.role } as Student : prev
    )
  }

  const logout = () => {
    setStudent(null)
    setProgress(DEFAULT_PROGRESS)
    setAiSettings(DEFAULT_AI_SETTINGS)
    setCurrentQuizChatContext(null)
    localStorage.removeItem('dsce_token')
    localStorage.removeItem('dsce_ai_settings')
    set_session_ready(true)
  }

  const updateProgress = useCallback(async (moduleKey: string, score: number) => {
    const completed = score >= 60
    setProgress(prev => ({
      ...prev,
      [moduleKey]: {
        ...prev[moduleKey],
        score,
        completed,
        xp_pending_claim: prev[moduleKey]?.xp_pending_claim ?? 0,
      },
    }))

    const token = get_token()
    if (!token) return undefined

    try {
      const res = await fetch(`/api/progress/${encodeURIComponent(moduleKey)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ score }),
      })
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          xp_pending_claim?: number
          score?: number
          completed?: boolean
        }
        setProgress(prev => ({
          ...prev,
          [moduleKey]: {
            score: data.score ?? score,
            completed: data.completed ?? completed,
            xp_pending_claim: Number(data.xp_pending_claim) || 0,
          },
        }))
        await load_progress(token)
        return data
      }
    } catch { /* local state already updated; API failure is non-fatal */ }
    return undefined
  }, [])

  const claimModuleXp = useCallback(async (moduleKey: string): Promise<boolean> => {
    const token = get_token()
    if (!token) return false
    try {
      const res = await fetch(`/api/progress/${encodeURIComponent(moduleKey)}/claim-xp`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) return false
      const data = (await res.json().catch(() => ({}))) as {
        score?: number
        completed?: boolean
        xp_pending_claim?: number
      }
      setProgress(prev => ({
        ...prev,
        [moduleKey]: {
          score: data.score ?? prev[moduleKey]?.score ?? 0,
          completed: data.completed ?? prev[moduleKey]?.completed ?? false,
          xp_pending_claim: Number(data.xp_pending_claim) || 0,
        },
      }))
      await refresh_profile()
      return true
    } catch {
      return false
    }
  }, [refresh_profile])

  const claimLearningHistoryXp = useCallback(async (index: number): Promise<boolean> => {
    const token = get_token()
    if (!token) return false
    try {
      const res = await fetch(
        `/api/auth/learning-history/${encodeURIComponent(String(index))}/claim-xp`,
        { method: 'POST', headers: { Authorization: `Bearer ${token}` } }
      )
      if (!res.ok) return false
      await refresh_profile()
      return true
    } catch {
      return false
    }
  }, [refresh_profile])

  return (
    <StudentContext.Provider value={{
      student,
      progress,
      aiSettings,
      theme,
      setTheme,
      register,
      login,
      completeOnboarding,
      logout,
      updateProgress,
      claimModuleXp,
      claimLearningHistoryXp,
      setAiSettings,
      refresh_profile,
      isAuthenticated: !!student,
      isOnboarded: !!student?.onboarded,
      isAdmin: student?.role === 'admin',
      sessionReady: session_ready,
      currentFlashcard,
      setCurrentFlashcard,
      currentQuizChatContext,
      setCurrentQuizChatContext,
    }}>
      {children}
    </StudentContext.Provider>
  )
}

export const useStudent = () => {
  const context = useContext(StudentContext)
  if (!context) throw new Error('useStudent must be used within StudentProvider')
  return context
}
