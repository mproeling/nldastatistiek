import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronLeft, Loader2, Trash2 } from 'lucide-react'
import Navbar from '../components/Navbar'
import { useStudent } from '../context/StudentContext'
import {
  format_notification_time,
  generic_notification_label,
  notification_link_for_kind,
} from '../utils/notificationDisplay'

type DbNotif = {
  id: number
  kind: string
  seen_at: string | null
  created_at: string
}

export default function Meldingen(): JSX.Element {
  const navigate = useNavigate()
  const { isAuthenticated } = useStudent()
  const [rows, set_rows] = useState<DbNotif[]>([])
  const [unread_total, set_unread_total] = useState(0)
  const [loading, set_loading] = useState(true)
  const [err, set_err] = useState<string | null>(null)
  const [busy_id, set_busy_id] = useState<number | null>(null)

  const token = typeof window !== 'undefined' ? localStorage.getItem('dsce_token') : null

  const load = useCallback(async () => {
    if (!token) {
      set_err('Niet ingelogd')
      set_loading(false)
      return
    }
    set_loading(true)
    set_err(null)
    try {
      const res = await fetch('/api/notifications?limit=200', {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'Laden mislukt')
      }
      set_rows(Array.isArray(data.notifications) ? data.notifications : [])
      set_unread_total(typeof data.unread_count === 'number' ? data.unread_count : 0)
    } catch (e) {
      set_err(e instanceof Error ? e.message : 'Laden mislukt')
      set_rows([])
      set_unread_total(0)
    } finally {
      set_loading(false)
    }
  }, [token])

  useEffect(() => {
    if (!isAuthenticated || !token) return
    void load()
  }, [isAuthenticated, token, load])

  async function mark_read(id: number): Promise<void> {
    if (!token) return
    set_busy_id(id)
    try {
      const res = await fetch(`/api/notifications/${id}/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) await load()
    } finally {
      set_busy_id(null)
    }
  }

  async function mark_all_read(): Promise<void> {
    if (!token) return
    set_busy_id(-1)
    try {
      const res = await fetch('/api/notifications/mark-all-read', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) await load()
    } finally {
      set_busy_id(null)
    }
  }

  async function delete_one(id: number): Promise<void> {
    if (!token) return
    set_busy_id(id)
    try {
      const res = await fetch(`/api/notifications/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) await load()
    } finally {
      set_busy_id(null)
    }
  }

  async function delete_all (): Promise<void> {
    if (!token || rows.length === 0) return
    const confirmed =
      typeof window !== 'undefined' &&
      window.confirm('Alle meldingen uit je geschiedenis verwijderen? Dit kun je niet ongedaan maken.')
    if (!confirmed) return
    set_busy_id(-2)
    try {
      const res = await fetch('/api/notifications/delete-all', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) await load()
    } finally {
      set_busy_id(null)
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

        <h1 className="text-2xl font-bold text-navy-50 mb-2">Meldinggeschiedenis</h1>
        <p className="text-sm text-navy-400 mb-2">
          Hier zie je eerdere systeemmeldingen (bijv. als je voortgang is veranderd). Openstaande
          battle-uitnodigingen verschijnen in het{' '}
          <span className="text-navy-300">belletje</span> rechtsboven; uitnodigingen beheer je op{' '}
          <Link to="/battle/uitnodigingen" className="text-gold hover:underline font-medium">
            deze pagina
          </Link>
          .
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
        ) : !rows.length ? (
          <p className="text-sm text-navy-500 py-10 border border-navy-800 rounded-xl px-4 bg-navy-900/40">
            Nog geen meldingen in je geschiedenis.
          </p>
        ) : (
          <>
            <ul className="space-y-2 mt-6">
              {rows.map(n => {
                const unread = n.seen_at == null
                const busy_row = busy_id === n.id
                return (
                  <li key={n.id} className="flex gap-2 items-stretch">
                    <button
                      type="button"
                      disabled={busy_row}
                      onClick={() => {
                        void (async () => {
                          if (unread) await mark_read(n.id)
                          navigate(notification_link_for_kind(n.kind))
                        })()
                      }}
                      className={`flex-1 min-w-0 text-left rounded-xl border px-4 py-3 transition-colors ${
                        unread
                          ? 'border-gold/25 bg-gold/5 text-navy-50'
                          : 'border-navy-700 bg-navy-900/60 text-navy-200 hover:bg-navy-900/80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium leading-snug">
                          {generic_notification_label(n.kind)}
                        </span>
                        {unread ? (
                          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-gold">
                            Nieuw
                          </span>
                        ) : (
                          <span className="shrink-0 text-[10px] text-navy-500">Gelezen</span>
                        )}
                      </div>
                      <div className="text-xs text-navy-500 mt-1">
                        {format_notification_time(n.created_at)}
                      </div>
                      {busy_row ? (
                        <Loader2 size={14} className="animate-spin text-gold mt-2" aria-hidden />
                      ) : null}
                    </button>
                    <button
                      type="button"
                      disabled={busy_row || busy_id === -1 || busy_id === -2}
                      onClick={() => void delete_one(n.id)}
                      title="Melding verwijderen"
                      aria-label="Melding verwijderen"
                      className="shrink-0 self-stretch px-3 rounded-xl border border-navy-700 bg-navy-900/40 text-navy-500 hover:text-red-400 hover:border-red-400/30 hover:bg-red-400/5 disabled:opacity-40 transition-colors"
                    >
                      <Trash2 size={18} className="mx-auto" aria-hidden />
                    </button>
                  </li>
                )
              })}
            </ul>
            <div className="mt-8 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {unread_total > 0 ? (
                <button
                  type="button"
                  disabled={busy_id === -1 || busy_id === -2}
                  onClick={() => void mark_all_read()}
                  className="flex-1 min-w-[10rem] py-2.5 rounded-xl text-xs font-semibold border border-navy-600 bg-navy-800/50 text-navy-200 hover:bg-navy-800 disabled:opacity-50"
                >
                  {busy_id === -1 ? (
                    <span className="inline-flex items-center justify-center gap-2">
                      <Loader2 size={14} className="animate-spin" aria-hidden /> Bezig…
                    </span>
                  ) : (
                    'Alles als gelezen markeren'
                  )}
                </button>
              ) : null}
              <button
                type="button"
                disabled={busy_id !== null || rows.length === 0}
                onClick={() => void delete_all()}
                className="flex-1 min-w-[10rem] py-2.5 rounded-xl text-xs font-semibold border border-red-500/35 bg-red-500/10 text-red-300 hover:bg-red-500/15 disabled:opacity-50"
              >
                {busy_id === -2 ? (
                  <span className="inline-flex items-center justify-center gap-2">
                    <Loader2 size={14} className="animate-spin" aria-hidden /> Bezig…
                  </span>
                ) : (
                  'Alle meldingen verwijderen'
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
