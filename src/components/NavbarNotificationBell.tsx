import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, Loader2, Trash2 } from 'lucide-react'
import { useStudent } from '../context/StudentContext'
import {
  format_notification_time,
  generic_notification_label,
  notification_link_for_kind,
} from '../utils/notificationDisplay'

type DbNotif = {
  id: number
  kind: string
  payload: Record<string, unknown>
  seen_at: string | null
  created_at: string
}

type BattleIncoming = {
  id: number
  needs_action: boolean
  created_at: string
}

type NavbarNotificationBellProps = {
  menuOpen: boolean
  onToggle: () => void
  onClose: () => void
}

type FeedRow = {
  key: string
  sort_ms: number
  display_time: string
  unread: boolean
  label: string
  href: string
  /** Alleen voor database-meldingen: markeer als gelezen */
  notif_id?: number
}

export default function NavbarNotificationBell({
  menuOpen,
  onToggle,
  onClose,
}: NavbarNotificationBellProps): JSX.Element | null {
  const navigate = useNavigate()
  const { isAuthenticated } = useStudent()
  const [loading, set_loading] = useState(false)
  const [notifs, set_notifs] = useState<DbNotif[]>([])
  const [notif_unread, set_notif_unread] = useState(0)
  const [battles_need, set_battles_need] = useState<BattleIncoming[]>([])
  const [busy_id, set_busy_id] = useState<number | null>(null)

  const token = typeof window !== 'undefined' ? localStorage.getItem('dsce_token') : null

  const load_all = useCallback(async (): Promise<void> => {
    if (!token) return
    set_loading(true)
    try {
      const [n_res, b_res] = await Promise.all([
        fetch('/api/notifications?limit=40', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/battle/invitations', { headers: { Authorization: `Bearer ${token}` } }),
      ])
      const n_json = await n_res.json().catch(() => ({}))
      if (n_res.ok) {
        const list = Array.isArray(n_json.notifications) ? n_json.notifications : []
        set_notifs(list)
        set_notif_unread(typeof n_json.unread_count === 'number' ? n_json.unread_count : 0)
      } else {
        set_notifs([])
        set_notif_unread(0)
      }
      const b_json = await b_res.json().catch(() => ({}))
      if (b_res.ok) {
        const inc = Array.isArray(b_json.incoming) ? b_json.incoming : []
        set_battles_need(inc.filter((x: BattleIncoming) => x.needs_action))
      } else {
        set_battles_need([])
      }
    } catch {
      set_notifs([])
      set_notif_unread(0)
      set_battles_need([])
    } finally {
      set_loading(false)
    }
  }, [token])

  useEffect(() => {
    if (!isAuthenticated || !token) return
    void load_all()
  }, [isAuthenticated, token, load_all])

  useEffect(() => {
    if (!isAuthenticated || !token) return
    const t = window.setInterval(() => void load_all(), 90_000)
    return () => window.clearInterval(t)
  }, [isAuthenticated, token, load_all])

  useEffect(() => {
    if (menuOpen && isAuthenticated && token) void load_all()
  }, [menuOpen, isAuthenticated, token, load_all])

  async function mark_notif_read(id: number): Promise<void> {
    if (!token) return
    set_busy_id(id)
    try {
      const res = await fetch(`/api/notifications/${id}/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) await load_all()
    } finally {
      set_busy_id(null)
    }
  }

  async function delete_notif(id: number): Promise<void> {
    if (!token) return
    const confirmed =
      typeof window !== 'undefined' &&
      window.confirm('Deze melding verwijderen?')
    if (!confirmed) return
    set_busy_id(id)
    try {
      const res = await fetch(`/api/notifications/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) await load_all()
    } finally {
      set_busy_id(null)
    }
  }

  async function delete_all_db_notifs(): Promise<void> {
    if (!token || notifs.length === 0) return
    const confirmed =
      typeof window !== 'undefined' &&
      window.confirm('Alle meldingen in dit menu verwijderen (niet battle-uitnodigingen)?')
    if (!confirmed) return
    set_busy_id(-2)
    try {
      const res = await fetch('/api/notifications/delete-all', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.ok) await load_all()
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
      if (res.ok) await load_all()
    } finally {
      set_busy_id(null)
    }
  }

  const feed_rows = useMemo((): FeedRow[] => {
    const rows: FeedRow[] = []

    if (battles_need.length) {
      const newest = battles_need.reduce((a, b) =>
        new Date(b.created_at).getTime() > new Date(a.created_at).getTime() ? b : a,
      )
      const sort_ms = new Date(newest.created_at).getTime() || 0
      rows.push({
        key: 'pending-activity',
        sort_ms,
        display_time: newest.created_at,
        unread: true,
        label:
          battles_need.length === 1
            ? 'Er staat iets op je te wachten.'
            : 'Er staan meerdere dingen op je te wachten.',
        href: '/battle/uitnodigingen',
      })
    }

    for (const n of notifs.slice(0, 40)) {
      rows.push({
        key: `notif-${n.id}`,
        sort_ms: new Date(n.created_at).getTime() || 0,
        display_time: n.created_at,
        unread: n.seen_at == null,
        label: generic_notification_label(n.kind),
        href: notification_link_for_kind(n.kind),
        notif_id: n.id,
      })
    }

    rows.sort((a, b) => b.sort_ms - a.sort_ms)
    return rows
  }, [battles_need, notifs])

  const badge_total = useMemo(() => {
    const battle_extra = battles_need.length > 0 ? 1 : 0
    return notif_unread + battle_extra
  }, [notif_unread, battles_need.length])

  if (!isAuthenticated) return null

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        aria-label={`Meldingen${badge_total > 0 ? `, ${badge_total} ongelezen` : ''}`}
        className="relative flex h-10 w-10 items-center justify-center rounded-lg text-navy-300 hover:bg-navy-800/80 hover:text-navy-50 transition-colors"
      >
        <Bell size={20} strokeWidth={2} aria-hidden />
        {badge_total > 0 ? (
          <span className="absolute top-1 right-1 min-w-[16px] h-4 px-0.5 rounded-full bg-red-500 text-[9px] font-bold text-white flex items-center justify-center tabular-nums">
            {badge_total > 9 ? '9+' : badge_total}
          </span>
        ) : null}
      </button>

      {menuOpen ? (
        <div
          className="absolute right-0 top-full mt-1.5 z-[110] w-[min(100vw-2rem,20rem)] max-h-[min(70vh,22rem)] overflow-hidden rounded-xl border border-navy-700 bg-navy-900 shadow-lg flex flex-col"
          role="menu"
        >
          <div className="px-3 py-2 border-b border-navy-700 flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-semibold text-navy-300 uppercase tracking-wide">Meldingen</span>
            <div className="flex items-center gap-1">
              {loading ? <Loader2 size={14} className="animate-spin text-gold shrink-0" aria-hidden /> : null}
              {notifs.length > 0 ? (
                <button
                  type="button"
                  aria-label="Alle meldingen verwijderen"
                  title="Alle verwijderen"
                  disabled={busy_id !== null}
                  onClick={() => void delete_all_db_notifs()}
                  className="p-1 rounded-md text-navy-500 hover:text-red-400 hover:bg-red-400/10 disabled:opacity-40 transition-colors"
                >
                  {busy_id === -2 ? (
                    <Loader2 size={14} className="animate-spin" aria-hidden />
                  ) : (
                    <Trash2 size={14} strokeWidth={2} aria-hidden />
                  )}
                </button>
              ) : null}
            </div>
          </div>
          <div className="overflow-y-auto flex-1 py-1">
            {!feed_rows.length ? (
              <p className="px-3 py-4 text-xs text-navy-500 text-center">Geen meldingen.</p>
            ) : (
              <ul>
                {feed_rows.map(row => (
                  <li key={row.key} className="px-1 relative group">
                    <button
                      type="button"
                      role="menuitem"
                      disabled={
                        (row.notif_id != null && busy_id === row.notif_id) ||
                        busy_id === -1 ||
                        busy_id === -2
                      }
                      onClick={() => {
                        void (async () => {
                          if (row.notif_id != null && row.unread) {
                            await mark_notif_read(row.notif_id)
                          }
                          onClose()
                          navigate(row.href)
                        })()
                      }}
                      className={`w-full text-left flex flex-col gap-0.5 rounded-lg px-2 py-2 text-sm ${
                        row.unread ? 'bg-gold/10 text-navy-50' : 'text-navy-300 hover:bg-navy-800/80'
                      }`}
                    >
                      <span className="font-medium leading-snug">{row.label}</span>
                      <span className="text-[10px] text-navy-500">
                        {format_notification_time(row.display_time)}
                      </span>
                      {row.notif_id != null && busy_id === row.notif_id ? (
                        <Loader2 size={12} className="animate-spin text-gold" aria-hidden />
                      ) : null}
                    </button>
                    {row.notif_id != null ? (
                      <button
                        type="button"
                        role="menuitem"
                        aria-label="Melding verwijderen"
                        title="Verwijderen"
                        disabled={busy_id === row.notif_id || busy_id === -1 || busy_id === -2}
                        onClick={(evt) => {
                          evt.preventDefault()
                          evt.stopPropagation()
                          void delete_notif(row.notif_id!)
                        }}
                        className="absolute right-1 top-1/2 -translate-y-1/2 hidden group-hover:block p-1.5 rounded-lg text-navy-500 hover:text-red-400 hover:bg-red-400/10 disabled:opacity-40 transition-colors"
                      >
                        <Trash2 size={14} strokeWidth={2} aria-hidden />
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="border-t border-navy-700 px-2 py-2 shrink-0">
            <Link
              to="/meldingen"
              role="menuitem"
              onClick={onClose}
              className="w-full block text-center text-[11px] font-medium text-gold hover:underline py-1"
            >
              Geschiedenis
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  )
}
