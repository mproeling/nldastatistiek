import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Module, Quiz } from '../types'
import { modules as builtin_modules } from '../data/modules'
import { quizzes as builtin_quizzes } from '../data/quizData'
import { useStudent } from './StudentContext'

interface LearningContentContextType {
  catalogModules: Module[]
  custom_modules_only: Module[]
  get_quiz: (moduleId: string) => Quiz | undefined
  find_module: (id: string | undefined) => Module | undefined
  loading: boolean
  refresh_catalog: () => Promise<void>
}

const LearningContentContext = createContext<LearningContentContextType | null>(null)

export function LearningContentProvider({ children }: { children: ReactNode }): JSX.Element {
  const { isAuthenticated } = useStudent()
  const [custom_rows, set_custom_rows] = useState<{ module: Module; quiz: Quiz }[]>([])
  const [loading, set_loading] = useState(false)

  const fetch_catalog = useCallback(async () => {
    const token = localStorage.getItem('dsce_token')
    if (!token) {
      set_custom_rows([])
      return
    }
    set_loading(true)
    try {
      const res = await fetch('/api/content/modules', {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) {
        set_custom_rows([])
        return
      }
      const data: { module: Module; quiz: Quiz }[] = await res.json()
      set_custom_rows(
        data.map(d => ({
          module: { ...d.module, isCustom: true },
          quiz: d.quiz,
        }))
      )
    } catch {
      set_custom_rows([])
    } finally {
      set_loading(false)
    }
  }, [])

  useEffect(() => {
    if (!isAuthenticated) {
      set_custom_rows([])
      return
    }
    void fetch_catalog()
  }, [isAuthenticated, fetch_catalog])

  const custom_modules_only = useMemo(
    () => custom_rows.map(r => r.module),
    [custom_rows]
  )

  const quiz_map = useMemo(() => {
    const m: Record<string, Quiz> = {}
    custom_rows.forEach(({ module, quiz }) => {
      m[module.id] = quiz
    })
    return m
  }, [custom_rows])

  const get_quiz = useCallback(
    (moduleId: string) => quiz_map[moduleId] ?? builtin_quizzes[moduleId],
    [quiz_map]
  )

  /** Geen dubbele kaarten: als de server modules levert (admin), alleen die; anders ingebouwde set. */
  const catalogModules = useMemo(
    () => (custom_modules_only.length > 0 ? custom_modules_only : builtin_modules),
    [custom_modules_only]
  )

  const find_module = useCallback(
    (id: string | undefined) => {
      if (!id) return undefined
      return catalogModules.find(m => m.id === id) ?? builtin_modules.find(m => m.id === id)
    },
    [catalogModules]
  )

  return (
    <LearningContentContext.Provider
      value={{
        catalogModules,
        custom_modules_only,
        get_quiz,
        find_module,
        loading,
        refresh_catalog: fetch_catalog,
      }}
    >
      {children}
    </LearningContentContext.Provider>
  )
}

export function useLearningContent(): LearningContentContextType {
  const ctx = useContext(LearningContentContext)
  if (!ctx) throw new Error('useLearningContent must be used within LearningContentProvider')
  return ctx
}
