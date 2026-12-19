import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ChevronLeft, Eye, EyeOff, Loader2 } from 'lucide-react'
import Navbar from '../components/Navbar'
import XpClaimButton from '../components/XpClaimButton'
import { useStudent } from '../context/StudentContext'

type Participant = {
  user_id: number
  name: string
  correct_count: number
  is_you: boolean
  answered_current: boolean
  timed_out_current: boolean
}

type PublicMcq = {
  id: string
  type: 'mcq'
  question: string
  options: string[]
}

type PublicOpen = {
  id: string
  type: 'open'
  question: string
}

type BattleState = {
  session_id: number
  status: string
  ended_reason: string | null
  battle_mode?: '1v1' | 'team'
  battle_xp_pending?: number
  my_podium_rank?: number | null
  current_index: number
  n_questions: number
  question: PublicMcq | PublicOpen | null
  current_round_deadline: string
  hard_end_at: string
  soft_end_at: string | null
  per_question_seconds: number
  my_correct_count: number
  my_answered_current: boolean
  participants: Participant[]
}

const LS_HIDE_SIDEBAR = 'dsce_battle_hide_sidebar'

export default function BattlePlay (): JSX.Element {
  const { refresh_profile } = useStudent()
  const session_id_raw = useParams()['sessionId'] ?? ''
  const session_id = Number(session_id_raw)
  const invalid_id = !Number.isFinite(session_id) || session_id <= 0

  const [state, set_state] = useState<BattleState | null>(null)
  const [err, set_err] = useState<string | null>(null)
  const [loading, set_loading] = useState(true)
  const [mcq_pick, set_mcq_pick] = useState<number | null>(null)
  const [open_text, set_open_text] = useState('')
  const [submitting, set_submitting] = useState(false)
  const [feedback, set_feedback] = useState<{ ok: boolean } | null>(null)
  const [now_ts, set_now_ts] = useState(() => Date.now())
  const [hide_sidebar, set_hide_sidebar] = useState(() => {
    try {
      return localStorage.getItem(LS_HIDE_SIDEBAR) === 'true'
    } catch {
      return false
    }
  })

  const token_header = (): HeadersInit => {
    const t = localStorage.getItem('dsce_token')
    return t ? { Authorization: `Bearer ${t}` } : {}
  }

  const persist_sidebar = (hidden: boolean): void => {
    set_hide_sidebar(hidden)
    try {
      localStorage.setItem(LS_HIDE_SIDEBAR, hidden ? 'true' : 'false')
    } catch {
      /* ignore */
    }
  }

  const load = useCallback(async () => {
    if (invalid_id) return
    try {
      const res = await fetch(`/api/battle/sessions/${session_id}/state`, {
        headers: token_header(),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'Laden mislukt')
      }
      set_state(data as BattleState)
      set_err(null)
      if ((data as BattleState).my_answered_current) {
        set_feedback(null)
      }
    } catch (e) {
      set_err(e instanceof Error ? e.message : 'Laden mislukt')
      set_state(null)
    } finally {
      set_loading(false)
    }
  }, [session_id, invalid_id])

  const claim_battle_xp = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch(`/api/battle/sessions/${session_id}/claim-xp`, {
        method: 'POST',
        headers: token_header(),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) return false
      await refresh_profile()
      void load()
      return true
    } catch {
      return false
    }
  }, [session_id, refresh_profile, load])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (invalid_id) return
    const t = window.setInterval(() => set_now_ts(Date.now()), 1000)
    const t2 = window.setInterval(() => void load(), 2500)
    return () => {
      window.clearInterval(t)
      window.clearInterval(t2)
    }
  }, [invalid_id, load])

  useEffect(() => {
    if (!state?.question) return
    set_mcq_pick(null)
    set_open_text('')
    set_feedback(null)
  }, [state?.session_id, state?.current_index, state?.question?.id])

  const round_ms_left = useMemo(() => {
    if (!state || state.status !== 'active' || !state.current_round_deadline) return 0
    return Math.max(0, new Date(state.current_round_deadline).getTime() - now_ts)
  }, [state, now_ts])

  const battle_ms_left = useMemo(() => {
    if (!state || state.status !== 'active') return null
    const soft = state.soft_end_at ? new Date(state.soft_end_at).getTime() : null
    const hard = new Date(state.hard_end_at).getTime()
    const end = soft != null ? Math.min(soft, hard) : hard
    return Math.max(0, end - now_ts)
  }, [state, now_ts])

  function fmt_mm_ss (ms: number): string {
    const s = Math.floor(ms / 1000)
    const m = Math.floor(s / 60)
    const r = s % 60
    return `${m}:${r.toString().padStart(2, '0')}`
  }

  async function submit_answer (): Promise<void> {
    if (!state || state.status !== 'active' || !state.question || state.my_answered_current) return
    const q = state.question
    let answer: string | number
    if (q.type === 'mcq') {
      if (mcq_pick == null) {
        set_err('Kies een antwoord.')
        return
      }
      answer = mcq_pick
    } else {
      if (!open_text.trim()) {
        set_err('Vul een antwoord in.')
        return
      }
      answer = open_text.trim()
    }

    set_submitting(true)
    set_err(null)
    try {
      const res = await fetch(`/api/battle/sessions/${session_id}/answer`, {
        method: 'POST',
        headers: { ...token_header(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ answer }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'Versturen mislukt')
      }
      set_feedback({ ok: !!data.correct })
      void load()
    } catch (e) {
      set_err(e instanceof Error ? e.message : 'Mislukt')
    } finally {
      set_submitting(false)
    }
  }

  if (invalid_id) {
    return <Navigate to="/battle/uitnodigingen" replace />
  }

  const ended_nl = (reason: string | null): string => {
    if (reason === 'questions_done') return 'Alle vragen zijn afgerond.'
    if (reason === 'hard_2h') return 'Maximumduur (2 uur) bereikt.'
    if (reason === 'time_limit') return 'Ingestelde tijd is verstreken.'
    return 'Battle beëindigd.'
  }

  const idx1 = (state?.current_index ?? 0) + 1
  const total_q = state?.n_questions ?? 0

  return (
    <div className="min-h-screen flex flex-col bg-navy-950">
      <Navbar />
      <div className="flex-1 flex flex-col pt-20 pb-6 px-3 md:px-4 max-w-[1600px] mx-auto w-full min-h-0">
        <div className="flex flex-wrap items-center justify-center gap-4 md:gap-8 mb-4 shrink-0 border-b border-navy-800/80 pb-3 relative">
          <Link
            to="/battle/uitnodigingen"
            className="md:absolute md:left-0 md:top-1/2 md:-translate-y-1/2 inline-flex items-center gap-1 text-xs text-navy-400 hover:text-gold mr-auto md:mr-0"
          >
            <ChevronLeft size={14} aria-hidden /> Uitnodigingen
          </Link>
          <div className="text-center">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-navy-500">Battle</div>
            <div className="text-lg md:text-xl font-bold text-navy-50 tabular-nums">{fmt_mm_ss(round_ms_left)}</div>
            <div className="text-[11px] text-navy-400">tijd voor deze vraag (max {state?.per_question_seconds ?? 120}s)</div>
          </div>
          <div className="text-center">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-navy-500">Score</div>
            <div className="text-lg md:text-xl font-bold text-gold tabular-nums">
              {state?.my_correct_count ?? 0} / {total_q} goed
            </div>
            <div className="text-[11px] text-navy-400">
              vraag {Math.min(idx1, total_q)} van {total_q}
            </div>
          </div>
          {battle_ms_left != null ? (
            <div className="text-center hidden sm:block">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-navy-500">Totaal resterend</div>
              <div className="text-sm font-semibold text-navy-200 tabular-nums">{fmt_mm_ss(battle_ms_left)}</div>
              <div className="text-[10px] text-navy-500">max 2 uur vanaf start</div>
            </div>
          ) : null}
        </div>

        {state?.status === 'active' ? (
          <p className="text-[11px] text-navy-500 text-center mb-3 shrink-0">
            1v1: winnaar 100 XP. Team: podium 100 / 50 / 25 XP (gelijke score = zelfde plek).
          </p>
        ) : null}

        {loading && !state ? (
          <div className="flex flex-1 items-center justify-center gap-2 text-navy-400">
            <Loader2 size={22} className="animate-spin text-gold" aria-hidden /> Laden…
          </div>
        ) : err && !state ? (
          <p className="text-red-400 text-center">{err}</p>
        ) : (
          <div className={`flex-1 flex flex-col md:flex-row gap-3 min-h-0`}>
            <div className={`flex-1 min-w-0 flex flex-col min-h-0 ${hide_sidebar ? '' : 'md:flex-[4]'}`}>
              {state?.status === 'ended' ? (
                <div className="rounded-2xl border border-navy-700 bg-navy-900/60 p-8 text-center relative">
                  <h2 className="text-xl font-bold text-navy-50 mb-2">Battle afgelopen</h2>
                  <p className="text-navy-300 text-sm mb-4">{ended_nl(state.ended_reason)}</p>
                  {state.my_podium_rank != null ? (
                    <p className="text-sm text-navy-400 mb-2">
                      Jouw plek:{' '}
                      <span className="font-semibold text-gold tabular-nums">{state.my_podium_rank}e</span>
                    </p>
                  ) : null}
                  <p className="text-gold text-2xl font-bold tabular-nums mb-6">
                    Jouw score: {state.my_correct_count} / {total_q}
                  </p>
                  {(state.battle_xp_pending ?? 0) > 0 ? (
                    <div className="flex justify-center mb-6">
                      <XpClaimButton pendingXp={state.battle_xp_pending ?? 0} onClaim={claim_battle_xp} />
                    </div>
                  ) : null}
                  <Link
                    to="/battle/uitnodigingen"
                    className="inline-flex text-sm font-semibold text-gold hover:underline"
                  >
                    Terug naar uitnodigingen
                  </Link>
                </div>
              ) : state?.question?.type === 'mcq' ? (
                <div className="rounded-2xl border border-navy-700 bg-navy-900/50 p-5 md:p-8 flex-1 overflow-y-auto">
                  <h2 className="text-lg md:text-xl font-semibold text-navy-50 mb-6 leading-snug">
                    {state.question.question}
                  </h2>
                  <ul className="space-y-2 max-w-2xl">
                    {state.question.options.map((opt, i) => (
                      <li key={i}>
                        <button
                          type="button"
                          disabled={state.my_answered_current || submitting}
                          onClick={() => set_mcq_pick(i)}
                          className={`w-full text-left rounded-xl border px-4 py-3 text-sm transition-colors ${
                            mcq_pick === i
                              ? 'border-gold/60 bg-gold/10 text-navy-50'
                              : 'border-navy-600 bg-navy-800/40 text-navy-100 hover:border-navy-500'
                          } ${state.my_answered_current ? 'opacity-50' : ''}`}
                        >
                          <span className="font-mono text-gold mr-2">{i + 1}.</span>
                          {opt}
                        </button>
                      </li>
                    ))}
                  </ul>
                  {state.my_answered_current ? (
                    <p className="mt-6 text-sm text-emerald-200/90">Antwoord geregistreerd — wacht op anderen of volgende vraag.</p>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting || mcq_pick == null}
                      onClick={() => void submit_answer()}
                      className="mt-6 btn-primary disabled:opacity-40"
                    >
                      {submitting ? <Loader2 size={16} className="animate-spin inline" /> : null} Verstuur antwoord
                    </button>
                  )}
                  {feedback && state.my_answered_current ? (
                    <p className={`mt-3 text-sm ${feedback.ok ? 'text-emerald-300' : 'text-red-300/90'}`}>
                      {feedback.ok ? 'Goed geantwoord.' : 'Fout of geen punt.'}
                    </p>
                  ) : null}
                  {err ? <p className="mt-2 text-sm text-red-400">{err}</p> : null}
                </div>
              ) : state?.question?.type === 'open' ? (
                <div className="rounded-2xl border border-navy-700 bg-navy-900/50 p-5 md:p-8 flex-1 overflow-y-auto">
                  <h2 className="text-lg md:text-xl font-semibold text-navy-50 mb-6 leading-snug">
                    {state.question.question}
                  </h2>
                  <textarea
                    value={open_text}
                    onChange={e => set_open_text(e.target.value)}
                    disabled={state.my_answered_current || submitting}
                    className="w-full max-w-2xl min-h-[8rem] rounded-xl border border-navy-600 bg-navy-950/60 px-3 py-2 text-sm text-navy-100 focus:border-gold focus:outline-none focus:ring-1 focus:ring-gold/30 disabled:opacity-50"
                    placeholder="Jouw antwoord…"
                  />
                  {state.my_answered_current ? (
                    <p className="mt-6 text-sm text-emerald-200/90">Antwoord geregistreerd — wacht op anderen of volgende vraag.</p>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void submit_answer()}
                      className="mt-6 btn-primary disabled:opacity-40"
                    >
                      {submitting ? <Loader2 size={16} className="animate-spin inline" /> : null} Verstuur antwoord
                    </button>
                  )}
                  {err ? <p className="mt-2 text-sm text-red-400">{err}</p> : null}
                </div>
              ) : (
                <div className="rounded-2xl border border-navy-700 bg-navy-900/40 p-8 text-navy-400 text-center">
                  Even geduld — volgende vraag laden…
                </div>
              )}
            </div>

            {!hide_sidebar ? (
              <aside className="hidden md:flex md:flex-col md:flex-1 md:min-w-[10rem] md:max-w-[220px] shrink-0 border border-navy-700 rounded-2xl bg-navy-900/40 p-3 overflow-hidden">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-navy-500">Spelers</span>
                  <button
                    type="button"
                    onClick={() => persist_sidebar(true)}
                    className="p-1 rounded text-navy-500 hover:text-navy-200 hover:bg-navy-800"
                    title="Zijbalk verbergen"
                  >
                    <EyeOff size={16} aria-hidden />
                  </button>
                </div>
                <ul className="space-y-2 overflow-y-auto flex-1 pr-1 text-xs">
                  {(state?.participants ?? []).map(p => (
                    <li
                      key={p.user_id}
                      className={`rounded-lg border px-2 py-2 ${
                        p.is_you ? 'border-gold/40 bg-gold/5' : 'border-navy-600 bg-navy-800/30'
                      }`}
                    >
                      <div className="font-medium text-navy-100 truncate">
                        {p.name}
                        {p.is_you ? ' (jij)' : ''}
                      </div>
                      <div className="text-navy-400 tabular-nums">{p.correct_count} goed</div>
                      <div className="text-[10px] text-navy-500">
                        {state?.status === 'active' && p.answered_current
                          ? p.timed_out_current
                            ? 'timeout'
                            : 'beantwoord'
                          : state?.status === 'active'
                            ? 'bezig…'
                            : '—'}
                      </div>
                    </li>
                  ))}
                </ul>
              </aside>
            ) : (
              <button
                type="button"
                onClick={() => persist_sidebar(false)}
                className="hidden md:flex flex-col items-center justify-start shrink-0 pt-2 px-1 text-navy-500 hover:text-gold"
                title="Spelers tonen"
              >
                <Eye size={20} aria-hidden />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
