import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronLeft, Loader2, Trash2 } from 'lucide-react'
import Navbar from '../components/Navbar'

type TargetRow = {
  id: number
  name: string
  response: string
}

type NamedUser = { id: number; name: string }

type OutInvite = {
  id: number
  mode: string
  status: string
  created_at: string
  config?: Record<string, unknown>
  battle_session_id?: number | null
  targets: TargetRow[]
}

type InInvite = {
  id: number
  mode: string
  invitation_status: string
  my_response: string
  needs_action: boolean
  created_at: string
  config?: Record<string, unknown>
  battle_session_id?: number | null
  from_user: NamedUser
  targets: TargetRow[]
}

function response_word(r: string): string {
  if (r === 'accepted') return 'ja'
  if (r === 'declined') return 'nee'
  return 'wacht'
}

function invite_status_nl(s: string): string {
  if (s === 'pending') return 'In afwachting'
  if (s === 'accepted') return 'Geaccepteerd'
  if (s === 'declined') return 'Afgewezen'
  return s
}

export default function BattleInvites(): JSX.Element {
  const navigate = useNavigate()
  const [outgoing, set_outgoing] = useState<OutInvite[]>([])
  const [incoming, set_incoming] = useState<InInvite[]>([])
  const [err, set_err] = useState<string | null>(null)
  const [loading, set_loading] = useState(true)
  const [acting_on, set_acting_on] = useState<number | null>(null)
  const [starting_session, set_starting_session] = useState<number | null>(null)
  const [start_err_by_id, set_start_err_by_id] = useState<Record<number, string>>({})
  const [invite_err_by_id, set_invite_err_by_id] = useState<Record<number, string>>({})
  const [deleting_id, set_deleting_id] = useState<number | null>(null)
  const [delete_err_by_id, set_delete_err_by_id] = useState<Record<number, string>>({})

  const token = typeof window !== 'undefined' ? localStorage.getItem('dsce_token') : null

  const load = useCallback(async () => {
    if (!token) {
      set_err('Niet ingelogd')
      set_loading(false)
      return
    }
    try {
      const res = await fetch('/api/battle/invitations', {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'Laden mislukt')
      }
      set_outgoing(Array.isArray(data.outgoing) ? data.outgoing : [])
      const inc = Array.isArray(data.incoming) ? data.incoming : []
      inc.sort((a: InInvite, b: InInvite) => Number(b.needs_action) - Number(a.needs_action))
      set_incoming(inc)
      set_err(null)
    } catch (e) {
      set_err(e instanceof Error ? e.message : 'Laden mislukt')
      set_outgoing([])
      set_incoming([])
    }
  }, [token])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      set_loading(true)
      await load()
      if (!cancelled) set_loading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [load])

  async function respond(invitation_id: number, decision: 'accept' | 'decline'): Promise<void> {
    if (!token) return
    set_acting_on(invitation_id)
    set_invite_err_by_id(prev => ({ ...prev, [invitation_id]: '' }))
    try {
      const res = await fetch(`/api/battle/invitations/${invitation_id}/respond`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ decision }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const msg =
          typeof data.error === 'string' ? data.error : 'Kon niet opslaan'
        set_invite_err_by_id(prev => ({ ...prev, [invitation_id]: msg }))
        return
      }
      await load()
    } catch {
      set_invite_err_by_id(prev => ({
        ...prev,
        [invitation_id]: 'Geen verbinding met de server',
      }))
    } finally {
      set_acting_on(null)
    }
  }

  async function start_battle(invitation_id: number): Promise<void> {
    if (!token) return
    set_starting_session(invitation_id)
    set_start_err_by_id(prev => ({ ...prev, [invitation_id]: '' }))
    try {
      const res = await fetch('/api/battle/sessions/start', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ invitation_id }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        set_start_err_by_id(prev => ({
          ...prev,
          [invitation_id]: typeof data.error === 'string' ? data.error : 'Start mislukt',
        }))
        return
      }
      const sid = data.session_id
      if (typeof sid === 'number') {
        await load()
        navigate(`/battle/speel/${sid}`)
      }
    } catch {
      set_start_err_by_id(prev => ({
        ...prev,
        [invitation_id]: 'Geen verbinding met de server',
      }))
    } finally {
      set_starting_session(null)
    }
  }

  async function remove_invitation(invitation_id: number): Promise<void> {
    if (!token) return
    if (
      !window.confirm(
        'Deze battle-uitnodiging verwijderen? Die verdwijnt dan voor iedereen. Een lopende battle stopt daarmee ook.',
      )
    ) {
      return
    }
    set_deleting_id(invitation_id)
    set_delete_err_by_id(prev => ({ ...prev, [invitation_id]: '' }))
    try {
      const res = await fetch(`/api/battle/invitations/${invitation_id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.status === 204) {
        await load()
        return
      }
      const data = await res.json().catch(() => ({}))
      set_delete_err_by_id(prev => ({
        ...prev,
        [invitation_id]:
          typeof data.error === 'string' ? data.error : 'Verwijderen mislukt',
      }))
    } catch {
      set_delete_err_by_id(prev => ({
        ...prev,
        [invitation_id]: 'Geen verbinding met de server',
      }))
    } finally {
      set_deleting_id(null)
    }
  }

  function config_line(c?: Record<string, unknown>): string | null {
    if (!c || typeof c !== 'object') return null
    const n = c.n_questions
    const t = c.question_types
    if (n == null && t == null) return null
    const parts = [
      n != null ? `${String(n)} vragen` : null,
      t != null ? String(t) : null,
    ].filter(Boolean)
    return parts.length ? parts.join(' · ') : null
  }

  function format_date(iso: string): string {
    try {
      return new Intl.DateTimeFormat('nl-NL', {
        dateStyle: 'short',
        timeStyle: 'short',
      }).format(new Date(iso))
    } catch {
      return iso
    }
  }

  function targets_line(targets: Array<{ id: number; name: string; response?: string }>): string {
    return targets
      .map(t => `${t.name} (${response_word(t.response ?? 'pending')})`)
      .join(', ')
  }

  const has_incoming_need = useMemo(
    () => incoming.some(i => i.needs_action),
    [incoming],
  )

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

        <h1 className="text-2xl font-bold text-navy-50 mb-2">Battle-uitnodigingen</h1>
        <p className="text-sm text-navy-400 mb-8">
          Reageren hieronder: bij team moet iedereen accepteren. Één afwijzing zet de hele uitnodiging
          stop. Zonder gestarte battle verdwijnt een uitnodiging na 30 minuten automatisch. Host en
          genodigden kunnen een uitnodiging ook zelf verwijderen (een actieve battle stopt dan).
        </p>

        {loading ? (
          <div className="flex items-center gap-2 text-navy-500 py-12">
            <Loader2 size={22} className="animate-spin text-gold" aria-hidden />
            Laden…
          </div>
        ) : err ? (
          <p className="text-sm text-red-400/90" role="alert">
            {err}
          </p>
        ) : (
          <div className="space-y-10">
            <section>
              <h2 className="text-xs font-semibold text-navy-400 uppercase tracking-wider mb-3">
                Voor jou (ontvangen)
              </h2>
              {!incoming.length ? (
                <p className="text-sm text-navy-500 py-6 border border-navy-800 rounded-xl px-4 bg-navy-900/40">
                  Nog niets ontvangen.
                </p>
              ) : (
                <ul className="space-y-2">
                  {incoming.map(inv => (
                    <li
                      key={inv.id}
                      className="relative rounded-xl border border-navy-700 bg-navy-900/60 px-4 py-3 pr-11 text-sm text-navy-200"
                    >
                      <button
                        type="button"
                        disabled={deleting_id === inv.id || acting_on === inv.id}
                        onClick={() => void remove_invitation(inv.id)}
                        className="absolute top-2 right-2 z-10 flex h-8 w-8 items-center justify-center rounded-lg text-navy-500 hover:bg-navy-800/80 hover:text-red-400/90 disabled:opacity-40 disabled:pointer-events-none"
                        title="Verwijderen"
                        aria-label="Battle-uitnodiging verwijderen"
                      >
                        {deleting_id === inv.id ? (
                          <Loader2 size={16} className="animate-spin shrink-0" aria-hidden />
                        ) : (
                          <Trash2 size={16} strokeWidth={2} aria-hidden />
                        )}
                      </button>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <span className="font-medium text-navy-50">{inv.from_user.name}</span>
                          <span className="text-navy-500 mx-1">·</span>
                          <span className="capitalize">{inv.mode === '1v1' ? '1 tegen 1' : 'team'}</span>
                          <span className="text-xs text-navy-500 ml-2">{format_date(inv.created_at)}</span>
                        </div>
                        {!inv.needs_action ? (
                          <span className="text-[10px] font-semibold uppercase tracking-wide shrink-0 rounded-md border border-navy-600 px-2 py-0.5 text-navy-400">
                            {invite_status_nl(inv.invitation_status)}
                          </span>
                        ) : null}
                      </div>
                      {!inv.needs_action && inv.invitation_status === 'pending' && inv.my_response === 'accepted' ? (
                        <p className="text-xs text-amber-200/90 mt-1">Jij bent akkoord; wacht op anderen.</p>
                      ) : null}
                      {!inv.needs_action && inv.my_response === 'declined' ? (
                        <p className="text-xs text-navy-500 mt-1">Je hebt geweigerd.</p>
                      ) : null}
                      <p className="text-xs text-navy-500 mt-2">Uitgenodigden: {targets_line(inv.targets)}</p>
                      {config_line(inv.config) ? (
                        <p className="text-xs text-navy-500 mt-1">Instellingen: {config_line(inv.config)}</p>
                      ) : null}
                      {inv.battle_session_id ? (
                        <Link
                          to={`/battle/speel/${inv.battle_session_id}`}
                          className="inline-flex mt-3 text-xs font-semibold text-gold hover:underline"
                        >
                          Naar battle
                        </Link>
                      ) : null}
                      {!inv.battle_session_id &&
                      !inv.needs_action &&
                      inv.my_response !== 'declined' &&
                      inv.invitation_status !== 'declined' &&
                      (inv.invitation_status === 'accepted' ||
                        (inv.invitation_status === 'pending' && inv.my_response === 'accepted')) ? (
                        <Link
                          to={`/battle/wacht/${inv.id}`}
                          className="inline-flex mt-3 text-xs font-semibold text-gold hover:underline"
                        >
                          Naar battle
                        </Link>
                      ) : null}
                      {invite_err_by_id[inv.id] ? (
                        <p className="text-xs text-red-400/90 mt-2">{invite_err_by_id[inv.id]}</p>
                      ) : null}
                      {inv.needs_action ? (
                        <div className="flex gap-2 mt-3">
                          <button
                            type="button"
                            disabled={acting_on === inv.id}
                            onClick={() => void respond(inv.id, 'accept')}
                            className="flex-1 py-2 rounded-lg text-xs font-semibold bg-emerald-600/90 text-white hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-1.5"
                          >
                            {acting_on === inv.id ? (
                              <Loader2 size={14} className="animate-spin shrink-0" aria-hidden />
                            ) : null}
                            Accepteren
                          </button>
                          <button
                            type="button"
                            disabled={acting_on === inv.id}
                            onClick={() => void respond(inv.id, 'decline')}
                            className="flex-1 py-2 rounded-lg text-xs font-semibold border border-navy-600 bg-navy-800/70 text-navy-100 hover:bg-navy-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                          >
                            Afwijzen
                          </button>
                        </div>
                      ) : null}
                      {delete_err_by_id[inv.id] ? (
                        <p className="text-xs text-red-400/90 mt-2">{delete_err_by_id[inv.id]}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
              {!has_incoming_need && incoming.length > 0 ? (
                <p className="text-[11px] text-navy-500 mt-3">Niets meer te bevestigen onder ontvangen.</p>
              ) : null}
            </section>

            <section>
              <h2 className="text-xs font-semibold text-navy-400 uppercase tracking-wider mb-3">
                Door jou verstuurd (recent)
              </h2>
              {!outgoing.length ? (
                <p className="text-sm text-navy-500 py-6 border border-navy-800 rounded-xl px-4 bg-navy-900/40">
                  Je hebt nog geen uitnodigingen gestuurd.
                </p>
              ) : (
                <ul className="space-y-2">
                  {outgoing.map(inv => (
                    <li
                      key={inv.id}
                      className="relative rounded-xl border border-navy-700 bg-navy-900/60 px-4 py-3 pr-11 text-sm text-navy-200"
                    >
                      <button
                        type="button"
                        disabled={deleting_id === inv.id || starting_session === inv.id}
                        onClick={() => void remove_invitation(inv.id)}
                        className="absolute top-2 right-2 z-10 flex h-8 w-8 items-center justify-center rounded-lg text-navy-500 hover:bg-navy-800/80 hover:text-red-400/90 disabled:opacity-40 disabled:pointer-events-none"
                        title="Verwijderen"
                        aria-label="Battle-uitnodiging verwijderen"
                      >
                        {deleting_id === inv.id ? (
                          <Loader2 size={16} className="animate-spin shrink-0" aria-hidden />
                        ) : (
                          <Trash2 size={16} strokeWidth={2} aria-hidden />
                        )}
                      </button>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="capitalize">{inv.mode === '1v1' ? '1 tegen 1' : 'team'}</span>
                        <span className="text-[10px] font-semibold uppercase tracking-wide rounded-md border px-2 py-0.5 text-navy-400 border-navy-600">
                          {invite_status_nl(inv.status)}
                        </span>
                        <span className="text-xs text-navy-500">#{inv.id}</span>
                      </div>
                      <p className="text-xs text-navy-400 mt-1">{format_date(inv.created_at)}</p>
                      <p className="text-xs text-navy-500 mt-1">
                        Naar: {targets_line(inv.targets)}
                      </p>
                      {config_line(inv.config) ? (
                        <p className="text-xs text-navy-500 mt-1">Instellingen: {config_line(inv.config)}</p>
                      ) : null}
                      {start_err_by_id[inv.id] ? (
                        <p className="text-xs text-red-400/90 mt-2">{start_err_by_id[inv.id]}</p>
                      ) : null}
                      {inv.status === 'accepted' && !inv.battle_session_id ? (
                        <button
                          type="button"
                          disabled={starting_session === inv.id}
                          onClick={() => void start_battle(inv.id)}
                          className="mt-3 w-full py-2 rounded-lg text-xs font-semibold bg-gold text-navy-950 hover:bg-gold/90 disabled:opacity-50 inline-flex items-center justify-center gap-2"
                        >
                          {starting_session === inv.id ? (
                            <Loader2 size={14} className="animate-spin shrink-0" aria-hidden />
                          ) : null}
                          Battle starten (vragen via n8n)
                        </button>
                      ) : null}
                      {inv.battle_session_id ? (
                        <Link
                          to={`/battle/speel/${inv.battle_session_id}`}
                          className="inline-flex mt-3 text-xs font-semibold text-gold hover:underline"
                        >
                          Naar battle
                        </Link>
                      ) : null}
                      {delete_err_by_id[inv.id] ? (
                        <p className="text-xs text-red-400/90 mt-2">{delete_err_by_id[inv.id]}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  )
}
