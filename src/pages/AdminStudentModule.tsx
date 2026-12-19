import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CheckCircle,
  XCircle,
} from 'lucide-react'
import Navbar from '../components/Navbar'
import { useLearningContent } from '../context/LearningContentContext'
import { modules } from '../data/modules'
import { quizzes } from '../data/quizData'
import type { Module, Quiz } from '../types'

type UserPayload = {
  id: number
  email: string
  name: string
}

type ProgressRow = {
  module_key: string
  score: number
  completed: boolean
  module_title?: string
}

type QuizDetailRow = {
  question_id?: string
  question?: string
  type?: string
  user_answer?: string
  is_correct?: boolean
  model_answer?: string
  correct_index?: number
  options?: string[]
}

type QuizAttempt = {
  id: number
  module_id: string
  quiz_title: string
  score: number
  detail: QuizDetailRow[]
  created_at: string
}

type ApiDetail = {
  user: UserPayload
  progress_builtin: ProgressRow[]
  progress_custom: ProgressRow[]
  quiz_attempts: QuizAttempt[]
}

function module_label (key: string, customTitle?: string): string {
  if (customTitle) return customTitle
  const builtin = modules.find((m) => m.id === key)
  if (builtin) return builtin.title
  return key
}

function display_answer (d: QuizDetailRow): string {
  if (d.type === 'mcq' && d.options && d.user_answer != null) {
    const idx = Number(d.user_answer)
    if (Number.isInteger(idx) && idx >= 0 && idx < d.options.length) return d.options[idx]
  }
  return d.user_answer?.trim() || '—'
}

function display_correct_answer (d: QuizDetailRow): string {
  if (d.type === 'mcq' && d.options && typeof d.correct_index === 'number') {
    return d.options[d.correct_index] ?? String(d.correct_index)
  }
  return d.model_answer?.trim() || '—'
}

export default function AdminStudentModule(): JSX.Element {
  const { studentId, moduleId } = useParams<{ studentId: string; moduleId: string }>()
  const { find_module, get_quiz, loading } = useLearningContent()
  const [data, setData] = useState<ApiDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selectedAttemptId, setSelectedAttemptId] = useState<number | null>(null)
  const [answer_step, set_answer_step] = useState(0)

  useEffect(() => {
    if (!studentId) return
    const token = localStorage.getItem('dsce_token')
    if (!token) {
      setError('Niet ingelogd')
      return
    }
    void (async () => {
      const res = await fetch(`/api/admin/students/${encodeURIComponent(studentId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) {
        setError((await res.json().catch(() => ({}))).error || 'Laden mislukt')
        return
      }
      setData(await res.json())
    })()
  }, [studentId])

  const builtin_module = moduleId ? modules.find((m) => m.id === moduleId) : undefined
  const custom_module = moduleId ? find_module(moduleId) : undefined
  const progress_rows = useMemo(
    () => data ? [...data.progress_builtin, ...data.progress_custom] : [],
    [data]
  )
  const progress_row = useMemo(
    () => progress_rows.find((row) => row.module_key === moduleId),
    [progress_rows, moduleId]
  )
  const module_data: Module | undefined = useMemo(() => {
    if (builtin_module) return builtin_module
    if (custom_module) return custom_module
    if (!moduleId) return undefined
    return {
      id: moduleId,
      title: module_label(moduleId, progress_row?.module_title),
      description: 'Module-inhoud is niet beschikbaar, maar opgeslagen resultaten zijn nog wel zichtbaar.',
      difficulty: 'beginner',
      topics: [],
      estimatedTime: 0,
      progress: 0,
    }
  }, [builtin_module, custom_module, moduleId, progress_row?.module_title])
  const quiz_data: Quiz | undefined = useMemo(() => {
    if (!moduleId) return undefined
    return quizzes[moduleId] || get_quiz(moduleId)
  }, [get_quiz, moduleId])
  const module_attempts = useMemo(() => {
    if (!data?.quiz_attempts?.length || !moduleId) return []
    const all = data.quiz_attempts
    const by_id = new Map<number, QuizAttempt>()
    const add = (a: QuizAttempt) => {
      by_id.set(a.id, a)
    }
    for (const a of all) {
      if (a.module_id === moduleId) add(a)
    }
    if (by_id.size > 0) {
      return Array.from(by_id.values()).sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
    }
    const titles = new Set<string>()
    if (quiz_data?.title) titles.add(quiz_data.title)
    if (progress_row?.module_title?.trim()) titles.add(progress_row.module_title.trim())
    if (/^\d+$/.test(moduleId)) {
      const m = modules.find((x) => x.id === moduleId)
      if (m?.title) titles.add(m.title)
    }
    for (const a of all) {
      if (titles.size && a.quiz_title && titles.has(a.quiz_title)) add(a)
    }
    return Array.from(by_id.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )
  }, [data, moduleId, quiz_data, progress_row?.module_title])
  const selected_attempt = useMemo(
    () => module_attempts.find((a) => a.id === selectedAttemptId) || module_attempts[0],
    [module_attempts, selectedAttemptId]
  )
  const score = progress_row?.score ?? selected_attempt?.score ?? 0

  useEffect(() => {
    setSelectedAttemptId(module_attempts[0]?.id ?? null)
  }, [module_attempts])

  useEffect(() => {
    set_answer_step(0)
  }, [selectedAttemptId])

  if (error) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="max-w-4xl mx-auto px-4 pt-24">
          <p className="text-sm text-red-300 mb-4">{error}</p>
          <Link to={studentId ? `/admin/students/${studentId}` : '/admin/students'} className="text-gold text-sm hover:underline">
            ← Terug
          </Link>
        </div>
      </div>
    )
  }

  if (!data || (!module_data && loading)) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="max-w-4xl mx-auto px-4 pt-24 text-sm text-navy-400">
          Bezig met laden…
        </div>
      </div>
    )
  }

  if (!data || !module_data || !moduleId) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="max-w-4xl mx-auto px-4 pt-24">
          <p className="text-sm text-red-300 mb-4">Module niet gevonden.</p>
          <Link to={studentId ? `/admin/students/${studentId}` : '/admin/students'} className="text-gold text-sm hover:underline">
            ← Terug
          </Link>
        </div>
      </div>
    )
  }

  const attempt_detail_full = selected_attempt?.detail || []
  const correct_count = attempt_detail_full.filter((d) => d.is_correct).length
  const total_questions_in_attempt =
    attempt_detail_full.length || quiz_data?.questions?.length || 0

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-4xl mx-auto px-4 pt-24 pb-12">
        <Link
          to={`/admin/students/${data.user.id}`}
          className="flex items-center gap-1 text-navy-400 hover:text-navy-200 mb-6"
        >
          <ChevronLeft size={16} /> Terug naar {data.user.name}
        </Link>

        <div className="card mb-6">
          <div className="flex items-start justify-between gap-6">
            <div>
              <div className="text-xs text-gold/90 font-semibold uppercase tracking-wide mb-2">
                Studentinzage
              </div>
              <h1 className="text-2xl font-bold text-navy-50 mb-1">{module_data.title}</h1>
              {module_data.subtitle?.trim() ? (
                <p className="text-sm text-gold/90 font-medium mb-2">{module_data.subtitle.trim()}</p>
              ) : null}
              <p className="text-navy-400">{module_data.description}</p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-xs text-navy-400">Voortgang van {data.user.name}</div>
              <div className="text-lg font-bold" style={{ color: module_data.accentColor || '#d4af37' }}>
                {score}%
              </div>
              <div className="text-xs text-navy-500 mt-1">
                {progress_row?.completed ? 'Voltooid' : 'Nog niet voltooid'}
              </div>
            </div>
          </div>
        </div>

        <div className="card mb-6">
          <div className="flex items-center gap-2 text-gold text-sm font-semibold mb-3">
            <ClipboardList size={16} />
            Resultaten student
          </div>

          {module_attempts.length === 0 ? (
            <p className="text-sm text-navy-500">Nog geen opgeslagen oefentoets voor deze module.</p>
          ) : (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-navy-700 bg-navy-900/40 p-4">
                  <div className="text-xs text-navy-500 mb-1">Laatste score</div>
                  <div className={`text-2xl font-bold ${score >= 60 ? 'text-gold' : 'text-red-400'}`}>
                    {selected_attempt?.score ?? 0}%
                  </div>
                </div>
                <div className="rounded-xl border border-navy-700 bg-navy-900/40 p-4">
                  <div className="text-xs text-navy-500 mb-1">Pogingen</div>
                  <div className="text-2xl font-bold text-navy-50">{module_attempts.length}</div>
                </div>
                <div className="rounded-xl border border-navy-700 bg-navy-900/40 p-4">
                  <div className="text-xs text-navy-500 mb-1">Goede vragen</div>
                  <div className="text-2xl font-bold text-navy-50">
                    {correct_count}/{total_questions_in_attempt}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {module_attempts.map((attempt, i) => (
                  <button
                    key={attempt.id}
                    type="button"
                    onClick={() => setSelectedAttemptId(attempt.id)}
                    className={`px-3 py-2 rounded-lg border text-sm transition-colors ${
                      selected_attempt?.id === attempt.id
                        ? 'bg-gold/20 text-gold border-gold/30'
                        : 'bg-navy-900/30 text-navy-300 border-navy-700 hover:border-navy-500'
                    }`}
                  >
                    Poging {module_attempts.length - i} · {attempt.score}%
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <div className="flex items-center gap-2 text-gold text-sm font-semibold mb-3">
            <ClipboardList size={16} />
            Ingevulde antwoorden
          </div>

          {!selected_attempt ? (
            <p className="text-sm text-navy-500">Er is nog geen oefentoetspoging opgeslagen voor deze module.</p>
          ) : (
            <div className="space-y-3">
              <div className="text-xs text-navy-500">
                {selected_attempt.quiz_title || module_data.title} · {new Date(selected_attempt.created_at).toLocaleString('nl-NL')}
              </div>

              {(() => {
                const details = selected_attempt.detail || []
                const n = details.length
                if (n === 0) {
                  return (
                    <p className="text-sm text-navy-500">Geen vraagdetails in deze poging.</p>
                  )
                }
                const idx = Math.min(Math.max(0, answer_step), n - 1)
                const detail = details[idx]
                const linked_question = quiz_data?.questions.find((q) => q.id === detail.question_id)
                const after_question_nav = () => {
                  setTimeout(() => {
                    requestAnimationFrame(() => {
                      const h = Math.max(
                        document.documentElement.scrollHeight,
                        document.body.scrollHeight
                      )
                      window.scrollTo({ top: h, left: 0, behavior: 'smooth' })
                    })
                  }, 0)
                }
                return (
                  <>
                    <div className="space-y-3">
                      <div className="text-sm font-medium text-navy-300 text-center">
                        Vraag {idx + 1} / {n}
                      </div>
                      <div className="flex gap-3 justify-between">
                        <button
                          type="button"
                          disabled={idx <= 0}
                          onClick={() => {
                            set_answer_step((s) => Math.max(0, s - 1))
                            after_question_nav()
                          }}
                          className="btn-secondary flex flex-1 items-center justify-center gap-2 disabled:opacity-30"
                        >
                          <ChevronLeft size={16} /> Vorige
                        </button>
                        <button
                          type="button"
                          disabled={idx >= n - 1}
                          onClick={() => {
                            set_answer_step((s) => Math.min(n - 1, s + 1))
                            after_question_nav()
                          }}
                          className="btn-secondary flex flex-1 items-center justify-center gap-2 disabled:opacity-30"
                        >
                          Volgende <ChevronRight size={16} />
                        </button>
                      </div>
                    </div>

                    <div
                      className={`rounded-xl border p-4 ${
                        detail.is_correct
                          ? 'border-emerald-400/30 bg-emerald-400/5'
                          : 'border-red-400/30 bg-red-400/5'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {detail.is_correct ? (
                          <CheckCircle size={18} className="text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle size={18} className="text-red-400 shrink-0 mt-0.5" />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-navy-100 mb-1">
                            Vraag {idx + 1}
                          </div>
                          <div className="text-sm text-navy-200 mb-3 whitespace-pre-wrap">
                            {detail.question || linked_question?.question || 'Vraagtekst ontbreekt'}
                          </div>
                          <div className="grid gap-3 md:grid-cols-2">
                            <div className="rounded-lg bg-navy-950/30 border border-navy-700 p-3">
                              <div className="text-xs text-navy-500 mb-1">Antwoord student</div>
                              <div className="text-sm text-navy-100 whitespace-pre-wrap">
                                {display_answer(detail)}
                              </div>
                            </div>
                            <div className="rounded-lg bg-navy-950/30 border border-navy-700 p-3">
                              <div className="text-xs text-navy-500 mb-1">Juiste antwoord</div>
                              <div className="text-sm text-navy-100 whitespace-pre-wrap">
                                {display_correct_answer(detail)}
                              </div>
                            </div>
                          </div>
                          {linked_question?.wrongExplanation && !detail.is_correct && (
                            <div className="mt-3 rounded-lg border border-red-400/20 bg-red-400/5 p-3">
                              <div className="text-xs text-red-300 mb-1">Waar het misgaat</div>
                              <div className="text-sm text-navy-200 whitespace-pre-wrap">
                                {linked_question.wrongExplanation}
                              </div>
                            </div>
                          )}
                          {linked_question?.explanation && detail.is_correct && (
                            <div className="mt-3 rounded-lg border border-emerald-400/20 bg-emerald-400/5 p-3">
                              <div className="text-xs text-emerald-300 mb-1">Toelichting</div>
                              <div className="text-sm text-navy-200 whitespace-pre-wrap">
                                {linked_question.explanation}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </>
                )
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
