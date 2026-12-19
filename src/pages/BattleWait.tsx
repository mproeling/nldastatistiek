import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, Loader2 } from 'lucide-react'
import Navbar from '../components/Navbar'

type OutRow = { id: number; status: string; battle_session_id?: number | null }
type InRow = {
  id: number
  invitation_status: string
  my_response: string
  needs_action: boolean
  battle_session_id?: number | null
}

type Phase =
  | 'loading'
  | 'invitee_wait'
  | 'host_start'
  | 'host_pending'
  | 'need_accept'
  | 'gone'
  | 'error'

export default function BattleWait (): JSX.Element {
  const navigate = useNavigate()
  const raw = useParams()['invitationId'] ?? ''
  const invitation_id = Number(raw)
  const invalid = !Number.isFinite(invitation_id) || invitation_id <= 0

  const [phase, set_phase] = useState<Phase>('loading')
  const [message, set_message] = useState('')
  const [start_err, set_start_err] = useState<string | null>(null)
  const [starting, set_starting] = useState(false)

  const auth_header = (): HeadersInit => {
    const t = localStorage.getItem('dsce_token')
    return t ? { Authorization: `Bearer ${t}` } : {}
  }

  const poll = useCallback(async () => {
    if (invalid) return
    const token = localStorage.getItem('dsce_token')
    if (!token) {
      set_phase('error')
      set_message('Niet ingelogd.')
      return
    }
    try {
      const res = await fetch('/api/battle/invitations', { headers: auth_header() })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        set_phase('error')
        set_message(typeof data.error === 'string' ? data.error : 'Laden mislukt')
        return
      }
      const outgoing: OutRow[] = Array.isArray(data.outgoing) ? data.outgoing : []
      const incoming: InRow[] = Array.isArray(data.incoming) ? data.incoming : []
      const out = outgoing.find(o => o.id === invitation_id) ?? null
      const inc = incoming.find(i => i.id === invitation_id) ?? null

      if (!out && !inc) {
        set_phase('gone')
        set_message('Deze uitnodiging hoort niet bij jou of bestaat niet (meer).')
        return
      }

      if (out) {
        const sid = out.battle_session_id ?? null
        if (sid != null) {
          navigate(`/battle/speel/${sid}`, { replace: true })
          return
        }
        if (out.status === 'accepted') {
          set_phase('host_start')
          set_message('Iedereen heeft geaccepteerd. Start de battle hieronder.')
          return
        }
        if (out.status === 'pending') {
          set_phase('host_pending')
          set_message('Wacht tot alle genodigden geaccepteerd hebben.')
          return
        }
        set_phase('gone')
        set_message('Deze uitnodiging is niet meer actief.')
        return
      }

      if (inc) {
        const sid = inc.battle_session_id ?? null
        if (sid != null) {
          navigate(`/battle/speel/${sid}`, { replace: true })
          return
        }
        if (inc.needs_action) {
          set_phase('need_accept')
          set_message('Accepteer eerst de uitnodiging.')
          return
        }
        if (inc.invitation_status === 'declined' || inc.my_response === 'declined') {
          set_phase('gone')
          set_message('Deze uitnodiging is afgewezen.')
          return
        }
        if (inc.invitation_status === 'accepted') {
          set_phase('invitee_wait')
          set_message('De host start de battle. Even geduld…')
          return
        }
        if (inc.invitation_status === 'pending' && inc.my_response === 'accepted') {
          set_phase('invitee_wait')
          set_message('Jij bent akkoord. Wacht tot alle genodigden geaccepteerd hebben.')
          return
        }
        set_phase('invitee_wait')
        set_message('Even geduld…')
      }
    } catch {
      set_phase('error')
      set_message('Geen verbinding met de server.')
    }
  }, [invalid, invitation_id, navigate])

  useEffect(() => {
    void poll()
    const t = window.setInterval(() => void poll(), 2500)
    return () => window.clearInterval(t)
  }, [poll])

  async function start_battle (): Promise<void> {
    const token = localStorage.getItem('dsce_token')
    if (!token) return
    set_starting(true)
    set_start_err(null)
    try {
      const res = await fetch('/api/battle/sessions/start', {
        method: 'POST',
        headers: { ...auth_header(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ invitation_id }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        set_start_err(typeof data.error === 'string' ? data.error : 'Start mislukt')
        return
      }
      const sid = data.session_id
      if (typeof sid === 'number') navigate(`/battle/speel/${sid}`, { replace: true })
    } catch {
      set_start_err('Geen verbinding met de server.')
    } finally {
      set_starting(false)
    }
  }

  if (invalid) {
    return <Navigate to="/battle/uitnodigingen" replace />
  }

  const show_spinner =
    phase === 'loading' ||
    phase === 'invitee_wait' ||
    phase === 'host_pending'

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-md mx-auto px-4 pt-24 pb-16 text-center">
        <Link
          to="/battle/uitnodigingen"
          className="inline-flex items-center gap-1 text-xs text-navy-400 hover:text-gold mb-8"
        >
          <ChevronLeft size={14} aria-hidden /> Uitnodigingen
        </Link>

        <h1 className="text-xl font-bold text-navy-50 mb-2">Battle</h1>
        <p className="text-xs text-navy-500 mb-8">Uitnodiging #{invitation_id}</p>

        {show_spinner ? (
          <div className="flex flex-col items-center justify-center py-6">
            <Loader2 size={44} className="animate-spin text-gold mb-4" aria-hidden />
            <p className="text-sm text-navy-200 leading-relaxed">{message || 'Laden…'}</p>
          </div>
        ) : (
          <p className="text-sm text-navy-200 leading-relaxed mb-6">{message}</p>
        )}

        {phase === 'host_start' ? (
          <div className="space-y-3">
            {start_err ? <p className="text-xs text-red-400">{start_err}</p> : null}
            <button
              type="button"
              disabled={starting}
              onClick={() => void start_battle()}
              className="w-full py-3 rounded-xl text-sm font-semibold bg-gold text-navy-950 hover:bg-gold/90 disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              {starting ? <Loader2 size={18} className="animate-spin shrink-0" aria-hidden /> : null}
              Battle starten
            </button>
          </div>
        ) : null}

        {phase === 'need_accept' || phase === 'gone' || phase === 'error' ? (
          <Link
            to="/battle/uitnodigingen"
            className="inline-flex mt-6 text-sm font-medium text-gold hover:underline"
          >
            Naar uitnodigingen
          </Link>
        ) : null}
      </div>
    </div>
  )
}
