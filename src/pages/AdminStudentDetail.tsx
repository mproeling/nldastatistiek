import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  BookOpen,
  History,
  ClipboardList,
  MessageSquare,
} from 'lucide-react'
import Navbar from '../components/Navbar'
import LearningHistoryClaimedBadge from '../components/LearningHistoryClaimedBadge'
import LearningHistoryXpBadge from '../components/LearningHistoryXpBadge'
import { format_learning_entry } from '../utils/learningHistoryFormat'
import {
  learning_history_entry_claimed_at,
  learning_history_entry_is_claimed,
  xp_for_learning_history_entry,
  xp_pending_for_learning_history_entry,
} from '../utils/learningHistoryXp'
import { modules } from '../data/modules'

const STYLE_LABEL: Record<string, string> = {
  visual: 'Visueel',
  reading: 'Lezen / schrijven',
  auditory: 'Auditief',
  kinesthetic: 'Kinesthetisch',
}

type UserPayload = {
  id: number
  email: string
  name: string
  learning_style: string
  explanation_mode: string
  study_time_per_day: number
  difficult_topics: string[]
  learning_history: unknown
  onboarded: boolean
  created_at: string
}

type ProgressRow = { module_key: string; score: number; completed: boolean; module_title?: string; updated_at?: string }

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

type AtonChatRow = {
  session_id: string
  tab_label: string | null
  role: 'user' | 'assistant'
  content: string
  created_at: string
}

function group_aton_sessions(rows: AtonChatRow[]): Array<{
  session_id: string
  tab_label: string | null
  messages: AtonChatRow[]
}> {
  const sessions: Array<{ session_id: string; tab_label: string | null; messages: AtonChatRow[] }> = []
  const idx = new Map<string, number>()
  for (const r of rows) {
    const existing = idx.get(r.session_id)
    if (existing === undefined) {
      idx.set(r.session_id, sessions.length)
      sessions.push({
        session_id: r.session_id,
        tab_label: r.tab_label,
        messages: [r],
      })
    } else {
      const s = sessions[existing]
      if (!s.tab_label && r.tab_label) s.tab_label = r.tab_label
      s.messages.push(r)
    }
  }
  return sessions
}

type ApiDetail = {
  user: UserPayload
  progress_builtin: ProgressRow[]
  progress_custom: ProgressRow[]
  quiz_attempts: QuizAttempt[]
  aton_chat_messages?: AtonChatRow[]
}

function module_label (key: string, customTitle?: string): string {
  if (customTitle) return customTitle
  if (/^\d+$/.test(key)) {
    const m = modules.find((mod) => mod.id === key)
    if (m) return m.title
  }
  return key
}

/** Oude voortgang gebruikt 1..4, oefentoetsen vaak de gemigreerde module-UUID: link naar dezelfde module als de catalogusrijen. */
function admin_module_inspect_href (user: UserPayload, p: ProgressRow, progressCustom: ProgressRow[]): string {
  if (!/^\d+$/.test(p.module_key)) {
    return `/admin/students/${user.id}/modules/${encodeURIComponent(p.module_key)}`
  }
  const want = module_label(p.module_key)
  const same = progressCustom.find((c) => (c.module_title || '').trim() === want)
  if (same) {
    return `/admin/students/${user.id}/modules/${encodeURIComponent(same.module_key)}`
  }
  return `/admin/students/${user.id}/modules/${encodeURIComponent(p.module_key)}`
}

export default function AdminStudentDetail(): JSX.Element {
  const { id: param } = useParams()
  const [data, setData] = useState<ApiDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [openAttempt, setOpenAttempt] = useState<number | null>(null)
  const [openChatSession, setOpenChatSession] = useState<string | null>(null)

  useEffect(() => {
    if (!param) return
    const token = localStorage.getItem('dsce_token')
    if (!token) {
      setError('Niet ingelogd')
      return
    }
    void (async () => {
      const res = await fetch(`/api/admin/students/${encodeURIComponent(param)}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) {
        setError((await res.json().catch(() => ({}))).error || 'Laden mislukt')
        return
      }
      setData(await res.json())
    })()
  }, [param])

  if (error) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="max-w-3xl mx-auto px-4 pt-24">
          <p className="text-red-300 text-sm mb-4">{error}</p>
          <Link to="/admin/students" className="text-gold text-sm hover:underline">← Terug</Link>
        </div>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="max-w-3xl mx-auto px-4 pt-24 flex items-center gap-2 text-navy-400 text-sm">
          <Loader2 size={18} className="animate-spin" /> Bezig met laden…
        </div>
      </div>
    )
  }

  const { user, progress_builtin, progress_custom, quiz_attempts } = data
  const history = Array.isArray(user.learning_history) ? user.learning_history : []
  const chat_rows = Array.isArray(data.aton_chat_messages) ? data.aton_chat_messages : []
  const chat_sessions = group_aton_sessions(chat_rows)

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-3xl mx-auto px-4 pt-24 pb-16">
        <Link
          to="/admin/students"
          className="inline-flex items-center gap-1 text-sm text-navy-400 hover:text-navy-200 mb-6"
        >
          <ChevronLeft size={16} /> Alle studenten
        </Link>

        <h1 className="text-2xl font-bold text-navy-50 mb-1">{user.name}</h1>
        <p className="text-sm text-navy-500 mb-8">{user.email}</p>

        <section className="card mb-6">
          <div className="flex items-center gap-2 text-gold text-sm font-semibold mb-3">
            <BookOpen size={16} />
            Leerinstellingen
          </div>
          <dl className="grid gap-2 text-sm text-navy-200">
            <div className="flex justify-between gap-4">
              <dt className="text-navy-500">Leerstijl</dt>
              <dd>{STYLE_LABEL[user.learning_style] || user.learning_style}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-navy-500">Uitleg</dt>
              <dd>{user.explanation_mode === 'direct' ? 'Direct antwoord' : 'Hints'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-navy-500">Tijd / dag (min)</dt>
              <dd>{user.study_time_per_day}</dd>
            </div>
            <div>
              <dt className="text-navy-500 mb-1">Moeilijke onderwerpen</dt>
              <dd className="text-navy-200">
                {user.difficult_topics && user.difficult_topics.length > 0
                  ? user.difficult_topics.join(', ')
                  : '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-navy-500">Onboarding</dt>
              <dd>{user.onboarded ? 'Afgerond' : 'Niet afgerond'}</dd>
            </div>
          </dl>
        </section>

        <section className="card mb-6">
          <div className="flex items-center gap-2 text-gold text-sm font-semibold mb-3">
            <History size={16} />
            Leergeschiedenis
          </div>
          {history.length === 0 ? (
            <p className="text-sm text-navy-500">Nog geen leerpunten (o.a. via Aton / n8n).</p>
          ) : (
            <ul className="space-y-3">
              {history.map((entry, i) => {
                const pending = xp_pending_for_learning_history_entry(entry)
                const display_xp = xp_for_learning_history_entry(entry)
                const claimed = learning_history_entry_is_claimed(entry)
                const claimed_at = learning_history_entry_claimed_at(entry)
                let right: JSX.Element | null = null
                if (claimed) {
                  right = (
                    <LearningHistoryClaimedBadge
                      claimedAt={claimed_at}
                      className="self-end sm:self-start shrink-0"
                    />
                  )
                } else if (display_xp > 0) {
                  right = (
                    <LearningHistoryXpBadge
                      xp={display_xp}
                      title={
                        pending > 0 ? 'Nog te claimen door de student' : 'Ervaringspunten voor dit leerpunt'
                      }
                      className="self-end sm:self-start shrink-0"
                    />
                  )
                }
                return (
                  <li
                    key={i}
                    className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3 text-sm text-navy-200 border border-navy-700/50 rounded-lg p-3 bg-navy-900/30"
                  >
                    <span className="min-w-0 flex-1 whitespace-pre-wrap leading-relaxed">
                      {format_learning_entry(entry)}
                    </span>
                    {right}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="card mb-6">
          <div className="flex items-center gap-2 text-gold text-sm font-semibold mb-3">
            <MessageSquare size={16} />
            Aton-chat (opgeslagen op server)
          </div>
          <p className="text-xs text-navy-500 mb-3">
            Alleen berichten na deze update worden bewaard; eerdere chats stonden alleen lokaal in de browser van de student.
          </p>
          {chat_sessions.length === 0 ? (
            <p className="text-sm text-navy-500">Nog geen opgeslagen chatberichten.</p>
          ) : (
            <ul className="space-y-2">
              {chat_sessions.map((sess) => {
                const expanded = openChatSession === sess.session_id
                const last_at =
                  sess.messages.length > 0
                    ? sess.messages[sess.messages.length - 1].created_at
                    : ''
                return (
                  <li key={sess.session_id} className="border border-navy-700 rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenChatSession(expanded ? null : sess.session_id)}
                      className="w-full flex items-center justify-between gap-3 p-3 text-left hover:bg-navy-800/50"
                    >
                      <div>
                        <div className="text-sm font-medium text-navy-100">
                          {sess.tab_label || 'Chat'} · {sess.messages.length} berichten
                        </div>
                        <div className="text-xs text-navy-500 font-mono truncate max-w-[280px]">
                          {sess.session_id}
                        </div>
                        {last_at && (
                          <div className="text-xs text-navy-500">
                            Laatste activiteit: {new Date(last_at).toLocaleString('nl-NL')}
                          </div>
                        )}
                      </div>
                      <ChevronRight
                        size={16}
                        className={`shrink-0 text-navy-400 transition-transform ${expanded ? 'rotate-90' : ''}`}
                      />
                    </button>
                    {expanded && (
                      <div className="border-t border-navy-800 p-3 space-y-3 bg-navy-950/40 max-h-[420px] overflow-y-auto">
                        {sess.messages.map((m, j) => (
                          <div
                            key={`${sess.session_id}-${j}-${m.created_at}`}
                            className={`text-sm rounded-lg p-3 border whitespace-pre-wrap ${
                              m.role === 'user'
                                ? 'border-navy-600 bg-navy-900/40 text-navy-100 ml-4'
                                : 'border-gold/25 bg-gold/5 text-navy-100 mr-4'
                            }`}
                          >
                            <div className="text-[10px] uppercase tracking-wide text-navy-500 mb-1">
                              {m.role === 'user' ? 'Student' : 'Aton'} ·{' '}
                              {new Date(m.created_at).toLocaleString('nl-NL')}
                            </div>
                            {m.content}
                          </div>
                        ))}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="card mb-6">
          <div className="text-gold text-sm font-semibold mb-3">Modulevoortgang</div>
          {progress_builtin.length === 0 && progress_custom.length === 0 ? (
            <p className="text-sm text-navy-500">Nog geen voortgang geregistreerd.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {progress_builtin.map((p) => (
                <li key={p.module_key}>
                  <Link
                    to={admin_module_inspect_href(user, p, data.progress_custom)}
                    className="flex items-center justify-between gap-4 rounded-lg border border-navy-800 p-3 hover:border-gold/30 hover:bg-navy-900/40 transition-colors"
                  >
                    <span className="text-navy-200">{module_label(p.module_key)}</span>
                    <span className="flex items-center gap-3 text-navy-400">
                      <span>{p.score}% {p.completed ? '✓ voltooid' : ''}</span>
                      <ChevronRight size={16} className="shrink-0" />
                    </span>
                  </Link>
                </li>
              ))}
              {progress_custom.map((p) => (
                <li key={p.module_key}>
                  <Link
                    to={`/admin/students/${user.id}/modules/${encodeURIComponent(p.module_key)}`}
                    className="flex items-center justify-between gap-4 rounded-lg border border-navy-800 p-3 hover:border-gold/30 hover:bg-navy-900/40 transition-colors"
                  >
                    <span className="text-navy-200">{module_label(p.module_key, p.module_title)}</span>
                    <span className="flex items-center gap-3 text-navy-400">
                      <span>{p.score}% {p.completed ? '✓ voltooid' : ''}</span>
                      <ChevronRight size={16} className="shrink-0" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="flex items-center gap-2 text-gold text-sm font-semibold mb-3">
            <ClipboardList size={16} />
            Oefentoetsen (pogingen)
          </div>
          {quiz_attempts.length === 0 ? (
            <p className="text-sm text-navy-500">Nog geen opgeslagen pogingen (na afronden van een toets).</p>
          ) : (
            <ul className="space-y-2">
              {quiz_attempts.map((a) => {
                const expanded = openAttempt === a.id
                const details = Array.isArray(a.detail) ? a.detail : []
                return (
                  <li key={a.id} className="border border-navy-700 rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenAttempt(expanded ? null : a.id)}
                      className="w-full flex items-center justify-between gap-3 p-3 text-left hover:bg-navy-800/50"
                    >
                      <div>
                        <div className="text-sm font-medium text-navy-100">{a.quiz_title || 'Oefentoets'}</div>
                        <div className="text-xs text-navy-500">
                          {module_label(a.module_id)} — {new Date(a.created_at).toLocaleString('nl-NL')}
                        </div>
                      </div>
                      <div
                        className={`text-lg font-bold shrink-0 ${
                          a.score >= 60 ? 'text-gold' : 'text-red-400'
                        }`}
                      >
                        {a.score}%
                      </div>
                    </button>
                    {expanded && details.length > 0 && (
                      <div className="border-t border-navy-800 p-3 space-y-2 bg-navy-950/40">
                        {details.map((d, j) => (
                          <div
                            key={j}
                            className={`text-xs rounded-lg p-2 border ${
                              d.is_correct
                                ? 'border-emerald-500/20 bg-emerald-500/5'
                                : 'border-red-400/20 bg-red-400/5'
                            }`}
                          >
                            <div className="font-medium text-navy-100 mb-1">
                              {d.type === 'mcq' ? 'Meerkeuze' : 'Open'} —{' '}
                              {String(d.question || '').slice(0, 120)}
                              {String(d.question || '').length > 120 ? '…' : ''}
                            </div>
                            {d.type === 'mcq' && d.options && typeof d.correct_index === 'number' && (
                              <div className="text-navy-500 mb-0.5">
                                Juiste optie: {d.options[d.correct_index] ?? d.correct_index}
                              </div>
                            )}
                            {d.type !== 'mcq' && d.model_answer && (
                              <div className="text-navy-500 mb-0.5">Model: {d.model_answer}</div>
                            )}
                            <div className="text-navy-300">Antwoord leerling: {d.user_answer || '—'}</div>
                            <div className={d.is_correct ? 'text-emerald-400' : 'text-red-300'}>
                              {d.is_correct ? 'Goed' : 'Fout of onvolledig'}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
