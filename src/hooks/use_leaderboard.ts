import { useEffect, useState } from 'react'

export type LeaderboardEntry = {
  position: number
  user_id: number
  name: string
  level: number
  xp_total: number
}

export type LeaderboardViewer =
  | {
      user_id: number
      is_admin?: false
      position: number
      in_top_list: boolean
      total_students: number
    }
  | {
      user_id: number
      is_admin: true
      in_top_list: false
      total_students: number
    }

type LeaderboardPayload = {
  entries: LeaderboardEntry[]
  viewer: LeaderboardViewer | null
}

export function use_leaderboard(): {
  entries: LeaderboardEntry[] | null
  viewer: LeaderboardViewer | null
  error: string | null
  loading: boolean
} {
  const [entries, set_entries] = useState<LeaderboardEntry[] | null>(null)
  const [viewer, set_viewer] = useState<LeaderboardViewer | null>(null)
  const [error, set_error] = useState<string | null>(null)
  const [loading, set_loading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('dsce_token')
    if (!token) {
      set_loading(false)
      return
    }

    let cancelled = false
    void (async () => {
      set_loading(true)
      set_error(null)
      try {
        const res = await fetch('/api/leaderboard', {
          headers: { Authorization: `Bearer ${token}` },
        })
        const raw: unknown = await res.json().catch(() => ({}))
        const data = raw as Partial<LeaderboardPayload> & { error?: string }
        if (!res.ok) {
          if (!cancelled) {
            set_error(typeof data.error === 'string' ? data.error : 'Ranglijst laden mislukt')
            set_entries([])
            set_viewer(null)
          }
          return
        }
        if (!cancelled) {
          set_entries(Array.isArray(data.entries) ? data.entries : [])
          set_viewer(data.viewer ?? null)
        }
      } catch {
        if (!cancelled) {
          set_error('Geen verbinding met de server')
          set_entries([])
          set_viewer(null)
        }
      } finally {
        if (!cancelled) set_loading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [])

  return { entries, viewer, error, loading }
}
