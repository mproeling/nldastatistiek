import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, Loader2 } from 'lucide-react'
import Navbar from '../components/Navbar'

type Candidate = {
  id: number
  name: string
  level: number
}

type BattleMode = '1v1' | 'team'

type OutInviteRow = {
  id: number
  status: string
  battle_session_id?: number | null
}

export default function BattleSelect(): JSX.Element {
  const navigate = useNavigate()
  const raw = useParams()['battleMode'] ?? ''
  const mode = (raw === '1v1' || raw === 'team' ? raw : null) as BattleMode | null

  const [rows, set_rows] = useState<Candidate[] | null>(null)
  const [err, set_err] = useState<string | null>(null)
  const [loading, set_loading] = useState(true)
  const [pick_one, set_pick_one] = useState<number | null>(null)
  const [pick_team, set_pick_team] = useState<number[]>([])
  const [confirmed, set_confirmed] = useState(false)
  const [submitting, set_submitting] = useState(false)
  const [invite_err, set_invite_err] = useState<string | null>(null)
  const [invite_id, set_invite_id] = useState<number | null>(null)
  const [n_questions, set_n_questions] = useState(5)
  const [question_types, set_question_types] = useState<'mcq' | 'open' | 'mixed'>('mixed')
  const [topic, set_topic] = useState('Statistiek en kansrekening')
  const [battle_time_limit_minutes, set_battle_time_limit_minutes] = useState<number | ''>('')
  const [tracked_invite, set_tracked_invite] = useState<OutInviteRow | null>(null)
  const [invite_poll_err, set_invite_poll_err] = useState<string | null>(null)
  const [starting_battle, set_starting_battle] = useState(false)
  const [start_battle_err, set_start_battle_err] = useState<string | null>(null)

  const fetch_tracked_invite = useCallback(async (): Promise<void> => {
    if (invite_id == null) return
    const token = localStorage.getItem('dsce_token')
    if (!token) return
    try {
      const res = await fetch('/api/battle/invitations', {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'Status laden mislukt')
      }
      const outgoing: OutInviteRow[] = Array.isArray(data.outgoing) ? data.outgoing : []
      const mine = outgoing.find((o) => o.id === invite_id)
      set_tracked_invite(mine ?? null)
      set_invite_poll_err(null)
      if (mine?.battle_session_id) {
        navigate(`/battle/speel/${mine.battle_session_id}`, { replace: true })
      }
    } catch (e) {
      set_invite_poll_err(e instanceof Error ? e.message : 'Status laden mislukt')
    }
  }, [invite_id, navigate])

  useEffect(() => {
    if (!confirmed || invite_id == null) return
    let cancelled = false
    void fetch_tracked_invite()
    const t = window.setInterval(() => {
      if (!cancelled) void fetch_tracked_invite()
    }, 3500)
    return () => {
      cancelled = true
      window.clearInterval(t)
    }
  }, [confirmed, invite_id, fetch_tracked_invite])

  useEffect(() => {
    if (!mode) return
    const token = localStorage.getItem('dsce_token')
    let cancelled = false
    void (async () => {
      set_loading(true)
      set_err(null)
      try {
        const res = await fetch('/api/battle/candidates', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        const data = await res.json().catch(() => ([]))
        if (!res.ok) {
          throw new Error(typeof data.error === 'string' ? data.error : 'Laden mislukt')
        }
        if (!cancelled) set_rows(Array.isArray(data) ? data : [])
      } catch (e) {
        if (!cancelled) {
          set_err(e instanceof Error ? e.message : 'Laden mislukt')
          set_rows([])
        }
      } finally {
        if (!cancelled) set_loading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [mode])

  const selected_label = useMemo(() => {
    if (!rows) return ''
    if (mode === '1v1') {
      const s = rows.find(r => r.id === pick_one)
      return s ? s.name : ''
    }
    return pick_team.map(id => rows.find(r => r.id === id)?.name).filter(Boolean).join(', ')
  }, [rows, mode, pick_one, pick_team])

  if (!mode) {
    return <Navigate to="/dashboard" replace />
  }

  function toggle_team(id: number): void {
    set_pick_team(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id)
      if (prev.length >= 12) return prev
      return [...prev, id]
    })
  }

  function can_confirm(): boolean {
    if (!rows || rows.length === 0) return false
    if (mode === '1v1') return pick_one != null
    return pick_team.length >= 1
  }

  async function confirm_send(): Promise<void> {
    if (!can_confirm()) return
    const token = localStorage.getItem('dsce_token')
    if (!token) {
      set_invite_err('Niet ingelogd')
      return
    }

    const target_user_ids =
      mode === '1v1' ? [pick_one as number] : [...pick_team]

    set_submitting(true)
    set_invite_err(null)
    try {
      const res = await fetch('/api/battle/invitations', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          mode,
          target_user_ids,
          n_questions,
          question_types,
          topic: topic.trim() || 'Statistiek en kansrekening',
          battle_time_limit_minutes:
            battle_time_limit_minutes === '' ? undefined : Number(battle_time_limit_minutes),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'Versturen mislukt')
      }
      const id = data.invitation?.id
      set_invite_id(typeof id === 'number' ? id : null)
      set_confirmed(true)
    } catch (e) {
      set_invite_err(e instanceof Error ? e.message : 'Versturen mislukt')
    } finally {
      set_submitting(false)
    }
  }

  async function start_battle_here(): Promise<void> {
    if (invite_id == null) return
    const token = localStorage.getItem('dsce_token')
    if (!token) {
      set_start_battle_err('Niet ingelogd')
      return
    }
    set_starting_battle(true)
    set_start_battle_err(null)
    try {
      const res = await fetch('/api/battle/sessions/start', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ invitation_id: invite_id }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'Start mislukt')
      }
      const sid = data.session_id
      if (typeof sid === 'number') navigate(`/battle/speel/${sid}`)
    } catch (e) {
      set_start_battle_err(e instanceof Error ? e.message : 'Start mislukt')
    } finally {
      set_starting_battle(false)
    }
  }

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-lg mx-auto px-4 pt-24 pb-16">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1 text-xs text-navy-400 hover:text-gold mb-6"
        >
          <ChevronLeft size={14} aria-hidden /> Dashboard
        </Link>

        <h1 className="text-2xl font-bold text-navy-50 mb-1">
          {mode === '1v1' ? 'Eén tegen één' : 'Team tegen team'}
        </h1>
        <p className="text-sm text-navy-400 mb-4">
          {mode === '1v1'
            ? 'Selecteer een medestudent die je wilt uitdagen. Ze zien de uitnodiging bij Battle-uitnodigingen.'
            : 'Selecteer teammates. Alle gekozen studenten krijgen dezelfde uitnodiging.'}
        </p>

        {!confirmed && (
          <div className="rounded-xl border border-navy-700 bg-navy-900/50 p-4 mb-6 space-y-4 text-sm">
            <div className="text-xs font-semibold text-gold uppercase tracking-wider">Battle-instellingen</div>
            <p className="text-xs text-navy-500">
              Na acceptatie start de host de battle; vragen komen uit n8n (statistiek). Per vraag maximaal 2 minuten;
              daarna telt het als fout voor wie niet antwoordde. Maximum battle-duur: 2 uur (optioneel korter met tijdslimiet).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs text-navy-400 block mb-1">Aantal vragen (5–50)</span>
                <input
                  type="number"
                  min={5}
                  max={50}
                  value={n_questions}
                  onChange={e => set_n_questions(Math.min(50, Math.max(5, Number(e.target.value) || 5)))}
                  className="w-full rounded-lg border border-navy-600 bg-navy-950/60 px-3 py-2 text-navy-100 text-sm"
                />
              </label>
              <label className="block">
                <span className="text-xs text-navy-400 block mb-1">Vraagtypes</span>
                <select
                  value={question_types}
                  onChange={e =>
                    set_question_types(e.target.value as 'mcq' | 'open' | 'mixed')
                  }
                  className="w-full rounded-lg border border-navy-600 bg-navy-950/60 px-3 py-2 text-navy-100 text-sm"
                >
                  <option value="mixed">Mix (mcq + open)</option>
                  <option value="mcq">Alleen meerkeuze</option>
                  <option value="open">Alleen open</option>
                </select>
              </label>
            </div>
            <label className="block">
              <span className="text-xs text-navy-400 block mb-1">Onderwerp (statistiek)</span>
              <input
                type="text"
                value={topic}
                onChange={e => set_topic(e.target.value)}
                className="w-full rounded-lg border border-navy-600 bg-navy-950/60 px-3 py-2 text-navy-100 text-sm"
                placeholder="Bijv. Kansrekening, normale verdeling…"
              />
            </label>
            <label className="block">
              <span className="text-xs text-navy-400 block mb-1">
                Totale tijdslimiet (optioneel, 5–120 min; leeg = alleen 2-uurs maximum)
              </span>
              <input
                type="number"
                min={5}
                max={120}
                value={battle_time_limit_minutes}
                onChange={e => {
                  const v = e.target.value
                  set_battle_time_limit_minutes(v === '' ? '' : Math.min(120, Math.max(5, Number(v) || 5)))
                }}
                placeholder="optioneel"
                className="w-full rounded-lg border border-navy-600 bg-navy-950/60 px-3 py-2 text-navy-100 text-sm"
              />
            </label>
          </div>
        )}

        {confirmed && (
          <div className="mb-6 space-y-3">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/25 px-4 py-3 text-sm text-navy-100">
              <p className="font-medium text-navy-50 mb-1">Uitnodiging verstuurd</p>
              <p className="text-navy-300 text-xs">
                {selected_label || '(geen)'}
                {invite_id != null ? ` · uitnodiging #${invite_id}` : ''}.
                {tracked_invite == null
                  ? ' Status wordt opgehaald…'
                  : tracked_invite.status === 'pending'
                    ? ' Wacht tot iedereen geaccepteerd heeft. Dit scherm ververst elke paar seconden; start de battle hier zodra de knop verschijnt.'
                    : tracked_invite.status === 'accepted'
                      ? ' Iedereen is akkoord — start de battle hieronder.'
                      : tracked_invite.status === 'declined'
                        ? ' Deze uitnodiging is afgewezen.'
                        : ` Status: ${tracked_invite.status}.`}
              </p>
              {tracked_invite == null || tracked_invite.status === 'pending' ? (
                <p className="text-[11px] text-navy-500 mt-2 flex items-center gap-2">
                  <Loader2 size={12} className="animate-spin text-gold shrink-0" aria-hidden />
                  {tracked_invite == null ? 'Laden…' : 'Wacht op acceptatie…'}
                </p>
              ) : null}
              {invite_poll_err ? (
                <p className="text-xs text-amber-400/90 mt-2">{invite_poll_err}</p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-3 items-center">
                {tracked_invite?.status === 'accepted' &&
                tracked_invite.battle_session_id == null ? (
                  <button
                    type="button"
                    disabled={starting_battle}
                    onClick={() => void start_battle_here()}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-gold px-4 py-2 text-xs font-semibold text-navy-950 hover:bg-gold/90 disabled:opacity-50"
                  >
                    {starting_battle ? (
                      <Loader2 size={14} className="animate-spin shrink-0" aria-hidden />
                    ) : null}
                    Battle starten
                  </button>
                ) : null}
                {start_battle_err ? (
                  <span className="text-xs text-red-400">{start_battle_err}</span>
                ) : null}
                <Link
                  to="/battle/uitnodigingen"
                  className="text-xs text-navy-400 hover:text-gold hover:underline"
                >
                  Alle uitnodigingen
                </Link>
                <Link to="/dashboard" className="text-xs text-navy-400 hover:text-navy-200 hover:underline">
                  Dashboard
                </Link>
              </div>
            </div>
          </div>
        )}

        {invite_err ? (
          <p className="mb-4 text-sm text-red-400/90" role="alert">
            {invite_err}
          </p>
        ) : null}

        {loading ? (
          <div className="flex items-center gap-2 text-navy-500 py-12">
            <Loader2 size={22} className="animate-spin text-gold" aria-hidden />
            Studenten laden…
          </div>
        ) : err ? (
          <p className="text-sm text-red-400/90" role="alert">
            {err}
          </p>
        ) : !rows?.length ? (
          <p className="text-sm text-navy-500 py-8">
            Geen andere studenten om uit te nodigen — vraag je docent of er meer accounts zijn.
          </p>
        ) : (
          <ul className="space-y-2 mb-28">
            {rows.map(row => {
              const active =
                mode === '1v1' ? pick_one === row.id : pick_team.includes(row.id)
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    disabled={confirmed}
                    onClick={() =>
                      mode === '1v1'
                        ? set_pick_one(active ? null : row.id)
                        : toggle_team(row.id)
                    }
                    className={`w-full text-left rounded-lg border px-3 py-2.5 text-sm transition-colors ${
                      active
                        ? 'border-gold/50 bg-gold/15 text-navy-50'
                        : 'border-navy-700 bg-navy-900/60 text-navy-200 hover:bg-navy-800/80 hover:border-navy-600'
                    } ${confirmed ? 'opacity-60 pointer-events-none' : ''}`}
                  >
                    <span className="font-medium">{row.name}</span>
                    <span className="text-xs text-navy-500 ml-2 tabular-nums">niveau {row.level}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        {!loading && !!rows?.length && !confirmed && (
          <div className="fixed bottom-0 left-0 right-0 p-4 border-t border-navy-700 bg-navy-900/95 backdrop-blur">
            <div className="max-w-lg mx-auto space-y-2">
              <button
                type="button"
                disabled={!can_confirm() || submitting}
                onClick={() => void confirm_send()}
                className="w-full py-3 rounded-xl text-sm font-semibold bg-gold text-navy-950 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gold/90 transition-colors inline-flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin shrink-0" aria-hidden />
                    Versturen…
                  </>
                ) : (
                  'Verstuur uitnodiging'
                )}
              </button>
              {mode === 'team' && pick_team.length === 0 ? (
                <p className="text-[11px] text-navy-500 text-center">Kies minstens één teammate.</p>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
